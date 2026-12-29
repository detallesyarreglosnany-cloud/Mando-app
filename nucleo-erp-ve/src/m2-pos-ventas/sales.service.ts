import { ErpEventBus } from '../core/event-bus.ts';
import type {
  CommercialOrderConfirmedEvent,
  FiscalDocumentPayload,
  TenantConfig,
} from '../core/types.ts';
import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import {
  FiscalSeniatModule,
  formatDDMMAAAA,
  formatHHMMSS,
} from '../m3-fiscal-seniat/fiscal.service.ts';
import type { StoredFiscalDocument } from '../m3-fiscal-seniat/fiscal.service.ts';
import { TreasuryFxModule } from '../m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

export class SalesPosModule {
  constructor(
    private readonly tenant: TenantConfig,
    private readonly bus: ErpEventBus,
    private readonly inventory: InventoryModule,
    private readonly fiscal: FiscalSeniatModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule
  ) {}

  /**
   * Recibe el evento estandarizado desde cualquier Capa 0 (Retail, Restaurante, Servicios)
   * y sincroniza atómicamente M1 Inventario, M3 Fiscal SENIAT, M5 Tesorería y M6 VEN-NIF.
   */
  async processConfirmedOrder(order: CommercialOrderConfirmedEvent): Promise<StoredFiscalDocument> {
    const rate = order.bcvRate;
    let exemptUsd = 0;
    let taxableBaseUsd = 0;
    let ivaUsd = 0;

    const fiscalItems: FiscalDocumentPayload['items'] = order.lines.map((line) => {
      const p = this.inventory.getProduct(line.sku);
      const lineUsd = p.salePriceUsd * line.quantity;
      if (p.taxRate === 0) exemptUsd += lineUsd;
      else {
        taxableBaseUsd += lineUsd;
        ivaUsd += lineUsd * (p.taxRate / 100);
      }
      return {
        skuCode: p.sku,
        description: p.name,
        quantity: line.quantity,
        unitPriceVES: p.salePriceUsd * rate,
        taxRate: p.taxRate,
      };
    });

    const igtfUsd = this.tenant.isSpecialTaxpayer && order.isFiscalInvoice ? order.payments.cashUsd * 0.03 : 0;
    const totalUsd = exemptUsd + taxableBaseUsd + (order.isFiscalInvoice ? ivaUsd + igtfUsd : 0);
    const seqNo = this.fiscal.nextSequence(order.isFiscalInvoice ? 'FAC' : 'NDE');

    // 1. M1 Inventario (Descuenta stock o explota receta BOM)
    const totalCostUsd = await this.inventory.deductForSale(order.lines, seqNo, order.isFiscalInvoice);
    const costVes = totalCostUsd * rate;

    // 2. M3 Motor Fiscal SENIAT (PA 00093)
    const payload: FiscalDocumentPayload = {
      type: order.isFiscalInvoice ? 'INVOICE' : 'DELIVERY_GUIDE',
      series: 'A',
      sequenceNumber: seqNo,
      issueDateDDMMAAAA: formatDDMMAAAA(),
      issueTimeHHMMSS: formatHHMMSS(),
      exchangeRateBCV: rate,
      customer: order.customer,
      items: fiscalItems,
      exemptVes: exemptUsd * rate,
      taxableBaseVes: taxableBaseUsd * rate,
      ivaVes: order.isFiscalInvoice ? ivaUsd * rate : 0,
      igtfVes: order.isFiscalInvoice ? igtfUsd * rate : 0,
      totalVes: totalUsd * rate,
      totalUsd,
    };

    const stamped = await this.fiscal.stampDocument(payload, costVes);

    if (order.isFiscalInvoice) {
      // 3. M5 Tesorería (Registra cobro mixto o CxC)
      await this.treasury.recordSalePayments(seqNo, order.customer.name, order.payments, igtfUsd, rate);

      // 4. M6 Contabilidad Automática VEN-NIF (Partida Doble + Libro de Ventas IVA)
      const cashUsdTotalVes = (order.payments.cashUsd + igtfUsd) * rate;
      const creditVes = order.payments.creditUsd * rate;
      const bankVesAdjusted = payload.totalVes - cashUsdTotalVes - creditVes;

      await this.accounting.postEntry(`Venta ${seqNo} (${order.customer.rifOrId})`, seqNo, [
        { accountCode: '1.1.01', accountName: 'Banco Bs (Pago Móvil)', debitVes: Math.max(0, bankVesAdjusted), creditVes: 0 },
        { accountCode: '1.1.02', accountName: 'Caja Divisas USD', debitVes: cashUsdTotalVes, creditVes: 0 },
        { accountCode: '1.1.03', accountName: 'Cuentas por Cobrar', debitVes: creditVes, creditVes: 0 },
        { accountCode: '4.1.01', accountName: 'Ingresos por Ventas', debitVes: 0, creditVes: payload.exemptVes + payload.taxableBaseVes },
        { accountCode: '2.1.02', accountName: 'Débito Fiscal IVA (16%)', debitVes: 0, creditVes: payload.ivaVes },
        { accountCode: '2.1.03', accountName: 'IGTF Percibido (3%)', debitVes: 0, creditVes: payload.igtfVes },
      ]);

      await this.accounting.postEntry(`Costo de Venta ${seqNo}`, seqNo, [
        { accountCode: '5.1.01', accountName: 'Costo de Venta', debitVes: costVes, creditVes: 0 },
        { accountCode: '1.1.04', accountName: 'Inventario de Mercancías', debitVes: 0, creditVes: costVes },
      ]);

      this.accounting.recordVatSalesBook(stamped);
    }

    await this.bus.publish(
      'sales.order.completed',
      { seqNo, totalUsd, isFiscal: order.isFiscalInvoice },
      `[M2] Orden completada ${seqNo} (${order.industry}) Total $${totalUsd.toFixed(2)}`
    );

    return stamped;
  }

