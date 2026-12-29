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

export interface PaymentBreakdown {
  efectivoBs: number;
  puntoVentaBs: number;
  pagoMovilBs: number;
  transferenciaBs: number;
  biopagoBs: number;
  efectivoUsd: number;
  zelleUsd: number;
  binanceUsdt: number;
  efectivoEur: number;
  casheaUsd: number;
  creditUsd: number;
}

export interface DailyCashClosingReport {
  closingId: string;
  closedAtIso: string;
  expected: PaymentBreakdown;
  declaredVes: number;
  declaredUsd: number;
  declaredEur: number;
  diffVes: number;
  diffUsd: number;
  diffEur: number;
  isBalanced: boolean;
}

export class TreasuryFxModule {
  public bankVes = 0;
  public cashUsd = 0;
  public cashEur = 0;
  public cxcUsd = 0;
  public cxpUsd = 0;
  public fxDifferentialAccumVes = 0;
  public readonly receivables: ReceivableCxc[] = [];
  public readonly cashClosings: DailyCashClosingReport[] = [];
  private seqClose = 1;

  public dailyBreakdown: PaymentBreakdown = {
    efectivoBs: 0,
    puntoVentaBs: 0,
    pagoMovilBs: 0,
    transferenciaBs: 0,
    biopagoBs: 0,
    efectivoUsd: 0,
    zelleUsd: 0,
    binanceUsdt: 0,
    efectivoEur: 0,
    casheaUsd: 0,
    creditUsd: 0,
  };

  constructor(private readonly bus: ErpEventBus) {}

  async recordSalePayments(
    docNumber: string,
    customerName: string,
    p: PaymentSplit,
    igtfUsd: number,
    bcvRate: number
  ): Promise<void> {
    const efBs = p.efectivoBs ?? 0;
    const posBs = p.puntoVentaBs ?? 0;
    const pmBs = (p.pagoMovilBs ?? 0) + (p.bankVes ?? 0);
    const trBs = p.transferenciaBs ?? 0;
    const bioBs = p.biopagoBs ?? 0;
    const totalVes = efBs + posBs + pmBs + trBs + bioBs;

    const efUsd = (p.efectivoUsd ?? 0) + (p.cashUsd ?? 0) + igtfUsd;
    const zelle = p.zelleUsd ?? 0;
    const binance = p.binanceUsdt ?? 0;
    const totalUsd = efUsd + zelle + binance;

    const eur = p.efectivoEur ?? 0;
    const cashea = p.casheaUsd ?? 0;
    const credit = p.creditUsd ?? 0;

    this.dailyBreakdown.efectivoBs += efBs;
    this.dailyBreakdown.puntoVentaBs += posBs;
    this.dailyBreakdown.pagoMovilBs += pmBs;
    this.dailyBreakdown.transferenciaBs += trBs;
    this.dailyBreakdown.biopagoBs += bioBs;
    this.dailyBreakdown.efectivoUsd += efUsd;
    this.dailyBreakdown.zelleUsd += zelle;
    this.dailyBreakdown.binanceUsdt += binance;
    this.dailyBreakdown.efectivoEur += eur;
    this.dailyBreakdown.casheaUsd += cashea;
    this.dailyBreakdown.creditUsd += credit;

    this.bankVes += totalVes;
    this.cashUsd += totalUsd;
    this.cashEur += eur;
    this.cxcUsd += cashea + credit;

    if (cashea + credit > 0) {
      this.receivables.push({
        docNumber,
        customerName,
        amountUsd: cashea + credit,
        originBcvRate: bcvRate,
        status: 'OPEN',
        fxDifferentialVes: 0,
      });
    }

    await this.bus.publish(
      'treasury.sale.recorded',
      { docNumber, breakdown: this.dailyBreakdown },
      `[M5] Cobro ${docNumber}: Bs.${totalVes.toFixed(2)} | USD $${totalUsd.toFixed(2)} | EUR €${eur.toFixed(2)} | CxC $${(cashea + credit).toFixed(2)}`
    );
  }

  /** Ejecuta Cierre de Caja Ciego administrativo por moneda y genera alerta si hay descuadre */
  async executeDailyCashClosing(declared: {
    declaredVes: number;
    declaredUsd: number;
    declaredEur: number;
  }): Promise<DailyCashClosingReport> {
    const expectedVes =
      this.dailyBreakdown.efectivoBs +
      this.dailyBreakdown.puntoVentaBs +
      this.dailyBreakdown.pagoMovilBs +
      this.dailyBreakdown.transferenciaBs +
      this.dailyBreakdown.biopagoBs;
    const expectedUsd =
      this.dailyBreakdown.efectivoUsd +
      this.dailyBreakdown.zelleUsd +
      this.dailyBreakdown.binanceUsdt;
    const expectedEur = this.dailyBreakdown.efectivoEur;

    const diffVes = declared.declaredVes - expectedVes;
    const diffUsd = declared.declaredUsd - expectedUsd;
    const diffEur = declared.declaredEur - expectedEur;
    const isBalanced =
      Math.abs(diffVes) < 0.05 && Math.abs(diffUsd) < 0.05 && Math.abs(diffEur) < 0.05;

    const report: DailyCashClosingReport = {
      closingId: `CIE-${String(this.seqClose++).padStart(4, '0')}`,
      closedAtIso: new Date().toISOString(),
      expected: { ...this.dailyBreakdown },
      declaredVes: declared.declaredVes,
      declaredUsd: declared.declaredUsd,
      declaredEur: declared.declaredEur,
      diffVes,
      diffUsd,
      diffEur,
      isBalanced,
    };
    this.cashClosings.unshift(report);

    await this.bus.publish(
      'treasury.cash.closed',
      report,
      isBalanced
        ? `[M5] Cierre de Caja ${report.closingId} CUADRADO al 100%.`
        : `[M5-ALERTA] Descuadre en Cierre ${report.closingId}: Bs.${diffVes.toFixed(2)} | $${diffUsd.toFixed(2)} | €${diffEur.toFixed(2)}`
    );
    return report;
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
