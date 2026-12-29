import { ErpEventBus } from '../core/event-bus.ts';
import type { TenantConfig } from '../core/types.ts';
import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import { TreasuryFxModule } from '../m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

export interface RetentionVoucher {
  voucherNumber: string; // 14 dígitos: AAAAMMSSSSSSSS (Art. 18 PA 00093)
  supplierRif: string;
  supplierName: string;
  supplierInvoiceNo: string;
  baseVes: number;
  ivaVes: number;
  retainedVes: number;
}

export class PurchasesRetentionsModule {
  private seqRetention = 1;
  public readonly retentions: RetentionVoucher[] = [];

  constructor(
    private readonly tenant: TenantConfig,
    private readonly bus: ErpEventBus,
    private readonly inventory: InventoryModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule
  ) {}

  async registerPurchase(input: {
    supplierRif: string;
    supplierName: string;
    supplierInvoiceNo: string;
    sku: string;
    quantity: number;
    unitCostUsd: number;
    bcvRate: number;
    retentionPct?: 75 | 100;
  }): Promise<RetentionVoucher | null> {
    const prod = this.inventory.getProduct(input.sku);
    await this.inventory.receiveStock(
      input.sku,
      input.quantity,
      input.unitCostUsd,
      `FAC-P-${input.supplierInvoiceNo}`,
      'PURCHASE_IN'
    );

    const baseVes = input.quantity * input.unitCostUsd * input.bcvRate;
    const ivaVes = prod.taxRate > 0 ? baseVes * (prod.taxRate / 100) : 0;
    const retPct = this.tenant.isSpecialTaxpayer ? (input.retentionPct ?? 75) : 0;
    const retainedVes = ivaVes * (retPct / 100);
    const netPayableVes = baseVes + ivaVes - retainedVes;

    this.treasury.recordPayable(netPayableVes / input.bcvRate);

    let voucher: RetentionVoucher | null = null;
    if (retainedVes > 0) {
      const now = new Date();
      const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const voucherNumber = `${yyyymm}${String(this.seqRetention++).padStart(8, '0')}`; // 14 chars Art. 18
      voucher = {
        voucherNumber,
        supplierRif: input.supplierRif,
        supplierName: input.supplierName,
        supplierInvoiceNo: input.supplierInvoiceNo,
        baseVes,
        ivaVes,
        retainedVes,
      };
      this.retentions.push(voucher);
    }

    await this.accounting.postEntry(
      `Compra ${input.supplierInvoiceNo} (${input.supplierRif})`,
      `FAC-P-${input.supplierInvoiceNo}`,
      [
        { accountCode: '1.1.04', accountName: 'Inventario de Mercancías', debitVes: baseVes, creditVes: 0 },
        { accountCode: '1.1.05', accountName: 'Crédito Fiscal IVA', debitVes: ivaVes, creditVes: 0 },
        { accountCode: '2.1.04', accountName: 'Retención IVA por Enterar', debitVes: 0, creditVes: retainedVes },
        { accountCode: '2.1.01', accountName: 'Cuentas por Pagar Proveedores', debitVes: 0, creditVes: netPayableVes },
      ]
    );

    await this.bus.publish(
      'purchases.registered',
      { invoice: input.supplierInvoiceNo, voucher },
      `[M4] Compra ${input.supplierInvoiceNo} registrada` + (voucher ? ` + Retención IVA ${voucher.voucherNumber}` : '')
    );

    return voucher;
  }
}
