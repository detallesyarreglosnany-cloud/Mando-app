import { ErpEventBus } from '../core/event-bus.ts';
import type { PaymentSplit } from '../core/types.ts';

export interface ReceivableCxc {
  docNumber: string;
  customerName: string;
  amountUsd: number;
  originBcvRate: number;
  status: 'OPEN' | 'COLLECTED';
  fxDifferentialVes: number;
}

export class TreasuryFxModule {
  public bankVes = 0;
  public cashUsd = 0;
  public cxcUsd = 0;
  public cxpUsd = 0;
  public fxDifferentialAccumVes = 0;
  public readonly receivables: ReceivableCxc[] = [];

  constructor(private readonly bus: ErpEventBus) {}

  async recordSalePayments(
    docNumber: string,
    customerName: string,
    payments: PaymentSplit,
    igtfUsd: number,
    bcvRate: number
  ): Promise<void> {
    this.bankVes += payments.bankVes;
    this.cashUsd += payments.cashUsd + igtfUsd;
    this.cxcUsd += payments.creditUsd;

    if (payments.creditUsd > 0) {
      this.receivables.push({
        docNumber,
        customerName,
        amountUsd: payments.creditUsd,
        originBcvRate: bcvRate,
        status: 'OPEN',
        fxDifferentialVes: 0,
      });
    }

    await this.bus.publish(
      'treasury.sale.recorded',
      { docNumber, payments, igtfUsd },
      `[M5] Cobro registrado ${docNumber} (Bs.${payments.bankVes.toFixed(2)} | $${(payments.cashUsd + igtfUsd).toFixed(2)} | CxC $${payments.creditUsd.toFixed(2)})`
    );
  }

  /** Cobra una CxC a la tasa BCV vigente y calcula el Diferencial Cambiario exacto */
  async collectReceivable(
    docNumber: string,
    todayBcvRate: number
  ): Promise<{ originVes: number; collectedVes: number; fxDifferentialVes: number }> {
    const rec = this.receivables.find((r) => r.docNumber === docNumber && r.status === 'OPEN');
    if (!rec) throw new Error(`[M5-Tesorería] CxC abierta no encontrada: ${docNumber}`);

    const originVes = rec.amountUsd * rec.originBcvRate;
    const collectedVes = rec.amountUsd * todayBcvRate;
    const fxDifferentialVes = collectedVes - originVes;

    rec.status = 'COLLECTED';
    rec.fxDifferentialVes = fxDifferentialVes;
    this.cxcUsd = Math.max(0, this.cxcUsd - rec.amountUsd);
    this.bankVes += collectedVes;
    this.fxDifferentialAccumVes += fxDifferentialVes;

    await this.bus.publish(
      'treasury.cxc.collected',
      { docNumber, originVes, collectedVes, fxDifferentialVes, todayBcvRate },
      `[M5] Cobro CxC ${docNumber} → Diferencial Cambiario: Bs.${fxDifferentialVes.toFixed(2)}`
    );

    return { originVes, collectedVes, fxDifferentialVes };
  }

  recordPayable(netPayableUsd: number): void {
    this.cxpUsd += netPayableUsd;
  }
}
