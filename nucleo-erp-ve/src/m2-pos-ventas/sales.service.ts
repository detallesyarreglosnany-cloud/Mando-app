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
  public readonly cancelledOrders: Array<{ docNumber: string; reason: string; cancelledAt: string }> = [];

  constructor(
    private readonly tenant: TenantConfig,
    private readonly bus: ErpEventBus,
    private readonly inventory: InventoryModule,
    private readonly fiscal: FiscalSeniatModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule
  ) {}

  async processConfirmedOrder(order: CommercialOrderConfirmedEvent): Promise<StoredFiscalDocument> {
    const rate = order.bcvRate;
    const eurRate = order.eurBcvRate ?? this.tenant.eurBcvRate ?? rate * 1.07;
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

    const p = order.payments;
    const foreignUsdPaid =
      (p.efectivoUsd ?? 0) +
      (p.cashUsd ?? 0) +
      (p.zelleUsd ?? 0) +
      (p.binanceUsdt ?? 0) +
      ((p.efectivoEur ?? 0) * eurRate) / rate;

    const igtfUsd = this.tenant.isSpecialTaxpayer && order.isFiscalInvoice ? foreignUsdPaid * 0.03 : 0;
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
      // 3. M5 Tesorería (Desglose completo por medio de pago VE + CxC)
      await this.treasury.recordSalePayments(seqNo, order.customer.name, p, igtfUsd, rate);

      // 4. M6 Contabilidad Automática VEN-NIF
      const foreignTotalVes = (foreignUsdPaid + igtfUsd) * rate;
      const creditVes = ((p.casheaUsd ?? 0) + (p.creditUsd ?? 0)) * rate;
      const vesAdjusted = Math.max(0, payload.totalVes - foreignTotalVes - creditVes);

      await this.accounting.postEntry(`Venta ${seqNo} (${order.customer.rifOrId})`, seqNo, [
        { accountCode: '1.1.01', accountName: 'Caja/Bancos Bs (POS/PM/Transf)', debitVes: vesAdjusted, creditVes: 0 },
        { accountCode: '1.1.02', accountName: 'Caja/Bancos Divisas (USD/EUR/Zelle)', debitVes: foreignTotalVes, creditVes: 0 },
        { accountCode: '1.1.03', accountName: 'Cuentas por Cobrar / Cashea', debitVes: creditVes, creditVes: 0 },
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

  /**
   * Anulación de Pedido / Nota de Entrega (PRE-FISCAL):
   * NO toca SENIAT ni emite Nota de Crédito; libera el stock reservado/consignado y deja auditoría.
   */
  async cancelDeliveryNote(deliveryDocNo: string, reason: string): Promise<void> {
    const doc = this.fiscal.vault.find(
      (d) => d.payload.sequenceNumber === deliveryDocNo && d.payload.type === 'DELIVERY_GUIDE'
    );
    if (!doc) throw new Error(`[M2-Ventas] Pedido/Nota de Entrega no encontrado: ${deliveryDocNo}`);
    if (!reason.trim()) throw new Error('[M2-Ventas] Debe indicar el motivo de anulación del pedido.');

    doc.status = 'CREDITED';
    for (const item of doc.payload.items) {
      const prod = this.inventory.getProduct(item.skuCode);
      await this.inventory.receiveStock(item.skuCode, item.quantity, prod.avgCostUsd, `ANUL-${deliveryDocNo}`, 'CREDIT_NOTE_IN');
    }

    this.cancelledOrders.push({ docNumber: deliveryDocNo, reason, cancelledAt: new Date().toISOString() });
    await this.bus.publish(
      'sales.order.cancelled',
      { deliveryDocNo, reason },
      `[M2] Pedido/N.E. ${deliveryDocNo} ANULADO administrativamente (${reason}) → Stock liberado sin afectar SENIAT.`
    );
  }

  /**
   * Anulación de Factura Fiscal (POST-FISCAL · Art. 12 PA SNAT/2026/00093):
   * Emite Nota de Crédito vinculada y reversa Inventario + Contabilidad VEN-NIF + Libro IVA.
   */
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
      { accountCode: '1.1.01', accountName: 'Banco Bs / Saldo a Favor Cliente', debitVes: 0, creditVes: nc.payload.totalVes },
    ]);

    await this.accounting.postEntry(`Reingreso Inventario ${nc.payload.sequenceNumber}`, nc.payload.sequenceNumber, [
      { accountCode: '1.1.04', accountName: 'Inventario de Mercancías', debitVes: nc.costVes, creditVes: 0 },
      { accountCode: '5.1.01', accountName: 'Costo de Venta', debitVes: 0, creditVes: nc.costVes },
    ]);

    this.accounting.recordVatSalesBook(nc);
    return nc;
  }
}
