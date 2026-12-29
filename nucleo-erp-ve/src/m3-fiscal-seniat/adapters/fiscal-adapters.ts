import { createHash } from 'node:crypto';
import type {
  FiscalDocumentPayload,
  FiscalProviderInterface,
  FiscalProviderName,
  FiscalStampResult,
} from '../../core/types.ts';

/**
 * Patrón Adaptador Fiscal (PA SNAT/2026/00093).
 * Permite cambiar entre CG Imprenta Digital, The Factory HKA, Unidigital,
 * la API Directa del SENIAT o Contingencia Offline sin modificar el ERP.
 */
class BaseSimulatedImprentaAdapter implements FiscalProviderInterface {
  private seqControl: number;
  public readonly providerName: FiscalProviderName;

  constructor(providerName: FiscalProviderName, startControl = 1) {
    this.providerName = providerName;
    this.seqControl = startControl;
  }

  async emitDocument(payload: FiscalDocumentPayload): Promise<FiscalStampResult> {
    const controlNumber = `00-${String(this.seqControl++).padStart(8, '0')}`;
    const pdfSha256 = createHash('sha256')
      .update(JSON.stringify({ ...payload, controlNumber, provider: this.providerName }))
      .digest('hex');

    return {
      controlNumber,
      controlRange: 'desde el N° 00-00000001 hasta el N° 00-00005000',
      assignedDateDDMMAAAA: payload.issueDateDDMMAAAA,
      providerName: this.providerName,
      pdfSha256,
      contingencyPendingUpload: this.providerName === 'CONTINGENCY_OFFLINE',
    };
  }
}

export class CgImprentaAdapter extends BaseSimulatedImprentaAdapter {
  constructor() {
    super('CG_IMPRENTA', 1001);
  }
}

export class TheFactoryHkaAdapter extends BaseSimulatedImprentaAdapter {
  constructor() {
    super('THE_FACTORY_HKA', 5001);
  }
}

export class SeniatDirectApiAdapter extends BaseSimulatedImprentaAdapter {
  constructor() {
    super('SENIAT_DIRECT_API', 1);
  }
}

export class ContingencyOfflineAdapter extends BaseSimulatedImprentaAdapter {
  constructor() {
    super('CONTINGENCY_OFFLINE', 9001);
  }
}

export function createFiscalAdapter(name: FiscalProviderName): FiscalProviderInterface {
  switch (name) {
    case 'CG_IMPRENTA':
      return new CgImprentaAdapter();
    case 'THE_FACTORY_HKA':
      return new TheFactoryHkaAdapter();
    case 'SENIAT_DIRECT_API':
      return new SeniatDirectApiAdapter();
    case 'CONTINGENCY_OFFLINE':
      return new ContingencyOfflineAdapter();
    default:
      return new CgImprentaAdapter();
  }
}
