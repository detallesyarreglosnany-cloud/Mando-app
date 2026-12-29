import { ErpEventBus } from '../core/event-bus.ts';

export type TaskCategory =
  | 'SHIFT_CHECKLIST'
  | 'PICKING_HANDOFF'
  | 'DELIVERY_HANDOFF'
  | 'CYCLIC_COUNT'
  | 'COLLECTION';

export interface OperationalTask {
  taskId: string;
  category: TaskCategory;
  title: string;
  assignedRole: string;
  assignedEmployeeId?: string;
  costCenter: string;
  sourceRef: string;
  slaMinutes: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'ESCALATED';
  escalatedToRole?: string;
  evidence?: string;
  createdAt: string;
  completedAt?: string;
}

export type ApprovalActionType =
  | 'PURCHASE'
  | 'CREDIT_NOTE'
  | 'POS_DISCOUNT'
  | 'INVENTORY_MERMA'
  | 'SHIFT_SWAP';

export interface ApprovalRequest {
  requestId: string;
  actionType: ApprovalActionType;
  referenceId: string;
  requestedBy: string;
  amountUsd: number;
  requiredApproverRole: 'SUPERVISOR' | 'GERENTE_ADMIN' | 'DIRECTOR';
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  decidedBy?: string;
  reason?: string;
}

/**
 * Módulo 11 (Enterprise): Tareas por Rol/Turno, Flujos Encadenados (Hand-off),
 * Escalado SLA, Conteo Cíclico ABC y Motor de Aprobaciones Jerárquicas.
 */
export class OperationsSlaApprovalsModule {
  private seqTask = 1;
  private seqApproval = 1;
  public readonly tasks: OperationalTask[] = [];
  public readonly approvals: ApprovalRequest[] = [];

  constructor(private readonly bus: ErpEventBus) {}

  async createTask(input: {
    category: TaskCategory;
    title: string;
    assignedRole: string;
    assignedEmployeeId?: string;
    costCenter: string;
    sourceRef: string;
    slaMinutes: number;
  }): Promise<OperationalTask> {
    const task: OperationalTask = {
      taskId: `TSK-${String(this.seqTask++).padStart(4, '0')}`,
      ...input,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    this.tasks.push(task);

    await this.bus.publish(
      'operations.task.created',
      task,
      `[M11] Tarea ${task.taskId} [${task.category}] asignada a ${task.assignedRole} (SLA ${task.slaMinutes}m)`
    );
    return task;
  }

  /** Genera checklists obligatorios automáticamente cuando un empleado ficha su turno */
  async generateShiftChecklist(employeeId: string, role: string, costCenter: string, shiftId: string): Promise<OperationalTask[]> {
    const templates: Record<string, Array<{ title: string; cat: TaskCategory; sla: number }>> = {
      CAJERO: [
        { title: 'Verificar tasa BCV del día y fondo de caja', cat: 'SHIFT_CHECKLIST', sla: 15 },
        { title: 'Ejecutar cierre de caja ciego al finalizar turno', cat: 'SHIFT_CHECKLIST', sla: 480 },
      ],
      ALMACENISTA: [
        { title: 'Conteo cíclico ciego ABC (10 SKUs alta rotación)', cat: 'CYCLIC_COUNT', sla: 45 },
        { title: 'Verificar temperatura y zonas de despacho', cat: 'SHIFT_CHECKLIST', sla: 30 },
      ],
    };
    const list = templates[role.toUpperCase()] ?? [
      { title: `Checklist de apertura de turno (${role})`, cat: 'SHIFT_CHECKLIST', sla: 20 },
    ];
    const created: OperationalTask[] = [];
    for (const tpl of list) {
      created.push(
        await this.createTask({
          category: tpl.cat,
          title: tpl.title,
          assignedRole: role,
          assignedEmployeeId: employeeId,
          costCenter,
          sourceRef: shiftId,
          slaMinutes: tpl.sla,
        })
      );
    }
    return created;
  }

  /** Cierra tarea exigiendo evidencia y dispara el siguiente hand-off si aplica */
  async completeTask(taskId: string, evidence: string): Promise<OperationalTask> {
    const task = this.tasks.find((t) => t.taskId === taskId);
    if (!task) throw new Error(`[M11-Tareas] Tarea no encontrada: ${taskId}`);
    if (!evidence.trim()) throw new Error('[M11-Tareas] Se requiere evidencia (foto/firma/código) para cerrar.');

    task.status = 'COMPLETED';
    task.evidence = evidence;
    task.completedAt = new Date().toISOString();

    await this.bus.publish(
      'operations.task.completed',
      task,
      `[M11] Tarea ${task.taskId} completada con evidencia (${evidence})`
    );

    // Hand-off automático: Al terminar Picking en Almacén → crear tarea de Delivery
    if (task.category === 'PICKING_HANDOFF') {
      await this.createTask({
        category: 'DELIVERY_HANDOFF',
        title: `Despacho y entrega cliente para ${task.sourceRef}`,
        assignedRole: 'LOGISTICA',
        costCenter: task.costCenter,
        sourceRef: task.sourceRef,
        slaMinutes: 60,
      });
    }

    return task;
  }

  /** Escala automáticamente una tarea cuando vence su SLA */
  async escalateOverdueTask(taskId: string, supervisorRole = 'SUPERVISOR'): Promise<OperationalTask> {
    const task = this.tasks.find((t) => t.taskId === taskId);
    if (!task) throw new Error(`[M11-Tareas] Tarea no encontrada: ${taskId}`);
    task.status = 'ESCALATED';
    task.escalatedToRole = supervisorRole;

    await this.bus.publish(
      'operations.task.escalated',
      task,
      `[M11] ALERTA SLA: Tarea ${task.taskId} escalada a ${supervisorRole}`
    );
    return task;
  }

  /** Motor de Aprobaciones Jerárquicas por monto y tipo de acción */
  async requestApproval(input: {
    actionType: ApprovalActionType;
    referenceId: string;
    requestedBy: string;
    amountUsd: number;
    reason: string;
  }): Promise<ApprovalRequest> {
    let requiredApproverRole: ApprovalRequest['requiredApproverRole'] = 'SUPERVISOR';
    if (input.amountUsd > 1000 || input.actionType === 'CREDIT_NOTE') {
      requiredApproverRole = 'DIRECTOR';
    } else if (input.amountUsd >= 200) {
      requiredApproverRole = 'GERENTE_ADMIN';
    }

    const req: ApprovalRequest = {
      requestId: `APR-${String(this.seqApproval++).padStart(4, '0')}`,
      ...input,
      requiredApproverRole,
      status: 'PENDING',
    };
    this.approvals.push(req);

    await this.bus.publish(
      'operations.approval.requested',
      req,
      `[M11] Aprobación ${req.requestId} (${req.actionType} $${req.amountUsd.toFixed(2)}) → Requiere ${requiredApproverRole}`
    );
    return req;
  }

  async decideApproval(requestId: string, decidedBy: string, approve: boolean): Promise<ApprovalRequest> {
    const req = this.approvals.find((a) => a.requestId === requestId);
    if (!req) throw new Error(`[M11-Aprobaciones] Solicitud no encontrada: ${requestId}`);
    req.status = approve ? 'APPROVED' : 'REJECTED';
    req.decidedBy = decidedBy;

    await this.bus.publish(
      'operations.approval.decided',
      req,
      `[M11] Aprobación ${req.requestId} ${req.status} por ${decidedBy}`
    );
    return req;
  }
}
