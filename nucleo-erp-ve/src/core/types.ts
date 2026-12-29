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
}

export interface OrderLineInput {
  sku: string;
  quantity: number;
}

export interface PaymentSplit {
  bankVes: number;      // Pago Móvil / Transferencia / Punto Bs
  cashUsd: number;      // Efectivo USD / Zelle (sujeto a IGTF 3% si es SPE)
  creditUsd: number;    // Crédito / Cashea / CxC
}

/** Evento estandarizado que emite la Capa 0 (cualquier rubro) hacia el Núcleo */
export interface CommercialOrderConfirmedEvent {
  eventId: string;
  industry: 'retail' | 'restaurant' | 'services' | 'b2b';
  customer: { rifOrId: string; name: string };
  lines: OrderLineInput[];
  payments: PaymentSplit;
  isFiscalInvoice: boolean; // false = Nota de Entrega (sin validez fiscal)
  bcvRate: number;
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
