import { isAxiosError } from 'axios';
import { api, BASE_URL } from '@/lib/api';
import type {
  BatchIssueResult,
  CertificateCatalogItem,
  CertificateConflictDetails,
  CertificateHistoryResponse,
  CertificateHistoryStatusFilter,
  CertificateSide,
  CertificateValidationResult,
  FormationCertificateState,
  IssuedCertificate,
  SaveCertificateFieldsPayload,
} from '@/types/formacao-certificados';

const BASE = '/continuing-education';

async function messageFromUnknownBody(data: unknown, fallback: string): Promise<string> {
  if (data instanceof Blob) {
    const text = await data.text();
    try {
      const parsed = JSON.parse(text) as { erro?: string; error?: string; message?: string };
      return parsed.erro || parsed.error || parsed.message || fallback;
    } catch {
      return text.slice(0, 300) || fallback;
    }
  }
  if (data && typeof data === 'object') {
    const parsed = data as { erro?: string; error?: string; message?: string };
    return parsed.erro || parsed.error || parsed.message || fallback;
  }
  if (typeof data === 'string' && data.trim()) return data;
  return fallback;
}

export async function formacaoCertificadosApiError(
  error: unknown,
  fallback: string,
): Promise<string> {
  if (isAxiosError(error)) {
    return messageFromUnknownBody(error.response?.data, fallback);
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function extractCertificateConflict(error: unknown): CertificateConflictDetails | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data;
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  return {
    erro: typeof record.erro === 'string' ? record.erro : 'Conflito ao processar certificado.',
    missingFile: record.missingFile as CertificateSide | undefined,
    missingFields: record.missingFields as CertificateConflictDetails['missingFields'],
    situation: typeof record.situation === 'string' ? record.situation : undefined,
    situationLabel: typeof record.situationLabel === 'string' ? record.situationLabel : undefined,
    certificateId: typeof record.certificateId === 'string' ? record.certificateId : undefined,
    code: typeof record.code === 'string' ? record.code : undefined,
    status: record.status as CertificateConflictDetails['status'],
  };
}

async function ensureBlobIsFile(blob: Blob, fallback: string): Promise<Blob> {
  if (blob.type?.includes('application/json')) {
    throw new Error(await messageFromUnknownBody(blob, fallback));
  }
  return blob;
}

function filenameFromDisposition(header: unknown, fallback: string): string {
  if (typeof header !== 'string') return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/["']/g, ''));
    } catch {
      return fallback;
    }
  }
  const simpleMatch = header.match(/filename="?([^";]+)"?/i);
  return simpleMatch?.[1]?.trim() || fallback;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class FormacaoCertificadosApi {
  static async getCatalog(): Promise<CertificateCatalogItem[]> {
    const { data } = await api.get<{ data: CertificateCatalogItem[] }>(
      `${BASE}/certificate-catalog`,
    );
    return Array.isArray(data?.data) ? data.data : [];
  }

  static async getState(formationId: string): Promise<FormationCertificateState> {
    const { data } = await api.get<FormationCertificateState>(
      `${BASE}/formations/${formationId}/certificate`,
    );
    return data;
  }

  static async uploadFile(
    formationId: string,
    side: CertificateSide,
    file: File,
  ): Promise<FormationCertificateState> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('side', side);
    const { data } = await api.post<FormationCertificateState>(
      `${BASE}/formations/${formationId}/certificate/files`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return data;
  }

  static async getFileContentBlob(
    formationId: string,
    side: CertificateSide,
  ): Promise<{ blob: Blob; mimeType: string }> {
    const { data, headers } = await api.get<Blob>(
      `${BASE}/formations/${formationId}/certificate/files/${side}/content`,
      {
        responseType: 'blob',
        headers: { Accept: '*/*' },
      },
    );
    const blob = await ensureBlobIsFile(data, 'Não foi possível carregar o arquivo do modelo.');
    const mimeType =
      (typeof headers['content-type'] === 'string' ? headers['content-type'].split(';')[0] : '') ||
      blob.type ||
      'application/octet-stream';
    return { blob, mimeType };
  }

  static async removeFile(
    formationId: string,
    side: CertificateSide,
  ): Promise<FormationCertificateState> {
    const { data } = await api.delete<FormationCertificateState>(
      `${BASE}/formations/${formationId}/certificate/files/${side}`,
    );
    return data;
  }

  static async saveFields(
    formationId: string,
    payload: SaveCertificateFieldsPayload,
  ): Promise<FormationCertificateState> {
    const { data } = await api.put<FormationCertificateState>(
      `${BASE}/formations/${formationId}/certificate/fields`,
      payload,
    );
    return data;
  }

  static async previewPdf(
    formationId: string,
    payload?: SaveCertificateFieldsPayload,
  ): Promise<Blob> {
    const { data } = await api.post<Blob>(
      `${BASE}/formations/${formationId}/certificate/preview`,
      payload ?? {},
      {
        responseType: 'blob',
        headers: { Accept: 'application/pdf, application/json' },
      },
    );
    return ensureBlobIsFile(data, 'Não foi possível gerar a pré-visualização em PDF.');
  }

  static async issueIndividual(
    formationId: string,
    userId: string,
  ): Promise<IssuedCertificate> {
    const { data } = await api.post<IssuedCertificate>(
      `${BASE}/formations/${formationId}/certificates`,
      { userId },
    );
    return data;
  }

  static async issueBatch(
    formationId: string,
    userIds: string[],
  ): Promise<BatchIssueResult> {
    const { data } = await api.post<BatchIssueResult>(
      `${BASE}/formations/${formationId}/certificates/batch`,
      { userIds },
    );
    return data;
  }

  static async listHistory(params?: {
    search?: string;
    formationId?: string;
    status?: CertificateHistoryStatusFilter;
    limit?: number;
    offset?: number;
  }): Promise<CertificateHistoryResponse> {
    const { data } = await api.get<CertificateHistoryResponse>(`${BASE}/certificates`, {
      params: {
        search: params?.search?.trim() || undefined,
        formationId: params?.formationId || undefined,
        status: params?.status || 'all',
        limit: params?.limit ?? 50,
        offset: params?.offset ?? 0,
      },
    });
    return data;
  }

  static async downloadArchiveZip(ids: string[]): Promise<{ blob: Blob; filename: string }> {
    const { data, headers } = await api.get<Blob>(`${BASE}/certificates/archive`, {
      params: { ids: ids.join(',') },
      responseType: 'blob',
      headers: { Accept: 'application/zip, application/json' },
    });
    const blob = await ensureBlobIsFile(data, 'Não foi possível baixar o arquivo ZIP.');
    const filename = filenameFromDisposition(
      headers['content-disposition'],
      'certificados_formacao.zip',
    );
    return { blob, filename };
  }

  static async getDetail(certificateId: string): Promise<IssuedCertificate> {
    const { data } = await api.get<IssuedCertificate>(`${BASE}/certificates/${certificateId}`);
    return data;
  }

  static async downloadCertificatePdf(
    certificateId: string,
    fallbackFilename = 'certificado.pdf',
  ): Promise<{ blob: Blob; filename: string }> {
    const { data, headers } = await api.get<Blob>(`${BASE}/certificates/${certificateId}/pdf`, {
      responseType: 'blob',
      headers: { Accept: 'application/pdf, application/json' },
    });
    const blob = await ensureBlobIsFile(data, 'Não foi possível baixar o PDF do certificado.');
    const filename = filenameFromDisposition(headers['content-disposition'], fallbackFilename);
    return { blob, filename };
  }

  static async revoke(certificateId: string, reason: string): Promise<IssuedCertificate> {
    const { data } = await api.post<IssuedCertificate>(
      `${BASE}/certificates/${certificateId}/revoke`,
      { reason },
    );
    return data;
  }

  static async validatePublic(
    code: string,
    cityId?: string | null,
  ): Promise<CertificateValidationResult> {
    const query = cityId ? `?cityId=${encodeURIComponent(cityId)}` : '';
    const response = await fetch(
      `${BASE_URL}${BASE}/certificates/validate/${encodeURIComponent(code)}${query}`,
      { headers: { Accept: 'application/json' } },
    );
    const body = (await response.json().catch(() => ({}))) as CertificateValidationResult;
    if (!response.ok) {
      return {
        valid: false,
        erro: body.erro || 'Certificado não encontrado para este código.',
      };
    }
    return body;
  }
}
