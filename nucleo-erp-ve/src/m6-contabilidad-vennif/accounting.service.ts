import { ErpEventBus } from '../core/event-bus.ts';
import type { StoredFiscalDocument } from '../m3-fiscal-seniat/fiscal.service.ts';

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debitVes: number;
  creditVes: number;
}

export interface JournalEntry {
  entryNumber: string;
  concept: string;
  sourceRef: string;
  lines: JournalLine[];
}

export interface VatSalesBookRow {
  dateDDMMAAAA: string;
  customerRif: string;
  docNumber: string;
  controlNumber: string;
  docType: string;
  exemptVes: number;
  taxableBaseVes: number;
  ivaVes: number;
  igtfVes: number;
}

export class AccountingVenNifModule {
  private seq = 1;
  public readonly journal: JournalEntry[] = [];
  public readonly vatSalesBook: VatSalesBookRow[] = [];

  constructor(private readonly bus: ErpEventBus) {}

  async postEntry(concept: string, sourceRef: string, lines: JournalLine[]): Promise<JournalEntry> {
    const clean = lines.filter((l) => l.debitVes > 0.001 || l.creditVes > 0.001);
    const totalDebit = clean.reduce((s, l) => s + l.debitVes, 0);
    const totalCredit = clean.reduce((s, l) => s + l.creditVes, 0);

    if (Math.abs(totalDebit - totalCredit) > 0.05) {
      throw new Error(
        `[M6-Contabilidad] Asiento descuadrado en ${sourceRef}: Debe=${totalDebit.toFixed(2)} vs Haber=${totalCredit.toFixed(2)}`
      );
    }

    const entry: JournalEntry = {
      entryNumber: `AS-${String(this.seq++).padStart(5, '0')}`,
      concept,
      sourceRef,
      lines: clean,
    };
    this.journal.push(entry);

    await this.bus.publish(
      'accounting.journal.posted',
      entry,
      `[M6] Asiento VEN-NIF ${entry.entryNumber} cuadrado (Bs.${totalDebit.toFixed(2)})`
    );
    return entry;
  }

  recordVatSalesBook(doc: StoredFiscalDocument): void {
    const sign = doc.payload.type === 'CREDIT_NOTE' ? -1 : 1;
    this.vatSalesBook.push({
      dateDDMMAAAA: doc.payload.issueDateDDMMAAAA,
      customerRif: doc.payload.customer.rifOrId,
      docNumber: doc.payload.sequenceNumber,
      controlNumber: doc.stamp.controlNumber,
      docType: doc.payload.type,
      exemptVes: doc.payload.exemptVes * sign,
      taxableBaseVes: doc.payload.taxableBaseVes * sign,
      ivaVes: doc.payload.ivaVes * sign,
      igtfVes: doc.payload.igtfVes * sign,
    });
  }

  getTrialBalanceTotals(): { totalDebitVes: number; totalCreditVes: number; isBalanced: boolean } {
    let totalDebitVes = 0;
    let totalCreditVes = 0;
    for (const entry of this.journal) {
      for (const l of entry.lines) {
        totalDebitVes += l.debitVes;
        totalCreditVes += l.creditVes;
      }
    }
    return {
      totalDebitVes,
      totalCreditVes,
      isBalanced: Math.abs(totalDebitVes - totalCreditVes) < 0.05,
    };
  }
}