  /** Anula una factura emitiendo Nota de Crédito (Art. 12 PA 00093) y reversa Stock + Contabilidad */
  async voidWithCreditNote(invoiceNumber: string): Promise<StoredFiscalDocument> {
    const nc = await this.fiscal.emitCreditNoteFor(invoiceNumber);

    for (const item of nc.payload.items) {
      const prod = this.inventory.getProduct(item.skuCode);
      await this.inventory.receiveStock(
        item.skuCode,
        item.quantity,
        prod.avgCostUsd,
        nc.payload.sequenceNumber,
        'CREDIT_NOTE_IN'
      );
    }

    await this.accounting.postEntry(`Reverso ${nc.payload.sequenceNumber} s/ ${invoiceNumber}`, nc.payload.sequenceNumber, [
      { accountCode: '4.1.02', accountName: 'Devoluciones en Ventas', debitVes: nc.payload.exemptVes + nc.payload.taxableBaseVes, creditVes: 0 },
      { accountCode: '2.1.02', accountName: 'Débito Fiscal IVA (16%)', debitVes: nc.payload.ivaVes, creditVes: 0 },
      { accountCode: '2.1.03', accountName: 'IGTF Percibido (3%)', debitVes: nc.payload.igtfVes, creditVes: 0 },
      { accountCode: '1.1.01', accountName: 'Banco Bs / Reembolso', debitVes: 0, creditVes: nc.payload.totalVes },
    ]);

    await this.accounting.postEntry(`Reingreso Inventario ${nc.payload.sequenceNumber}`, nc.payload.sequenceNumber, [
      { accountCode: '1.1.04', accountName: 'Inventario de Mercancías', debitVes: nc.costVes, creditVes: 0 },
      { accountCode: '5.1.01', accountName: 'Costo de Venta', debitVes: 0, creditVes: nc.costVes },
    ]);

    this.accounting.recordVatSalesBook(nc);
    return nc;
  }
}
