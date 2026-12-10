import type {
  CoverAllowedFont,
  CoverFieldAlign,
  CoverFieldOverflow,
  CoverFieldValign,
} from '@/types/cover-template';

export type CertificateSide = 'front' | 'back';
export type CertificateSourceKind = 'pdf' | 'png' | 'jpeg' | 'webp';
export type CertificateFieldKind = 'text' | 'qr';
export type CertificateStatus = 'issued' | 'revoked';
export type CertificateHistoryStatusFilter = 'all' | CertificateStatus;

export interface CertificateCatalogItem {
  key: string;
  label: string;
  group: string;
  kind: CertificateFieldKind;
  sample: string;
}

export interface CertificateFileInfo {
  id: string;
  formationId: string;
  side: CertificateSide;
  originalFilename: string;
  mimeType: string;
  sourceKind: CertificateSourceKind;
  pageWidthPt: number | null;
  pageHeightPt: number | null;
  imageWidthPx: number | null;
  imageHeightPx: number | null;
  updatedAt: string | null;
}

export interface CertificateFieldPosition {
  key: string;
  x_norm: number;
  y_norm_from_top: number;
  w_norm: number;
  h_norm: number;
  font_name?: CoverAllowedFont | string;
  font_size_pt?: number;
  align?: CoverFieldAlign;
  valign?: CoverFieldValign;
  overflow?: CoverFieldOverflow;
  max_chars?: number | null;
  color?: string;
  uppercase?: boolean;
}

export interface CertificateSideState {
  file: CertificateFileInfo | null;
  fields: CertificateFieldPosition[];
}

export interface CertificateReadiness {
  ready: boolean;
  missingFile: CertificateSide[];
  missingFields: Partial<Record<CertificateSide, string[]>>;
}

export interface FormationCertificateState {
  sides: {
    front: CertificateSideState;
    back: CertificateSideState;
  };
  readiness: CertificateReadiness;
}

export interface SaveCertificateFieldsPayload {
  fields: Partial<Record<CertificateSide, CertificateFieldPosition[]>>;
}

export interface IssuedCertificate {
  id: string;
  formationId: string;
  formationTitle: string;
  userId: string;
  participantName: string;
  code: string;
  status: CertificateStatus;
  issuedAt: string;
  issuedBy: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
  downloadUrl: string;
}

export type BatchSkippedReason = 'ja_emitido' | 'nao_apto' | 'nao_vinculado' | 'erro';

export interface BatchSkippedItem {
  userId: string;
  name?: string;
  reason: BatchSkippedReason;
  message: string;
  situation?: string;
  situationLabel?: string;
  certificateId?: string;
  code?: string;
}

export interface BatchIssueResult {
  issuedCount: number;
  skippedCount: number;
  issued: IssuedCertificate[];
  skipped: BatchSkippedItem[];
}

export interface CertificateHistoryResponse {
  data: IssuedCertificate[];
  total: number;
  limit: number;
  offset: number;
}

export interface CertificateValidationResult {
  valid: boolean;
  status?: CertificateStatus;
  code?: string;
  participantName?: string;
  formationTitle?: string;
  institution?: string;
  workloadFormatted?: string;
  issuedAt?: string;
  revokedAt?: string | null;
  revocationReason?: string | null;
  municipality?: string;
  erro?: string;
}

export interface CertificateConflictDetails {
  erro: string;
  missingFile?: CertificateSide;
  missingFields?: Partial<Record<CertificateSide, string[]>>;
  situation?: string;
  situationLabel?: string;
  certificateId?: string;
  code?: string;
  status?: CertificateStatus;
}
