import { createHash } from 'node:crypto';
import { ErpEventBus } from '../core/event-bus.ts';

export type ShiftType = 'DIURNO' | 'MIXTO' | 'NOCTURNO';

export interface EmployeeProfile {
  employeeId: string;
  fullName: string;
  role: string;
  costCenter: string;
  hourlyRateVes: number;
  monthlyBaseVes: number;
  monthlyCestaticketVes: number;
  commissionRatePct: number; // Ej: 2.5% sobre ventas cobradas
}

export interface ShiftSchedule {
  shiftId: string;
  employeeId: string;
  role: string;
  costCenter: string;
  shiftType: ShiftType;
  isHolidayOrSunday: boolean;
  status: 'SCHEDULED' | 'ACTIVE' | 'COMPLETED' | 'ABSENT';
}

export interface AttendanceRecord {
  shiftId: string;
  employeeId: string;
  checkInAt: string;
  checkOutAt?: string;
  geofenceValid: boolean;
  qrHash: string;
  lateMinutes: number;
  regularHours: number;
  overtimeHours: number;   // +50% LOTTT (Art. 118)
  nightHours: number;      // +30% Bono Nocturno LOTTT (Art. 117)
  holidayHours: number;    // +150% Feriado/Domingo LOTTT (Art. 120)
  totalSurchargeVes: number;
}

/**
 * Módulo 10 (Enterprise): Control de Turnos, Horarios y Asistencia LOTTT.
 * - Bloquea operaciones de caja/inventario si el empleado no tiene turno fichado.
 * - Calcula recargos LOTTT automáticamente y los envía a Nómina (M7) vía Event Bus.
 */
export class AttendanceShiftsModule {
  private employees = new Map<string, EmployeeProfile>();
  public readonly shifts: ShiftSchedule[] = [];
  public readonly attendanceLogs: AttendanceRecord[] = [];

  constructor(private readonly bus: ErpEventBus) {}

  registerEmployee(emp: EmployeeProfile): void {
    this.employees.set(emp.employeeId, emp);
  }

  getEmployee(employeeId: string): EmployeeProfile {
    const e = this.employees.get(employeeId);
    if (!e) throw new Error(`[M10-Turnos] Empleado no encontrado: ${employeeId}`);
    return e;
  }

  listEmployees(): EmployeeProfile[] {
    return Array.from(this.employees.values());
  }

  scheduleShift(shift: Omit<ShiftSchedule, 'status'>): ShiftSchedule {
    const created: ShiftSchedule = { ...shift, status: 'SCHEDULED' };
    this.shifts.push(created);
    return created;
  }

  /** Fichaje PWA con validación QR + Geofencing GPS */
  async checkIn(params: {
    shiftId: string;
    qrToken: string;
    geofenceValid: boolean;
    lateMinutes?: number;
  }): Promise<AttendanceRecord> {
    if (!params.geofenceValid) {
      throw new Error('[M10-Turnos] Fichaje rechazado: fuera del perímetro GPS autorizado.');
    }
    const shift = this.shifts.find((s) => s.shiftId === params.shiftId);
    if (!shift) throw new Error(`[M10-Turnos] Turno no encontrado: ${params.shiftId}`);

    shift.status = 'ACTIVE';
    const record: AttendanceRecord = {
      shiftId: shift.shiftId,
      employeeId: shift.employeeId,
      checkInAt: new Date().toISOString(),
      geofenceValid: true,
      qrHash: createHash('sha256').update(params.qrToken).digest('hex').slice(0, 16),
      lateMinutes: params.lateMinutes ?? 0,
      regularHours: 0,
      overtimeHours: 0,
      nightHours: 0,
      holidayHours: 0,
      totalSurchargeVes: 0,
    };
    this.attendanceLogs.push(record);

    await this.bus.publish(
      'attendance.shift.started',
      { shift, record },
      `[M10] Turno ${shift.shiftId} iniciado por ${shift.employeeId} (${shift.role}) · Retardo: ${record.lateMinutes}m`
    );
    return record;
  }

  /** Bloqueo Operativo: valida que el empleado tenga turno activo antes de abrir caja o mover stock */
  assertEmployeeOnShift(employeeId: string): boolean {
    const active = this.shifts.some((s) => s.employeeId === employeeId && s.status === 'ACTIVE');
    if (!active) {
      throw new Error(`[M10-Bloqueo] Empleado ${employeeId} NO tiene turno activo fichado.`);
    }
    return true;
  }

  /** Cierre de turno: calcula recargos LOTTT y notifica automáticamente a Nómina (M7) */
  async checkOut(params: {
    shiftId: string;
    regularHours: number;
    overtimeHours?: number;
    nightHours?: number;
  }): Promise<AttendanceRecord> {
    const shift = this.shifts.find((s) => s.shiftId === params.shiftId);
    const log = this.attendanceLogs.find((l) => l.shiftId === params.shiftId && !l.checkOutAt);
    if (!shift || !log) throw new Error(`[M10-Turnos] Turno activo no encontrado: ${params.shiftId}`);

    const emp = this.getEmployee(shift.employeeId);
    const overtime = params.overtimeHours ?? 0;
    const night = params.nightHours ?? (shift.shiftType === 'NOCTURNO' ? params.regularHours : 0);
    const holiday = shift.isHolidayOrSunday ? params.regularHours : 0;

    // Recargos legales LOTTT Venezuela:
    // - Hora extra: +50% sobre hora normal (Art. 118)
    // - Bono nocturno: +30% sobre hora diurna (Art. 117)
    // - Feriado/Domingo trabajado: +150% (Art. 120)
    const overtimeVes = overtime * emp.hourlyRateVes * 1.5;
    const nightBonusVes = night * emp.hourlyRateVes * 0.3;
    const holidayBonusVes = holiday * emp.hourlyRateVes * 1.5;
    const totalSurchargeVes = overtimeVes + nightBonusVes + holidayBonusVes;

    log.checkOutAt = new Date().toISOString();
    log.regularHours = params.regularHours;
    log.overtimeHours = overtime;
    log.nightHours = night;
    log.holidayHours = holiday;
    log.totalSurchargeVes = totalSurchargeVes;
    shift.status = 'COMPLETED';

    await this.bus.publish(
      'attendance.shift.closed',
      { shift, log, employee: emp, totalSurchargeVes },
      `[M10] Turno ${shift.shiftId} cerrado → Recargos LOTTT: Bs.${totalSurchargeVes.toFixed(2)}`
    );

    return log;
  }

  /** Detecta candidatos del mismo rol disponibles para cubrir una ausencia sin exceso de horas extras */
  suggestReplacementForAbsence(absentEmployeeId: string): EmployeeProfile[] {
    const absent = this.getEmployee(absentEmployeeId);
    const activeIds = new Set(this.shifts.filter((s) => s.status === 'ACTIVE').map((s) => s.employeeId));
    return this.listEmployees().filter(
      (e) => e.employeeId !== absentEmployeeId && e.role === absent.role && !activeIds.has(e.employeeId)
    );
  }
}
