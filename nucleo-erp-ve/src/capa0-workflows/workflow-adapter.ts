import { randomUUID } from 'node:crypto';
import type { CommercialOrderConfirmedEvent, OrderLineInput, PaymentSplit } from '../core/types.ts';

/**
 * CAPA 0: Adaptadores de Flujo Operativo por Rubro.
 * Lo único que personalizas para cada cliente/empresa: traduce su operación diaria
 * (mesa de restaurante, orden de taller, carrito retail) al evento estándar del Núcleo.
 */
export function buildOrderFromIndustry(params: {
  industry: 'retail' | 'restaurant' | 'services' | 'b2b';
  customer: { rifOrId: string; name: string };
  lines: OrderLineInput[];
  payments: PaymentSplit;
  bcvRate: number;
  isFiscalInvoice?: boolean;
}): CommercialOrderConfirmedEvent {
  return {
    eventId: randomUUID(),
    industry: params.industry,
    customer: params.customer,
    lines: params.lines,
    payments: params.payments,
    bcvRate: params.bcvRate,
    isFiscalInvoice: params.isFiscalInvoice ?? true,
  };
}
