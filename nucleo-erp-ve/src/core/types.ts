/**
 * Contratos de dominio compartidos del Núcleo Inmutable (NúcleoERP VE).
 * Cumple con Providencia Administrativa SENIAT SNAT/2026/00093 y VEN-NIF.
 */

export type FiscalProviderName =
  | 'CG_IMPRENTA'
  | 'THE_FACTORY_HKA'
  | 'UNIDIGITAL'
  | 'SENIAT_DIRECT_API'
  | 'CONTINGENCY_OFFLINE';

export interface TenantConfig {
  tenantId: string;
  rif: string;
  legalName: string;
  fiscalAddress: string;
  isSpecialTaxpayer: boolean; // SPE: percibe IGTF 3% y retiene IVA 75%/100%
  fiscalProvider: FiscalProviderName;
  bcvRate: number;
  eurBcvRate?: number;
}

export interface OrderLineInput {
  sku: string;
  quantity: number;
}

/**
 * Medios de pago venezolanos completos (Bs, USD, EUR, Crédito/Cashea).
 * IGTF 3% aplica sobre pagos en divisas (efectivoUsd, zelleUsd, binanceUsdt, efectivoEur) si es SPE.
 */
export interface PaymentSplit {
  // Bolívares (VES) — Sin IGTF
  efectivoBs?: number;
  puntoVentaBs?: number;
  pagoMovilBs?: number;
  transferenciaBs?: number;
  biopagoBs?: number;
  bankVes?: number; // Alias compatible para Pago Móvil / Banco Bs

  // Divisas USD ($) — Sujetas a IGTF 3% si SPE
  efectivoUsd?: number;
  zelleUsd?: number;
  binanceUsdt?: number;
  cashUsd?: number; // Alias compatible para Divisas USD

  // Otra moneda (EUR €) — Tasa Oficial EUR BCV + IGTF 3% si SPE
  efectivoEur?: number;

  // Crédito / Financiamiento
  casheaUsd?: number;
  creditUsd?: number;
}

/** Evento estandarizado que emite la Capa 0 (cualquier rubro) hacia el Núcleo */
export interface CommercialOrderConfirmedEvent {
  eventId: string;
  industry: 'retail' | 'restaurant' | 'services' | 'b2b';
  customer: { rifOrId: string; name: string };
  lines: OrderLineInput[];
  payments: PaymentSplit;
  isFiscalInvoice: boolean; // false = Pedido / Nota de Entrega (sin validez fiscal)
  bcvRate: number;
  eurBcvRate?: number;
}

export interface FiscalDocumentPayload {
  type: 'INVOICE' | 'CREDIT_NOTE' | 'DEBIT_NOTE' | 'DELIVERY_GUIDE';
  series: string;
  sequenceNumber: string;
  issueDateDDMMAAAA: string;
  issueTimeHHMMSS: string;
  exchangeRateBCV: number;
  customer: { rifOrId: string; name: string };
  items: Array<{
    skuCode: string; // Obligatorio Art. 9.2 PA 00093
    description: string;
    quantity: number;
    unitPriceVES: number;
    taxRate: 0 | 8 | 16;
  }>;
  exemptVes: number;
  taxableBaseVes: number;
  ivaVes: number;
  igtfVes: number;
  totalVes: number;
  totalUsd: number;
  referenceInvoice?: { number: string; controlNumber: string; date: string; amountVes: number };
}

export interface FiscalStampResult {
  controlNumber: string; // Formato 00-XXXXXXXX (Art. 9.1)
  controlRange: string;
  assignedDateDDMMAAAA: string;
  providerName: FiscalProviderName;
  pdfSha256: string;
  contingencyPendingUpload?: boolean;
}

export interface FiscalProviderInterface {
  readonly providerName: FiscalProviderName;
  emitDocument(payload: FiscalDocumentPayload): Promise<FiscalStampResult>;
}
