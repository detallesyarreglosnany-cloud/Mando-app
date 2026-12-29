import { ErpEventBus } from './core/event-bus.ts';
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

/**
 * NúcleoERP VE — Contenedor Modular.
 * Instancia y sincroniza los 9 módulos desacoplados para cualquier empresa (Tenant).
 */
export class NucleoErpKernel {
  public readonly bus: ErpEventBus;
  public readonly inventory: InventoryModule;
  public readonly fiscal: FiscalSeniatModule;
  public readonly treasury: TreasuryFxModule;
  public readonly accounting: AccountingVenNifModule;
  public readonly sales: SalesPosModule;
  public readonly purchases: PurchasesRetentionsModule;
  public readonly payroll: PayrollLotttModule;
  public readonly mcp: ErpMcpServer;

  constructor(public readonly tenant: TenantConfig) {
    this.bus = new ErpEventBus();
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
    this.mcp = new ErpMcpServer(
      this.inventory,
      this.fiscal,
      this.purchases,
      this.treasury,
      this.accounting
    );

    // Suscripción automática: cuando se cobra CxC, contabilizar Diferencial Cambiario en M6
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
    });
  }
}
