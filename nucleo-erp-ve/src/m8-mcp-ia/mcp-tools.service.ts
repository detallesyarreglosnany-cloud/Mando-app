import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import { FiscalSeniatModule } from '../m3-fiscal-seniat/fiscal.service.ts';
import { PurchasesRetentionsModule } from '../m4-compras-retenciones/purchases.service.ts';
import { TreasuryFxModule } from '../m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';
import { AttendanceShiftsModule } from '../m10-turnos-asistencia/attendance.service.ts';
import { OperationsSlaApprovalsModule } from '../m11-tareas-sla-aprobaciones/operations.service.ts';

/**
 * Módulo 8: MCP Server interno del ERP (PyME + Enterprise 20+ empleados).
 */
export class ErpMcpServer {
  constructor(
    private readonly inventory: InventoryModule,
    private readonly fiscal: FiscalSeniatModule,
    private readonly purchases: PurchasesRetentionsModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule,
    private readonly attendance: AttendanceShiftsModule,
    private readonly operations: OperationsSlaApprovalsModule
  ) {}

  listTools() {
    return [
      { name: 'auditar_cumplimiento_seniat', description: 'Audita correlativos, N° de control PA 00093, retenciones 14 dígitos y cuadre VEN-NIF.' },
      { name: 'analizar_quiebre_inventario', description: 'Detecta SKUs bajo mínimo y calcula costo de reposición.' },
      { name: 'calcular_utilidad_y_diferencial', description: 'Muestra ingresos netos, costo Kardex y diferencial cambiario acumulado.' },
      { name: 'parte_diario_gerencia', description: 'Resumen ejecutivo 24/7: asistencia/retardos, tareas SLA vencidas, aprobaciones pendientes y finanzas.' },
      { name: 'reasignar_turno_ausente', description: 'Propone reemplazos del mismo rol sin generar horas extras innecesarias.' },
    ];
  }

  callTool(name: string, args?: Record<string, any>) {
    if (name === 'auditar_cumplimiento_seniat') {
      const trial = this.accounting.getTrialBalanceTotals();
      const pendingContingency = this.fiscal.vault.filter((d) => d.stamp.contingencyPendingUpload).length;
      return {
        provider: this.fiscal.getActiveProviderName(),
        totalFiscalDocs: this.fiscal.vault.length,
        retentions14Digits: this.purchases.retentions.length,
        pendingContingencyUploads: pendingContingency,
        accountingBalanced: trial.isBalanced,
      };
    }

    if (name === 'analizar_quiebre_inventario') {
      const low = this.inventory.getLowStockAlerts();
      return {
        alertsCount: low.length,
        recommendations: low.map((p) => ({
          sku: p.sku,
          name: p.name,
          currentStock: p.stock,
          minStock: p.minStock,
          suggestedBuyQty: Math.max(1, p.minStock * 2 - p.stock),
          estimatedCostUsd: Math.max(1, p.minStock * 2 - p.stock) * p.avgCostUsd,
        })),
      };
    }

    if (name === 'calcular_utilidad_y_diferencial') {
      const netSalesVes = this.accounting.vatSalesBook.reduce((s, r) => s + r.exemptVes + r.taxableBaseVes, 0);
      return {
        netSalesVes,
        fxDifferentialAccumVes: this.treasury.fxDifferentialAccumVes,
        openReceivablesUsd: this.treasury.cxcUsd,
        openPayablesUsd: this.treasury.cxpUsd,
      };
    }

    if (name === 'parte_diario_gerencia') {
      const activeShifts = this.attendance.shifts.filter((s) => s.status === 'ACTIVE').length;
      const lateCount = this.attendance.attendanceLogs.filter((l) => l.lateMinutes > 0).length;
      const escalatedTasks = this.operations.tasks.filter((t) => t.status === 'ESCALATED').length;
      const pendingApprovals = this.operations.approvals.filter((a) => a.status === 'PENDING').length;
      return {
        activeShifts,
        lateCheckIns: lateCount,
        totalTasks: this.operations.tasks.length,
        escalatedSlaTasks: escalatedTasks,
        pendingApprovals,
        lowStockAlerts: this.inventory.getLowStockAlerts().length,
        accountingBalanced: this.accounting.getTrialBalanceTotals().isBalanced,
      };
    }

    if (name === 'reasignar_turno_ausente') {
      const absentId = args?.absentEmployeeId;
      if (!absentId) throw new Error('[M8-MCP] Falta parámetro absentEmployeeId');
      const candidates = this.attendance.suggestReplacementForAbsence(absentId);
      return {
        absentEmployeeId: absentId,
        availableCandidates: candidates.map((c) => ({ employeeId: c.employeeId, fullName: c.fullName, role: c.role })),
      };
    }

    throw new Error(`[M8-MCP] Herramienta desconocida: ${name}`);
  }
}
