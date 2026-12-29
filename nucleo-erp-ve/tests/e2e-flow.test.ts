import assert from 'node:assert/strict';
import { NucleoErpKernel } from '../src/index.ts';
import { buildOrderFromIndustry } from '../src/capa0-workflows/workflow-adapter.ts';
import { createFiscalAdapter } from '../src/m3-fiscal-seniat/adapters/fiscal-adapters.ts';

async function runE2ETest() {
  const erp = new NucleoErpKernel({
    tenantId: 'tenant-demo-001',
    rif: 'J-50012345-9',
    legalName: 'Mi Empresa Modular, C.A.',
    fiscalAddress: 'Caracas, Venezuela',
    isSpecialTaxpayer: true,
    fiscalProvider: 'CG_IMPRENTA',
    bcvRate: 52.4,
  });

  // 1. Cargar Maestro de Inventario (incluyendo Receta BOM para Restaurante)
  erp.inventory.registerProduct({
    sku: 'INS-CARNE',
    name: 'Carne Molida Premium (150g)',
    type: 'GOOD',
    taxRate: 0,
    avgCostUsd: 1.5,
    salePriceUsd: 0,
    minStock: 10,
    stock: 20,
  });
  erp.inventory.registerProduct({
    sku: 'INS-PAN',
    name: 'Pan Brioche Unidad',
    type: 'GOOD',
    taxRate: 0,
    avgCostUsd: 0.5,
    salePriceUsd: 0,
    minStock: 10,
    stock: 20,
  });
  erp.inventory.registerProduct({
    sku: 'RES-BURGER',
    name: 'Hamburguesa Doble (BOM)',
    type: 'RECIPE_BOM',
    taxRate: 16,
    avgCostUsd: 0,
    salePriceUsd: 10.0,
    minStock: 0,
    stock: 0,
    bom: [
      { componentSku: 'INS-CARNE', quantity: 2 },
      { componentSku: 'INS-PAN', quantity: 1 },
    ],
  });
  erp.inventory.registerProduct({
    sku: 'RET-TECLADO',
    name: 'Teclado Mecánico RGB',
    type: 'GOOD',
    taxRate: 16,
    avgCostUsd: 25,
    salePriceUsd: 50,
    minStock: 5,
    stock: 6,
  });

  // 2. Venta Mixta (Restaurante BOM) -> Pago en Bs + USD (calcula IGTF 3% solo sobre USD)
  const order1 = buildOrderFromIndustry({
    industry: 'restaurant',
    customer: { rifOrId: 'V-19876543', name: 'Carlos Pérez' },
    lines: [{ sku: 'RES-BURGER', quantity: 2 }], // $20 + 16% IVA = $23.20
    payments: { bankVes: 13.2 * 52.4, cashUsd: 10.0, creditUsd: 0 }, // IGTF 3% s/ $10 = $0.30
    bcvRate: 52.4,
  });
  const inv1 = await erp.sales.processConfirmedOrder(order1);
  assert.equal(inv1.stamp.controlNumber, '00-00001001');
  assert.equal(erp.inventory.getProduct('INS-CARNE').stock, 16, 'BOM debe descontar 4 porciones de carne');
  assert.equal(erp.inventory.getProduct('INS-PAN').stock, 18, 'BOM debe descontar 2 panes');

  // 3. Cambio de Adaptador Fiscal en caliente a The Factory HKA + Venta a Crédito (CxC)
  erp.fiscal.setAdapter(createFiscalAdapter('THE_FACTORY_HKA'));
  const order2 = buildOrderFromIndustry({
    industry: 'retail',
    customer: { rifOrId: 'J-40111222-3', name: 'Tech Solutions, C.A.' },
    lines: [{ sku: 'RET-TECLADO', quantity: 2 }], // $100 + 16% IVA = $116
    payments: { bankVes: 0, cashUsd: 0, creditUsd: 116 },
    bcvRate: 52.4,
  });
  const inv2 = await erp.sales.processConfirmedOrder(order2);
  assert.equal(inv2.stamp.providerName, 'THE_FACTORY_HKA');
  assert.equal(erp.inventory.getProduct('RET-TECLADO').stock, 4, 'Stock bajo mínimo debe disparar alerta');

  // 4. Cobro de CxC días después con Tasa BCV más alta (55.00) -> Diferencial Cambiario automático
  const fxResult = await erp.treasury.collectReceivable(inv2.payload.sequenceNumber, 55.0);
  assert.ok(fxResult.fxDifferentialVes > 0, 'Debe calcular ganancia por diferencial cambiario');

  // 5. Compra a Proveedor + Retención IVA 75% con numeración de 14 dígitos (Art. 18 PA 00093)
  const ret = await erp.purchases.registerPurchase({
    supplierRif: 'J-30998877-2',
    supplierName: 'Importadora Zulia, C.A.',
    supplierInvoiceNo: '0004512',
    sku: 'RET-TECLADO',
    quantity: 10,
    unitCostUsd: 26,
    bcvRate: 55.0,
  });
  assert.ok(ret && ret.voucherNumber.length === 14, 'Comprobante de retención debe tener 14 dígitos');

  // 6. Nómina LOTTT (M7)
  const nomina = await erp.payroll.runMonthlyPayroll({
    period: '2026-12',
    baseSalariesVes: 10000,
    cestaticketVes: 4000,
  });
  assert.equal(nomina.ssoEmployeeVes, 400);

  // 7. Auditoría MCP (M8) y Cuadre Contable VEN-NIF (M6)
  const audit = erp.mcp.callTool('auditar_cumplimiento_seniat');
  const trial = erp.accounting.getTrialBalanceTotals();
  assert.equal(trial.isBalanced, true, 'La contabilidad VEN-NIF debe cuadrar al centavo');

  console.log('✅ PRUEBA E2E COMPLETADA CON ÉXITO');
  console.log('📊 Resumen Auditoría MCP:', audit);
  console.log('⚖️  Cuadre VEN-NIF:', {
    asientos: erp.accounting.journal.length,
    totalDebeVes: trial.totalDebitVes.toFixed(2),
    totalHaberVes: trial.totalCreditVes.toFixed(2),
    cuadrado: trial.isBalanced,
  });
  console.log('⚡ Total eventos sincronizados en Event Bus:', erp.bus.log.length);
}

runE2ETest().catch((err) => {
  console.error('❌ Error en prueba E2E:', err);
  process.exit(1);
});
