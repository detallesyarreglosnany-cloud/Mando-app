import { ErpEventBus } from '../core/event-bus.ts';
import { InventoryModule } from '../m1-inventario/inventory.service.ts';
import { AccountingVenNifModule } from '../m6-contabilidad-vennif/accounting.service.ts';

export type MarketingChannel = 'META_ADS' | 'TIKTOK_ADS' | 'GOOGLE_ADS' | 'INFLUENCER' | 'POP';

export interface MarketingCampaign {
  code: string;
  name: string;
  channel: MarketingChannel;
  budgetUsd: number;
  spentUsd: number;
  attributedOrders: number;
  attributedRevenueUsd: number;
  attributedCogsUsd: number;
  influencerPayoutsUsd: number;
}

export interface PromoterInfluencer {
  fullName: string;
  referralCode: string;
  compensationType: 'FIXED_FEE' | 'BARTER_CANJE' | 'COMMISSION';
  commissionPct: number;
  accruedPayoutUsd: number;
  barterCostUsd: number;
}

/**
 * Módulo 12: Marketing, Campañas Publicitarias, Promotores/Influencers y ROI Real.
 * - Registra gastos de pauta en redes y contabiliza directo en VEN-NIF (M6).
 * - Maneja canjes de mercancía descontando Inventario (M1) al costo Kardex sin inflar ventas.
 * - Calcula ROAS, CAC y Utilidad Neta Real de cada campaña.
 */
export class MarketingRoiModule {
  private campaigns = new Map<string, MarketingCampaign>();
  private promoters = new Map<string, PromoterInfluencer>();

  constructor(
    private readonly bus: ErpEventBus,
    private readonly inventory: InventoryModule,
    private readonly accounting: AccountingVenNifModule
  ) {}

  async createCampaign(input: {
    code: string;
    name: string;
    channel: MarketingChannel;
    budgetUsd: number;
    initialSpendUsd: number;
    bcvRate: number;
  }): Promise<MarketingCampaign> {
    const camp: MarketingCampaign = {
      code: input.code.toUpperCase(),
      name: input.name,
      channel: input.channel,
      budgetUsd: input.budgetUsd,
      spentUsd: input.initialSpendUsd,
      attributedOrders: 0,
      attributedRevenueUsd: 0,
      attributedCogsUsd: 0,
      influencerPayoutsUsd: 0,
    };
    this.campaigns.set(camp.code, camp);

    if (input.initialSpendUsd > 0) {
      const spendVes = input.initialSpendUsd * input.bcvRate;
      await this.accounting.postEntry(`Pauta Publicitaria ${camp.code} (${camp.channel})`, camp.code, [
        { accountCode: '6.3.01', accountName: 'Gasto Publicidad y Campañas', debitVes: spendVes, creditVes: 0 },
        { accountCode: '1.1.02', accountName: 'Caja/Banco Divisas USD', debitVes: 0, creditVes: spendVes },
      ]);
    }

    await this.bus.publish(
      'marketing.campaign.created',
      camp,
      `[M12] Campaña ${camp.code} (${camp.channel}) creada con inversión $${camp.spentUsd.toFixed(2)}`
    );
    return camp;
  }

  registerPromoter(promoter: Omit<PromoterInfluencer, 'accruedPayoutUsd' | 'barterCostUsd'>): PromoterInfluencer {
    const p: PromoterInfluencer = {
      ...promoter,
      referralCode: promoter.referralCode.toUpperCase(),
      accruedPayoutUsd: 0,
      barterCostUsd: 0,
    };
    this.promoters.set(p.referralCode, p);
    return p;
  }

  /**
   * Canje con Influencer (Barter): descuenta mercancía del Inventario (M1) al costo Kardex
   * y contabiliza como Gasto de Publicidad (Canje) en VEN-NIF (M6), sin inflar ventas falsas.
   */
  async recordInfluencerBarter(params: {
    referralCode: string;
    campaignCode?: string;
    sku: string;
    quantity: number;
    bcvRate: number;
  }): Promise<number> {
    const code = params.referralCode.toUpperCase();
    const prom = this.promoters.get(code);
    if (!prom) throw new Error(`[M12-Marketing] Promotor/Influencer no encontrado: ${code}`);

    const costUsd = await this.inventory.deductForSale(
      [{ sku: params.sku, quantity: params.quantity }],
      `CANJE-${code}`,
      false
    );
    const costVes = costUsd * params.bcvRate;
    prom.barterCostUsd += costUsd;

    if (params.campaignCode) {
      const c = this.campaigns.get(params.campaignCode.toUpperCase());
      if (c) c.influencerPayoutsUsd += costUsd;
    }

    await this.accounting.postEntry(`Canje Influencer ${prom.fullName} (${params.sku})`, `CANJE-${code}`, [
      { accountCode: '6.3.02', accountName: 'Gasto Promotores / Canjes Influencer', debitVes: costVes, creditVes: 0 },
      { accountCode: '1.1.04', accountName: 'Inventario de Mercancías', debitVes: 0, creditVes: costVes },
    ]);

    await this.bus.publish(
      'marketing.barter.recorded',
      { referralCode: code, sku: params.sku, costUsd },
      `[M12] Canje influencer ${prom.fullName}: ${params.quantity}x ${params.sku} (Costo $${costUsd.toFixed(2)})`
    );
    return costUsd;
  }

  /** Atribuye una venta a una campaña y/o código de promotor para calcular ROAS, CAC y comisión */
  async attributeSale(params: {
    campaignCode?: string;
    referralCode?: string;
    revenueUsd: number;
    cogsUsd: number;
  }): Promise<{ promoterCommissionUsd: number }> {
    let promoterCommissionUsd = 0;

    if (params.referralCode) {
      const prom = this.promoters.get(params.referralCode.toUpperCase());
      if (prom && prom.commissionPct > 0) {
        promoterCommissionUsd = params.revenueUsd * (prom.commissionPct / 100);
        prom.accruedPayoutUsd += promoterCommissionUsd;
      }
    }

    if (params.campaignCode) {
      const camp = this.campaigns.get(params.campaignCode.toUpperCase());
      if (camp) {
        camp.attributedOrders += 1;
        camp.attributedRevenueUsd += params.revenueUsd;
        camp.attributedCogsUsd += params.cogsUsd;
        camp.influencerPayoutsUsd += promoterCommissionUsd;
      }
    }

    return { promoterCommissionUsd };
  }

  getCampaignMetrics(code: string) {
    const c = this.campaigns.get(code.toUpperCase());
    if (!c) throw new Error(`[M12-Marketing] Campaña no encontrada: ${code}`);
    const totalMarketingCostUsd = c.spentUsd + c.influencerPayoutsUsd;
    const roas = totalMarketingCostUsd > 0 ? c.attributedRevenueUsd / totalMarketingCostUsd : 0;
    const cacUsd = c.attributedOrders > 0 ? totalMarketingCostUsd / c.attributedOrders : 0;
    const netProfitUsd = c.attributedRevenueUsd - c.attributedCogsUsd - totalMarketingCostUsd;
    return {
      ...c,
      totalMarketingCostUsd,
      roas: Number(roas.toFixed(2)),
      cacUsd: Number(cacUsd.toFixed(2)),
      netProfitUsd: Number(netProfitUsd.toFixed(2)),
    };
  }

  listCampaigns(): MarketingCampaign[] {
    return Array.from(this.campaigns.values());
  }

  listPromoters(): PromoterInfluencer[] {
    return Array.from(this.promoters.values());
  }
}
