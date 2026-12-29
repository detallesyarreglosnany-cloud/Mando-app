import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

export interface PayrollRunResult {
  grossSalaryVes: number;
  cestaticketVes: number;
  ssoEmployeeVes: number;  // 4% Seguro Social Obligatorio
  rpeEmployeeVes: number;  // 0.5% Régimen Prestacional de Empleo
  faovEmployeeVes: number; // 1% Fondo de Ahorro Obligatorio para la Vivienda
  netPayVes: number;
}

export class PayrollLotttModule {
  constructor(private readonly accounting: AccountingVenNifModule) {}

  async runMonthlyPayroll(params: {
    period: string;
    baseSalariesVes: number;
    cestaticketVes: number;
  }): Promise<PayrollRunResult> {
    const ssoEmployeeVes = params.baseSalariesVes * 0.04;
    const rpeEmployeeVes = params.baseSalariesVes * 0.005;
    const faovEmployeeVes = params.baseSalariesVes * 0.01;
    const totalDeductions = ssoEmployeeVes + rpeEmployeeVes + faovEmployeeVes;
    const netPayVes = params.baseSalariesVes - totalDeductions + params.cestaticketVes;

    await this.accounting.postEntry(`Nómina LOTTT ${params.period}`, `NOM-${params.period}`, [
      { accountCode: '6.1.01', accountName: 'Gasto Sueldos y Salarios', debitVes: params.baseSalariesVes, creditVes: 0 },
      { accountCode: '6.1.02', accountName: 'Gasto Cestaticket Socialista', debitVes: params.cestaticketVes, creditVes: 0 },
      { accountCode: '2.1.05', accountName: 'Retenciones Laborales por Pagar (SSO/RPE/FAOV)', debitVes: 0, creditVes: totalDeductions },
      { accountCode: '2.1.06', accountName: 'Nómina por Pagar', debitVes: 0, creditVes: netPayVes },
    ]);

    return {
      grossSalaryVes: params.baseSalariesVes,
      cestaticketVes: params.cestaticketVes,
      ssoEmployeeVes,
      rpeEmployeeVes,
      faovEmployeeVes,
      netPayVes,
    };
  }
}
