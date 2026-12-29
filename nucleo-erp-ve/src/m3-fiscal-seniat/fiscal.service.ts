import { ErpEventBus } from '../core/event-bus.ts';
import type {
  FiscalDocumentPayload,
  FiscalProviderInterface,
  FiscalStampResult,
} from '../core/types.ts';

export interface StoredFiscalDocument {
  payload: FiscalDocumentPayload;
  stamp: FiscalStampResult;
  status: 'ISSUED' | 'CREDITED';
  costVes: number;
}

export function formatDDMMAAAA(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}${pad(date.getMonth() + 1)}${date.getFullYear()}`;
}

export function formatHHMMSS(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const h = date.getHours();
  const h12 = h % 12 || 12;
  return `${pad(h12)}.${pad(date.getMinutes())}.${pad(date.getSeconds())} ${h >= 12 ? 'p.m.' : 'a.m.'}`;
}

export class FiscalSeniatModule {
  private seqDoc = 1;
  public readonly vault: StoredFiscalDocument[] = [];

  constructor(
    private adapter: FiscalProviderInterface,
    private readonly bus: ErpEventBus
  ) {}

  setAdapter(newAdapter: FiscalProviderInterface): void {
    this.adapter = newAdapter;
  }

  getActiveProviderName(): string {
    return this.adapter.providerName;
  }

  nextSequence(prefix: 'FAC' | 'NC' | 'ND' | 'NDE'): string {
    return `${prefix}-${String(this.seqDoc++).padStart(6, '0')}`;
  }

  async stampDocument(payload: FiscalDocumentPayload, costVes: number): Promise<StoredFiscalDocument> {
    const stamp = await this.adapter.emitDocument(payload);
    const stored: StoredFiscalDocument = { payload, stamp, status: 'ISSUED', costVes };
    this.vault.push(stored);

    await this.bus.publish(
      'fiscal.document.stamped',
      stored,
      `[M3] ${payload.type} ${payload.sequenceNumber} timbrada con N° Control ${stamp.controlNumber} [${stamp.providerName}]`
    );
    return stored;
  }

  /** Anulación fiscal correcta (Art. 12 PA 00093): emite Nota de Crédito vinculada, nunca borra */
  async emitCreditNoteFor(invoiceNumber: string): Promise<StoredFiscalDocument> {
    const orig = this.vault.find(
      (d) => d.payload.sequenceNumber === invoiceNumber && d.payload.type === 'INVOICE'
    );
    if (!orig) throw new Error(`[M3-Fiscal] Factura no encontrada: ${invoiceNumber}`);
    if (orig.status === 'CREDITED') throw new Error(`[M3-Fiscal] Factura ${invoiceNumber} ya fue anulada`);

    orig.status = 'CREDITED';
    const ncPayload: FiscalDocumentPayload = {
      ...orig.payload,
      type: 'CREDIT_NOTE',
      sequenceNumber: this.nextSequence('NC'),
      issueDateDDMMAAAA: formatDDMMAAAA(),
      issueTimeHHMMSS: formatHHMMSS(),
      referenceInvoice: {
        number: orig.payload.sequenceNumber,
        controlNumber: orig.stamp.controlNumber,
        date: orig.payload.issueDateDDMMAAAA,
        amountVes: orig.payload.totalVes,
      },
    };
    return this.stampDocument(ncPayload, orig.costVes);
  }
}
