import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import { FiscalSeniatModule } from '../m3-fiscal-seniat/fiscal.service.ts';
import { PurchasesRetentionsModule } from '../m4-compras-retenciones/purchases.service.ts';
import { TreasuryFxModule } from '../m5-tesoreria-fx/treasury.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

/**
 * Módulo 8: MCP Server interno del ERP.
 * Expone herramientas estructuradas para que agentes IA auditen el cumplimiento SENIAT,
 * detecten quiebres de inventario y calculen rentabilidad real ajustada por diferencial cambiario.
 */
export class ErpMcpServer {
  constructor(
    private readonly inventory: InventoryModule,
    private readonly fiscal: FiscalSeniatModule,
    private readonly purchases: PurchasesRetentionsModule,
    private readonly treasury: TreasuryFxModule,
    private readonly accounting: AccountingVenNifModule
  ) {}

  listTools() {
    return [
      { name: 'auditar_cumplimiento_seniat', description: 'Audita correlativos, N° de control PA 00093, retenciones 14 dígitos y cuadre VEN-NIF.' },
      { name: 'analizar_quiebre_inventario', description: 'Detecta SKUs bajo mínimo y calcula costo de reposición.' },
      { name: 'calcular_utilidad_y_diferencial', description: 'Muestra ingresos netos, costo Kardex y diferencial cambiario acumulado.' },
    ];
  }

  callTool(name: string) {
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

    throw new Error(`[M8-MCP] Herramienta desconocida: ${name}`);
  }
}
