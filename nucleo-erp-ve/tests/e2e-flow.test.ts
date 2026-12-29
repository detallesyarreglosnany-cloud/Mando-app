import assert from 'node:assert/strict';
import { NucleoErpKernel } from '../src/index.ts';
import { buildOrderFromIndustry } from '../src/capa0-workflows/workflow-adapter.ts';
import { createFiscalAdapter } from '../src/m3-fiscal-seniat/adapters/fiscal-adapters.ts';

async function runE2ETest() {
  const erp = new NucleoErpKernel({
    tenantId: 'tenant-enterprise-001',
    rif: 'J-50012345-9',
    legalName: 'Corporación Modular 20+, C.A.',
    fiscalAddress: 'Caracas, Venezuela',
    isSpecialTaxpayer: true,
    fiscalProvider: 'CG_IMPRENTA',
    bcvRate: 52.4,
  });

  // 1. Registrar empleados y turnos (M10 Enterprise)
  erp.attendance.registerEmployee({
    employeeId: 'EMP-01',
    fullName: 'Luis Rodríguez',
    role: 'CAJERO',
    costCenter: 'SUC-CCS-01',
    hourlyRateVes: 40,
    monthlyBaseVes: 4500,
    monthlyCestaticketVes: 2100,
    commissionRatePct: 2,
  });
  erp.attendance.registerEmployee({
    employeeId: 'EMP-02',
    fullName: 'Ana Martínez',
    role: 'ALMACENISTA',
    costCenter: 'DEP-ALM',
    hourlyRateVes: 38,
    monthlyBaseVes: 4200,
    monthlyCestaticketVes: 2100,
    commissionRatePct: 0,
  });
  erp.attendance.registerEmployee({
    employeeId: 'EMP-03',
    fullName: 'Pedro Suárez (Suplente)',
    role: 'CAJERO',
    costCenter: 'SUC-CCS-01',
    hourlyRateVes: 40,
    monthlyBaseVes: 4500,
    monthlyCestaticketVes: 2100,
    commissionRatePct: 2,
  });

  // Verificar Bloqueo Operativo: sin turno fichado debe rechazar
  assert.throws(() => erp.attendance.assertEmployeeOnShift('EMP-01'), /NO tiene turno activo/);

  erp.attendance.scheduleShift({
    shiftId: 'SHF-001',
    employeeId: 'EMP-01',
    role: 'CAJERO',
    costCenter: 'SUC-CCS-01',
    shiftType: 'NOCTURNO',
    isHolidayOrSunday: false,
  });
  erp.attendance.scheduleShift({
    shiftId: 'SHF-002',
    employeeId: 'EMP-02',
    role: 'ALMACENISTA',
    costCenter: 'DEP-ALM',
    shiftType: 'DIURNO',
    isHolidayOrSunday: false,
  });

  // Fichaje QR + GPS → debe generar Checklists + Conteo Cíclico ABC automáticamente (M10 → M11)
  await erp.attendance.checkIn({ shiftId: 'SHF-001', qrToken: 'QR-CCS-991', geofenceValid: true, lateMinutes: 5 });
  await erp.attendance.checkIn({ shiftId: 'SHF-002', qrToken: 'QR-ALM-202', geofenceValid: true, lateMinutes: 0 });
  assert.equal(erp.attendance.assertEmployeeOnShift('EMP-01'), true);
  assert.ok(erp.operations.tasks.some((t) => t.category === 'CYCLIC_COUNT'), 'Almacenista debe recibir conteo cíclico ABC');

  // 2. Cargar Maestro de Inventario (incluyendo Receta BOM)
  erp.inventory.registerProduct({ sku: 'INS-CARNE', name: 'Carne Molida (150g)', type: 'GOOD', taxRate: 0, avgCostUsd: 1.5, salePriceUsd: 0, minStock: 10, stock: 20 });
  erp.inventory.registerProduct({ sku: 'INS-PAN', name: 'Pan Brioche', type: 'GOOD', taxRate: 0, avgCostUsd: 0.5, salePriceUsd: 0, minStock: 10, stock: 20 });
  erp.inventory.registerProduct({
    sku: 'RES-BURGER', name: 'Hamburguesa Doble (BOM)', type: 'RECIPE_BOM', taxRate: 16, avgCostUsd: 0, salePriceUsd: 10.0, minStock: 0, stock: 0,
    bom: [{ componentSku: 'INS-CARNE', quantity: 2 }, { componentSku: 'INS-PAN', quantity: 1 }],
  });
  erp.inventory.registerProduct({ sku: 'RET-TECLADO', name: 'Teclado Mecánico RGB', type: 'GOOD', taxRate: 16, avgCostUsd: 25, salePriceUsd: 50, minStock: 5, stock: 6 });

  // 3. Venta Mixta + Hand-off automático a Almacén (Picking → Delivery en M11)
  const order1 = buildOrderFromIndustry({
    industry: 'restaurant',
    customer: { rifOrId: 'V-19876543', name: 'Carlos Pérez' },
    lines: [{ sku: 'RES-BURGER', quantity: 2 }],
    payments: { bankVes: 13.2 * 52.4, cashUsd: 10.0, creditUsd: 0 },
    bcvRate: 52.4,
  });
  const inv1 = await erp.sales.processConfirmedOrder(order1);
  assert.equal(inv1.stamp.controlNumber, '00-00001001');
  const pickingTask = erp.operations.tasks.find((t) => t.category === 'PICKING_HANDOFF' && t.sourceRef === inv1.payload.sequenceNumber);
  assert.ok(pickingTask, 'Venta confirmada debe crear tarea de Picking en Almacén');

  // Completar Picking con evidencia → debe encadenar automáticamente tarea de Delivery
  await erp.operations.completeTask(pickingTask.taskId, 'foto_despacho_001.jpg');
  assert.ok(erp.operations.tasks.some((t) => t.category === 'DELIVERY_HANDOFF' && t.sourceRef === inv1.payload.sequenceNumber));

  // 4. Cambio de Adaptador Fiscal en caliente a HKA + Venta a Crédito (CxC) + Cobro con Diferencial Cambiario + Comisión
  erp.fiscal.setAdapter(createFiscalAdapter('THE_FACTORY_HKA'));
  const order2 = buildOrderFromIndustry({
    industry: 'retail',
    customer: { rifOrId: 'J-40111222-3', name: 'Tech Solutions, C.A.' },
    lines: [{ sku: 'RET-TECLADO', quantity: 2 }],
    payments: { bankVes: 0, cashUsd: 0, creditUsd: 116 },
    bcvRate: 52.4,
  });
  const inv2 = await erp.sales.processConfirmedOrder(order2);
  const fxResult = await erp.treasury.collectReceivable(inv2.payload.sequenceNumber, 55.0);
  assert.ok(fxResult.fxDifferentialVes > 0);
  assert.ok(erp.payroll.accruedCommissionsVes > 0, 'Cobro real de CxC debe generar comisión en M7 Nómina');

  // 5. Motor de Aprobaciones Jerárquicas (Compra > $1.000 requiere DIRECTOR) + Escalado SLA
  const apr = await erp.operations.requestApproval({
    actionType: 'PURCHASE',
    referenceId: 'OC-9001',
    requestedBy: 'EMP-02',
    amountUsd: 1250,
    reason: 'Reposición trimestral teclados',
  });
  assert.equal(apr.requiredApproverRole, 'DIRECTOR');
  await erp.operations.decideApproval(apr.requestId, 'DIR-01', true);

  // 6. Compra + Retención IVA 14 dígitos (M4)
  const ret = await erp.purchases.registerPurchase({
    supplierRif: 'J-30998877-2',
    supplierName: 'Importadora Zulia, C.A.',
    supplierInvoiceNo: '0004512',
    sku: 'RET-TECLADO',
    quantity: 10,
    unitCostUsd: 26,
    bcvRate: 55.0,
  });
  assert.ok(ret && ret.voucherNumber.length === 14);

  // 7. Cierre de turno nocturno con 2 horas extras → acumula recargos LOTTT directo a M7 Nómina
  const closedShift = await erp.attendance.checkOut({ shiftId: 'SHF-001', regularHours: 7, overtimeHours: 2 });
  assert.ok(closedShift.totalSurchargeVes > 0, 'Debe calcular bono nocturno +30% y horas extras +50%');

  const nomina = await erp.payroll.runMonthlyPayroll({
    period: '2026-12',
    baseSalariesVes: 10000,
    cestaticketVes: 4000,
  });
  assert.ok(nomina.lotttSurchargesVes > 0 && nomina.commissionsVes > 0, 'Nómina debe absorber recargos LOTTT y comisiones cobradas');

  // 8. MCP Enterprise: Parte Diario + Reasignación Inteligente + Cuadre VEN-NIF
  const dailyBrief = erp.mcp.callTool('parte_diario_gerencia');
  const replacement = erp.mcp.callTool('reasignar_turno_ausente', { absentEmployeeId: 'EMP-01' });
  const trial = erp.accounting.getTrialBalanceTotals();
  assert.equal(trial.isBalanced, true, 'La contabilidad VEN-NIF debe cuadrar al centavo');
  assert.ok((replacement as any).availableCandidates.some((c: any) => c.employeeId === 'EMP-03'));

  console.log('✅ PRUEBA E2E ENTERPRISE COMPLETADA CON ÉXITO');
  console.log('📋 Parte Diario MCP Gerencia:', dailyBrief);
  console.log('🔄 Sugerencia Reemplazo MCP:', replacement);
  console.log('⚖️  Cuadre VEN-NIF:', {
    asientos: erp.accounting.journal.length,
    totalDebeVes: trial.totalDebitVes.toFixed(2),
    totalHaberVes: trial.totalCreditVes.toFixed(2),
    cuadrado: trial.isBalanced,
  });
  console.log('⚡ Total eventos sincronizados:', erp.bus.log.length);
}

runE2ETest().catch((err) => {
  console.error('❌ Error en prueba E2E:', err);
  process.exit(1);
});
