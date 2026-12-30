import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import { FiscalSeniatModule } from '../m3-fiscal-seniat/fiscal.service.ts';
import { TreasuryFxModule } from '../m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';
import { AttendanceShiftsModule } from '../m10-turnos-asistencia/attendance.service.ts';
import { OperationsSlaApprovalsModule } from '../m11-tareas-sla-aprobaciones/operations.service.ts';
import { SystemHealthSuperAdminModule } from '../m13-salud-superadmin/health.service.ts';

export interface ActiveErpAlert {
  alertId: string;
  severity: 'CRITICAL' | 'WARNING';
  moduleTab: 'inventory' | 'fiscal' | 'treasury' | 'accounting' | 'shifts' | 'ops' | 'health';
  targetEntityId: string;
  title: string;
  detail: string;
  actionLabel: string;
}

/**
 * Motor de Alertas Activas y Conciliación con Deep-Links.
 * Inspecciona todos los módulos en tiempo real y genera alertas accionables
 * que llevan al usuario directo al registro descuadrado o pendiente.
 */
export class ActiveAlertsEngine {
  constructor(
    private readonly inventory: InventoryModule,
    private readonly fiscal: FiscalSeniatModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule,
    private readonly attendance: AttendanceShiftsModule,
    private readonly operations: OperationsSlaApprovalsModule,
    private readonly health?: SystemHealthSuperAdminModule
  ) {}

  evaluateAll(): ActiveErpAlert[] {
    const alerts: ActiveErpAlert[] = [];

    // 1. M5 Tesorería: Descuadre en Cierre de Caja Ciego
    const lastClose = this.treasury.cashClosings[0];
    if (lastClose && !lastClose.isBalanced) {
      alerts.push({
        alertId: `ALT-CASH-${lastClose.closingId}`,
        severity: 'CRITICAL',
        moduleTab: 'treasury',
        targetEntityId: lastClose.closingId,
        title: `Descuadre en Cierre de Caja ${lastClose.closingId}`,
        detail: `Diferencia detectada: Bs.${lastClose.diffVes.toFixed(2)} | USD $${lastClose.diffUsd.toFixed(2)} | EUR €${lastClose.diffEur.toFixed(2)}`,
        actionLabel: 'Auditar caja →',
      });
    }

    // 2. M3 Fiscal SENIAT: Facturas en contingencia offline pendientes de subir PDF (Art. 7 PA 00093)
    const pendingContingency = this.fiscal.vault.filter((d) => d.stamp.contingencyPendingUpload);
    for (const doc of pendingContingency) {
      alerts.push({
        alertId: `ALT-FIS-${doc.payload.sequenceNumber}`,
        severity: 'CRITICAL',
        moduleTab: 'fiscal',
        targetEntityId: doc.payload.sequenceNumber,
        title: `Contingencia SENIAT sin reportar: ${doc.payload.sequenceNumber}`,
        detail: 'Art. 7 PA 00093: Enviar PDF al día siguiente a la imprenta digital o API SENIAT.',
        actionLabel: 'Reportar PDF →',
      });
    }

    // 3. M6 Contabilidad VEN-NIF: Descuadre Partida Doble
    const trial = this.accounting.getTrialBalanceTotals();
    if (!trial.isBalanced) {
      alerts.push({
        alertId: 'ALT-ACC-UNBALANCED',
        severity: 'CRITICAL',
        moduleTab: 'accounting',
        targetEntityId: 'TRIAL_BALANCE',
        title: 'Descuadre contable VEN-NIF (Debe ≠ Haber)',
        detail: `Debe: Bs.${trial.totalDebitVes.toFixed(2)} vs Haber: Bs.${trial.totalCreditVes.toFixed(2)}`,
        actionLabel: 'Revisar Libro Diario →',
      });
    }

    // 4. M1 Inventario: Productos bajo stock mínimo
    for (const prod of this.inventory.getLowStockAlerts()) {
      alerts.push({
        alertId: `ALT-INV-${prod.sku}`,
        severity: 'WARNING',
        moduleTab: 'inventory',
        targetEntityId: prod.sku,
        title: `Stock crítico en ${prod.sku} (${prod.name})`,
        detail: `Existencia actual: ${prod.stock} uds (mínimo configurado: ${prod.minStock}).`,
        actionLabel: 'Reponer stock →',
      });
    }

    // 5. M11 Operaciones: Tareas SLA escaladas y Aprobaciones pendientes
    for (const t of this.operations.tasks.filter((x) => x.status === 'ESCALATED')) {
      alerts.push({
        alertId: `ALT-SLA-${t.taskId}`,
        severity: 'CRITICAL',
        moduleTab: 'ops',
        targetEntityId: t.taskId,
        title: `SLA Vencido: ${t.title}`,
        detail: `Rol responsable: ${t.assignedRole} · Escalada a ${t.escalatedToRole ?? 'SUPERVISOR'}.`,
        actionLabel: 'Resolver tarea →',
      });
    }
    for (const a of this.operations.approvals.filter((x) => x.status === 'PENDING')) {
      alerts.push({
        alertId: `ALT-APR-${a.requestId}`,
        severity: 'WARNING',
        moduleTab: 'ops',
        targetEntityId: a.requestId,
        title: `Aprobación retenida: ${a.actionType} ($${a.amountUsd.toFixed(2)})`,
        detail: `Requiere autorización de ${a.requiredApproverRole}.`,
        actionLabel: 'Aprobar ahora →',
      });
    }

    // 6. M10 Turnos: Turnos programados aún sin fichar
    for (const s of this.attendance.shifts.filter((x) => x.status === 'SCHEDULED')) {
      alerts.push({
        alertId: `ALT-SHF-${s.shiftId}`,
        severity: 'WARNING',
        moduleTab: 'shifts',
        targetEntityId: s.shiftId,
        title: `Turno sin fichar: ${s.employeeId} (${s.role})`,
        detail: `Turno ${s.shiftType} en ${s.costCenter} aún pendiente de check-in QR/GPS.`,
        actionLabel: 'Ver turno / Suplente →',
      });
    }

    // 7. M13 Salud SuperAdmin: Reportes de Fallas In-App abiertos o Backup fallido
    if (this.health) {
      for (const bug of this.health.bugReports.filter((b) => b.status !== 'RESOLVED')) {
        alerts.push({
          alertId: `ALT-BUG-${bug.bugId}`,
          severity: 'CRITICAL',
          moduleTab: 'health',
          targetEntityId: bug.bugId,
          title: `Falla reportada (${bug.category}) en [${bug.moduleTab}]`,
          detail: `Reportó ${bug.reporterName} (${bug.reporterRole}): "${bug.description}"`,
          actionLabel: 'Diagnosticar →',
        });
      }
      const lastBkp = this.health.backups[0];
      if (lastBkp && lastBkp.status === 'FAILED') {
        alerts.push({
          alertId: `ALT-BKP-${lastBkp.backupId}`,
          severity: 'CRITICAL',
          moduleTab: 'health',
          targetEntityId: lastBkp.backupId,
          title: `Fallo en Respaldo Automático ${lastBkp.backupId}`,
          detail: 'Verificar almacenamiento y ejecutar respaldo manual inmediato.',
          actionLabel: 'Ver Salud →',
        });
      }
    }

    return alerts;
  }
}
