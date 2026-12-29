import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

export interface PayrollRunResult {
  grossSalaryVes: number;
  lotttSurchargesVes: number;  // Horas extras +50%, Bono nocturno +30%, Feriados +150%
  commissionsVes: number;      // Comisiones sobre ventas efectivamente cobradas
  cestaticketVes: number;
  ssoEmployeeVes: number;      // 4% Seguro Social Obligatorio
  rpeEmployeeVes: number;      // 0.5% Régimen Prestacional de Empleo
  faovEmployeeVes: number;     // 1% Fondo de Ahorro Obligatorio para la Vivienda
  netPayVes: number;
}

export class PayrollLotttModule {
  public accruedSurchargesVes = 0;
  public accruedCommissionsVes = 0;

  constructor(private readonly accounting: AccountingVenNifModule) {}

  /** Recibe recargos LOTTT automáticamente desde M10 (Turnos & Asistencia) */
  accrueLotttSurcharge(amountVes: number): void {
    this.accruedSurchargesVes += amountVes;
  }

  /** Recibe comisiones únicamente sobre ventas efectivamente cobradas desde M5 (Tesorería) */
  accrueCollectedCommission(amountVes: number): void {
    this.accruedCommissionsVes += amountVes;
  }

  async runMonthlyPayroll(params: {
    period: string;
    baseSalariesVes: number;
    cestaticketVes: number;
  }): Promise<PayrollRunResult> {
    const lotttSurchargesVes = this.accruedSurchargesVes;
    const commissionsVes = this.accruedCommissionsVes;
    const taxableWageVes = params.baseSalariesVes + lotttSurchargesVes + commissionsVes;

    const ssoEmployeeVes = taxableWageVes * 0.04;
    const rpeEmployeeVes = taxableWageVes * 0.005;
    const faovEmployeeVes = taxableWageVes * 0.01;
    const totalDeductions = ssoEmployeeVes + rpeEmployeeVes + faovEmployeeVes;
    const netPayVes = taxableWageVes - totalDeductions + params.cestaticketVes;

    await this.accounting.postEntry(`Nómina LOTTT ${params.period}`, `NOM-${params.period}`, [
      { accountCode: '6.1.01', accountName: 'Gasto Sueldos y Salarios', debitVes: params.baseSalariesVes, creditVes: 0 },
      { accountCode: '6.1.03', accountName: 'Gasto Recargos LOTTT (Extras/Nocturno/Feriado)', debitVes: lotttSurchargesVes, creditVes: 0 },
      { accountCode: '6.1.04', accountName: 'Gasto Comisiones por Ventas Cobradas', debitVes: commissionsVes, creditVes: 0 },
      { accountCode: '6.1.02', accountName: 'Gasto Cestaticket Socialista', debitVes: params.cestaticketVes, creditVes: 0 },
      { accountCode: '2.1.05', accountName: 'Retenciones Laborales por Pagar (SSO/RPE/FAOV)', debitVes: 0, creditVes: totalDeductions },
      { accountCode: '2.1.06', accountName: 'Nómina por Pagar', debitVes: 0, creditVes: netPayVes },
    ]);

    this.accruedSurchargesVes = 0;
    this.accruedCommissionsVes = 0;

    return {
      grossSalaryVes: params.baseSalariesVes,
      lotttSurchargesVes,
      commissionsVes,
      cestaticketVes: params.cestaticketVes,
      ssoEmployeeVes,
      rpeEmployeeVes,
      faovEmployeeVes,
      netPayVes,
    };
  }
}
