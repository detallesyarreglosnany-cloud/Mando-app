import { ErpEventBus } from './core/event-bus.ts';
import { BcvRatesService } from './core/bcv-rates.service.ts';
import { ActiveAlertsEngine } from './core/alerts.service.ts';
import type { TenantConfig } from './core/types.ts';
import { InventoryModule } from './m1-inventario/inventory.service.ts';
import { SalesPosModule } from './m2-pos-ventas/sales.service.ts';
import { createFiscalAdapter } from './m3-fiscal-seniat/adapters/fiscal-adapters.ts';
import { FiscalSeniatModule } from './m3-fiscal-seniat/fiscal.service.ts';
import { PurchasesRetentionsModule } from './m4-compras-retenciones/purchases.service.ts';
import { TreasuryFxModule } from './m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from './m6-contabilidad-vennif/accounting.service.ts';
import { PayrollLotttModule } from './m7-nomina-lottt/payroll.service.ts';
import { ErpMcpServer } from './m8-mcp-ia/mcp-tools.service.ts';
import { AttendanceShiftsModule } from './m10-turnos-asistencia/attendance.service.ts';
import { OperationsSlaApprovalsModule } from './m11-tareas-sla-aprobaciones/operations.service.ts';

/**
 * NúcleoERP VE — Contenedor Modular Enterprise.
 * Incluye Motor de Alertas Activas con Deep-Links, Cron BCV Inteligente (USD/EUR),
 * Cierre de Caja Venezolano completo y sincronización por Event Bus.
 */
export class NucleoErpKernel {
  public readonly bus: ErpEventBus;
  public readonly bcvRates: BcvRatesService;
  public readonly inventory: InventoryModule;
  public readonly fiscal: FiscalSeniatModule;
  public readonly treasury: TreasuryFxModule;
  public readonly accounting: AccountingVenNifModule;
  public readonly sales: SalesPosModule;
  public readonly purchases: PurchasesRetentionsModule;
  public readonly payroll: PayrollLotttModule;
  public readonly attendance: AttendanceShiftsModule;
  public readonly operations: OperationsSlaApprovalsModule;
  public readonly alerts: ActiveAlertsEngine;
  public readonly mcp: ErpMcpServer;

  constructor(public readonly tenant: TenantConfig) {
    this.bus = new ErpEventBus();
    this.bcvRates = new BcvRatesService(this.bus, tenant.bcvRate, tenant.eurBcvRate);
    this.inventory = new InventoryModule(this.bus);
    this.fiscal = new FiscalSeniatModule(createFiscalAdapter(tenant.fiscalProvider), this.bus);
    this.treasury = new TreasuryFxModule(this.bus);
    this.accounting = new AccountingVenNifModule(this.bus);
    this.sales = new SalesPosModule(
      tenant,
      this.bus,
      this.inventory,
      this.fiscal,
      this.treasury,
      this.accounting
    );
    this.purchases = new PurchasesRetentionsModule(
      tenant,
      this.bus,
      this.inventory,
      this.treasury,
      this.accounting
    );
    this.payroll = new PayrollLotttModule(this.accounting);
    this.attendance = new AttendanceShiftsModule(this.bus);
    this.operations = new OperationsSlaApprovalsModule(this.bus);
    this.alerts = new ActiveAlertsEngine(
      this.inventory,
      this.fiscal,
      this.treasury,
      this.accounting,
      this.attendance,
      this.operations
    );
    this.mcp = new ErpMcpServer(
      this.inventory,
      this.fiscal,
      this.purchases,
      this.treasury,
      this.accounting,
      this.attendance,
      this.operations
    );

    // 1. Al fichar entrada de turno (M10) → generar checklist automático y conteo cíclico ABC (M11)
    this.bus.on('attendance.shift.started', async ({ shift }) => {
      await this.operations.generateShiftChecklist(
        shift.employeeId,
        shift.role,
        shift.costCenter,
        shift.shiftId
      );
    });

    // 2. Al cerrar turno (M10) → acumular recargos LOTTT (extras/nocturno/feriado) directo a Nómina (M7)
    this.bus.on('attendance.shift.closed', async ({ totalSurchargeVes }) => {
      if (totalSurchargeVes > 0) {
        this.payroll.accrueLotttSurcharge(totalSurchargeVes);
      }
    });

    // 3. Al confirmar venta (M2) → disparar Hand-off automático a Almacén (Picking/Despacho SLA en M11)
    this.bus.on('sales.order.completed', async ({ seqNo, isFiscal }) => {
      if (isFiscal) {
        await this.operations.createTask({
          category: 'PICKING_HANDOFF',
          title: `Picking y despacho para factura ${seqNo}`,
          assignedRole: 'ALMACENISTA',
          costCenter: 'DEP-ALM',
          sourceRef: seqNo,
          slaMinutes: 30,
        });
      }
    });

    // 4. Al cobrar CxC (M5) → contabilizar Diferencial Cambiario (M6) + acumular comisión (2%) en Nómina (M7)
    this.bus.on('treasury.cxc.collected', async (evt) => {
      const lines = [
        { accountCode: '1.1.01', accountName: 'Banco Bs (Cobro CxC)', debitVes: evt.collectedVes, creditVes: 0 },
        { accountCode: '1.1.03', accountName: 'Cuentas por Cobrar', debitVes: 0, creditVes: evt.originVes },
      ];
      if (evt.fxDifferentialVes > 0) {
        lines.push({ accountCode: '4.2.01', accountName: 'Ganancia Diferencial Cambiario', debitVes: 0, creditVes: evt.fxDifferentialVes });
      } else if (evt.fxDifferentialVes < 0) {
        lines.push({ accountCode: '5.2.01', accountName: 'Pérdida Diferencial Cambiario', debitVes: Math.abs(evt.fxDifferentialVes), creditVes: 0 });
      }
      await this.accounting.postEntry(
        `Cobro CxC ${evt.docNumber} + Dif. Cambiario`,
        evt.docNumber,
        lines
      );
      this.payroll.accrueCollectedCommission(evt.collectedVes * 0.02);
    });
  }
}
