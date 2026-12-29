import { ErpEventBus } from './event-bus.ts';

export interface BcvRateSnapshot {
  usdVes: number;
  eurVes: number;
  effectiveDate: string; // YYYY-MM-DD (Fecha Valor BCV)
  source: 'DOLARAPI_VE' | 'MONTOSVE_WEBHOOK' | 'BCV_FALLBACK' | 'MANUAL';
  fetchedAtIso: string;
}

/**
 * Servicio Inteligente de Tasa Oficial BCV (USD y EUR).
 * - Ventana Cron Inteligente: Lunes a Viernes de 17:40 a 19:00 VET (America/Caracas).
 * - Se apaga automáticamente al detectar la nueva Fecha Valor para evitar consultas 24h.
 * - Empuja el cambio por Event Bus (en producción vía SSE/WebSocket) para que el POS
 *   actualice sin recarga manual.
 */
export class BcvRatesService {
  public current: BcvRateSnapshot;
  public nextBusinessDayRate?: BcvRateSnapshot;
  private syncedDateKey = '';

  constructor(
    private readonly bus: ErpEventBus,
    initialUsd = 950.05,
    initialEur = 1013.56
  ) {
    const today = new Date().toISOString().slice(0, 10);
    this.current = {
      usdVes: initialUsd,
      eurVes: initialEur,
      effectiveDate: today,
      source: 'DOLARAPI_VE',
      fetchedAtIso: new Date().toISOString(),
    };
  }

  /** Verifica si una fecha cae en Lunes–Viernes entre 17:40 y 19:00 hora Venezuela (VET = UTC-4) */
  static isWithinBcvPublishWindow(date = new Date()): boolean {
    const vetMs = date.getTime() - 4 * 60 * 60 * 1000;
    const vet = new Date(vetMs);
    const day = vet.getUTCDay(); // 0=Dom, 1=Lun .. 5=Vie, 6=Sab
    if (day === 0 || day === 6) return false;
    const mins = vet.getUTCHours() * 60 + vet.getUTCMinutes();
    return mins >= 17 * 60 + 40 && mins <= 19 * 60; // 17:40 (1060) a 19:00 (1140) VET
  }

  /**
   * Ejecuta consulta real contra DolarApi Venezuela (endpoints oficiales USD y EUR),
   * con parada temprana si ya se capturó la tasa del día.
   */
  async pollBcvIfNeeded(force = false): Promise<{ updated: boolean; snapshot: BcvRateSnapshot }> {
    const todayKey = new Date().toISOString().slice(0, 10);
    if (!force && (!BcvRatesService.isWithinBcvPublishWindow() || this.syncedDateKey === todayKey)) {
      return { updated: false, snapshot: this.current };
    }

    try {
      const [usdRes, eurRes] = await Promise.all([
        fetch('https://ve.dolarapi.com/v1/dolares/oficial'),
        fetch('https://ve.dolarapi.com/v1/euros/oficial'),
      ]);
      if (!usdRes.ok || !eurRes.ok) throw new Error('DolarApi respondió error HTTP');

      const usdJson = (await usdRes.json()) as { promedio?: number; fechaActualizacion?: string };
      const eurJson = (await eurRes.json()) as { promedio?: number; fechaActualizacion?: string };
      if (!usdJson.promedio || !eurJson.promedio) throw new Error('Respuesta sin promedio');

      const next: BcvRateSnapshot = {
        usdVes: Number(usdJson.promedio),
        eurVes: Number(eurJson.promedio),
        effectiveDate: (usdJson.fechaActualizacion ?? new Date().toISOString()).slice(0, 10),
        source: 'DOLARAPI_VE',
        fetchedAtIso: new Date().toISOString(),
      };
      return this.applyNewRate(next, todayKey);
    } catch {
      return { updated: false, snapshot: this.current };
    }
  }

  /** Permite recibir actualización vía Webhook (ej. MontosVE) o cambio programado sin recarga manual */
  async applyNewRate(next: BcvRateSnapshot, syncKey = next.effectiveDate): Promise<{ updated: boolean; snapshot: BcvRateSnapshot }> {
    const changed = next.usdVes !== this.current.usdVes || next.eurVes !== this.current.eurVes;
    this.current = next;
    this.syncedDateKey = syncKey;
    if (changed) {
      await this.bus.publish(
        'rates.bcv.updated',
        next,
        `[BCV-AUTO] Nueva tasa oficial sincronizada: USD Bs.${next.usdVes.toFixed(2)} | EUR Bs.${next.eurVes.toFixed(2)} (${next.source})`
      );
    }
    return { updated: changed, snapshot: this.current };
  }
}
