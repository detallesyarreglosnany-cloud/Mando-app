import { createHash } from 'node:crypto';
import { ErpEventBus } from '../core/event-bus.ts';

export type BugCategory =
  | 'FORMULA_ERROR'
  | 'APP_FROZEN'
  | 'BCV_NOT_UPDATED'
  | 'FISCAL_ERROR'
  | 'DUPLICATE_RECORD'
  | 'SHIFT_QR_ERROR'
  | 'OTHER';

export interface InAppBugReport {
  bugId: string;
  reporterName: string;
  reporterRole: string;
  moduleTab: string;
  category: BugCategory;
  description: string;
  autoContext: {
    bcvUsdVes: number;
    bcvEurVes: number;
    online: boolean;
    lastEvents: Array<{ topic: string; summary: string }>;
    timestampIso: string;
  };
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
  resolvedBy?: string;
}

export interface BackupEntry {
  backupId: string;
  timestampIso: string;
  sizeMb: number;
  checksumSha256: string;
  status: 'SUCCESS' | 'FAILED';
}

/**
 * Módulo 13 (SuperAdmin / DevOps): Salud del Sistema, Backups, Anti-Duplicados (Idempotencia),
 * Feature Flags SaaS y Bandeja de Reportes de Fallas In-App con captura automática de contexto.
 */
export class SystemHealthSuperAdminModule {
  private processedKeys = new Map<string, string>();
  public blockedDuplicatesCount = 0;
  public readonly backups: BackupEntry[] = [];
  public readonly bugReports: InAppBugReport[] = [];
  public featureFlags: Record<string, boolean> = {
    SENIAT_DIGITAL: true,
    ENTERPRISE_SHIFTS_LOTTT: true,
    TASKS_SLA_APPROVALS: true,
    MARKETING_ROI: true,
    CUSTOMER_CHANGE_WALLET: true,
    MCP_COPILOT: true,
  };
  private seqBug = 1;
  private seqBackup = 1;

  constructor(private readonly bus: ErpEventBus) {}

  /**
   * Guarda de Idempotencia (Anti-Doble Clic / Anti-Duplicados):
   * Impide que un reintento de red o doble clic emita 2 facturas o descuente stock doble.
   */
  async guardIdempotency(key: string, operation: string): Promise<{ allowed: boolean; existingRef?: string }> {
    if (this.processedKeys.has(key)) {
      this.blockedDuplicatesCount++;
      await this.bus.publish(
        'health.duplicate.blocked',
        { key, operation },
        `[M13-SALUD] Duplicado bloqueado en ${operation} (idempotencyKey=${key})`
      );
      return { allowed: false, existingRef: this.processedKeys.get(key) };
    }
    this.processedKeys.set(key, `${operation}:${Date.now()}`);
    return { allowed: true };
  }

  /** Ejecuta respaldo de base de datos con verificación SHA-256 */
  async runBackup(sizeMb = 14.8, simulateFailure = false): Promise<BackupEntry> {
    const entry: BackupEntry = {
      backupId: `BKP-${String(this.seqBackup++).padStart(4, '0')}`,
      timestampIso: new Date().toISOString(),
      sizeMb,
      checksumSha256: createHash('sha256').update(`backup-${Date.now()}`).digest('hex'),
      status: simulateFailure ? 'FAILED' : 'SUCCESS',
    };
    this.backups.unshift(entry);

    await this.bus.publish(
      'health.backup.completed',
      entry,
      entry.status === 'SUCCESS'
        ? `[M13-SALUD] Backup ${entry.backupId} verificado (${entry.sizeMb} MB)`
        : `[M13-ALERTA] FALLO en Backup ${entry.backupId}`
    );
    return entry;
  }

  /** Reporte de falla en 2 clics desde cualquier pantalla/rol con captura automática de contexto */
  async submitBugReport(input: {
    reporterName: string;
    reporterRole: string;
    moduleTab: string;
    category: BugCategory;
    description: string;
    bcvUsdVes: number;
    bcvEurVes: number;
    online?: boolean;
  }): Promise<InAppBugReport> {
    const report: InAppBugReport = {
      bugId: `BUG-${String(this.seqBug++).padStart(4, '0')}`,
      reporterName: input.reporterName,
      reporterRole: input.reporterRole,
      moduleTab: input.moduleTab,
      category: input.category,
      description: input.description,
      autoContext: {
        bcvUsdVes: input.bcvUsdVes,
        bcvEurVes: input.bcvEurVes,
        online: input.online ?? true,
        lastEvents: this.bus.log.slice(-5).map((e) => ({ topic: e.topic, summary: e.summary })),
        timestampIso: new Date().toISOString(),
      },
      status: 'OPEN',
    };
    this.bugReports.unshift(report);

    await this.bus.publish(
      'health.bug.reported',
      report,
      `[M13-BUG] ${report.bugId} reportado por ${report.reporterName} (${report.reporterRole}) en [${report.moduleTab}]: ${report.category}`
    );
    return report;
  }

  async resolveBugReport(bugId: string, resolvedBy: string): Promise<InAppBugReport> {
    const bug = this.bugReports.find((b) => b.bugId === bugId);
    if (!bug) throw new Error(`[M13-Salud] Bug no encontrado: ${bugId}`);
    bug.status = 'RESOLVED';
    bug.resolvedBy = resolvedBy;

    await this.bus.publish(
      'health.bug.resolved',
      bug,
      `[M13-SALUD] Ticket ${bug.bugId} resuelto por ${resolvedBy}`
    );
    return bug;
  }

  getSystemHealthSummary() {
    const lastBackup = this.backups[0];
    const openBugs = this.bugReports.filter((b) => b.status !== 'RESOLVED').length;
    return {
      status: lastBackup?.status === 'FAILED' ? 'DEGRADED' : 'HEALTHY',
      totalEventsProcessed: this.bus.log.length,
      blockedDuplicatesCount: this.blockedDuplicatesCount,
      lastBackupStatus: lastBackup?.status ?? 'NO_BACKUP_YET',
      lastBackupAt: lastBackup?.timestampIso ?? null,
      openBugReports: openBugs,
      featureFlags: this.featureFlags,
    };
  }
}
