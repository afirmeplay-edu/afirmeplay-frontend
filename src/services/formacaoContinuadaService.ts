/**
 * Serviço oficial do módulo Formação Continuada (/continuing-education).
 */

import axios from 'axios';
import { api } from '@/lib/api';
import { fetchAuthenticatedDownload } from '@/lib/fetch-authenticated-download';
import { sanitizeFilenamePart } from '@/components/formacao-continuada/formacaoContinuadaFormat';
import {
  DEFAULT_SECRETARIO_CARGO,
  type AttendanceSheetResponse,
  type AttendanceSummary,
  type ChamadaListResult,
  type EncontroFormValues,
  type FiltroSituacaoRelatorio,
  type FiltroVinculoApi,
  type Formacao,
  type FormacaoDashboard,
  type FormacaoEncontro,
  type FormacaoFormValues,
  type ItemChamada,
  type MunicipioResumo,
  type ProfissionaisListResult,
  type ProfissionalFormacao,
  type RelatorioEncontroItem,
  type RelatorioEncontrosResponse,
  type RelatorioImpressaoResponse,
  type RelatorioProfissionaisResponse,
  type RelatorioProfissionalItem,
  type SituacaoRelatorio,
  type StatusChamada,
} from '@/types/formacao-continuada';

export type {
  AttendanceSheetResponse,
  AttendanceSummary,
  ChamadaListResult,
  EncontroFormValues,
  FiltroSituacaoRelatorio,
  FiltroVinculoApi,
  Formacao,
  FormacaoDashboard,
  FormacaoEncontro,
  FormacaoFormValues,
  ItemChamada,
  ProfissionaisListResult,
  ProfissionalFormacao,
  RelatorioEncontroItem,
  RelatorioEncontrosResponse,
  RelatorioImpressaoResponse,
  RelatorioProfissionaisResponse,
  RelatorioProfissionalItem,
  SituacaoRelatorio,
  StatusChamada,
};

const BASE = '/continuing-education';

// --- DTOs brutos do backend (camelCase) ---

interface MeetingDto {
  id: string;
  formationId: string;
  meetingDate: string;
  topic?: string | null;
  workloadHours: number;
  workloadMinutes: number;
  totalMinutes: number;
  workloadFormatted?: string | null;
  calendarEventId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  hasAttendance?: boolean;
  attendanceSummary?: AttendanceSummary;
}

interface FormationDto {
  id: string;
  municipalityId?: string | null;
  municipality?: MunicipioResumo | null;
  title: string;
  institution: string;
  minAttendancePercent: number;
  secretaryName?: string | null;
  secretaryRole?: string | null;
  trainerOrTeam?: string | null;
  createdAt: string;
  updatedAt: string;
  meetingsCount?: number;
  participantsCount?: number;
  totalWorkloadMinutes?: number;
  totalWorkloadFormatted?: string | null;
  firstMeeting?: MeetingDto | null;
  meetings?: MeetingDto[] | null;
}

interface ProfessionalDto {
  userId: string;
  name: string;
  email?: string | null;
  role?: string | null;
  roleLabel?: string | null;
  schoolNames?: string[] | null;
  linked: boolean;
  linkedAt?: string | null;
  hasAttendance?: boolean;
  attendanceCount?: number;
}

interface AttendanceItemDto {
  userId: string;
  name: string;
  email?: string | null;
  role?: string | null;
  roleLabel?: string | null;
  schoolNames?: string[] | null;
  status: StatusChamada;
  attendedMinutes: number | null;
  expectedMinutes: number;
  updatedAt?: string | null;
}

interface DashboardDto {
  formation: FormationDto;
  indicators: FormacaoDashboard['indicators'];
  participationByMeeting: FormacaoDashboard['participationByMeeting'];
  nextActions: FormacaoDashboard['nextActions'];
}

export interface ConflictErrorData {
  erro?: string;
  requiresConfirmation?: boolean;
  hasAttendance?: boolean;
  attendanceCount?: number;
}

// --- Mappers ---

function buildReferencia(
  roleLabel?: string | null,
  schoolNames?: string[] | null,
  email?: string | null,
): string {
  const parts: string[] = [];
  if (roleLabel?.trim()) parts.push(roleLabel.trim());
  const schools = (schoolNames ?? []).filter((s) => Boolean(s?.trim()));
  if (schools.length > 0) parts.push(schools.join(', '));
  if (parts.length > 0) return parts.join(' · ');
  return email?.trim() || '';
}

function mapMeeting(dto: MeetingDto): FormacaoEncontro {
  return {
    id: dto.id,
    formacaoId: dto.formationId,
    data: dto.meetingDate,
    tematica: dto.topic ?? '',
    horas: Number(dto.workloadHours ?? 0),
    minutos: Number(dto.workloadMinutes ?? 0),
    duracaoMinutos: Number(dto.totalMinutes ?? 0),
    cargaFormatada: dto.workloadFormatted ?? '',
    calendarEventId: dto.calendarEventId ?? null,
    temChamada: Boolean(dto.hasAttendance ?? dto.attendanceSummary?.hasAttendance ?? false),
    attendanceSummary: dto.attendanceSummary,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

function mapFormation(dto: FormationDto): Formacao {
  const encontros: FormacaoEncontro[] = [];
  if (Array.isArray(dto.meetings)) {
    encontros.push(...dto.meetings.map(mapMeeting));
  } else if (dto.firstMeeting) {
    encontros.push(mapMeeting(dto.firstMeeting));
  }

  return {
    id: dto.id,
    titulo: dto.title,
    instituicao: dto.institution,
    municipioId: dto.municipalityId ?? dto.municipality?.id ?? null,
    municipioLabel: dto.municipality?.label ?? dto.municipality?.name ?? '',
    municipio: dto.municipality ?? null,
    frequenciaMinima: Number(dto.minAttendancePercent ?? 75),
    secretarioNome: dto.secretaryName ?? '',
    secretarioCargo: dto.secretaryRole || DEFAULT_SECRETARIO_CARGO,
    formador: dto.trainerOrTeam ?? '',
    meetingsCount: Number(dto.meetingsCount ?? encontros.length),
    participantsCount: Number(dto.participantsCount ?? 0),
    totalWorkloadMinutes: Number(dto.totalWorkloadMinutes ?? 0),
    totalWorkloadFormatted: dto.totalWorkloadFormatted ?? '',
    encontros,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  };
}

function mapProfessional(dto: ProfessionalDto): ProfissionalFormacao {
  const schoolNames = Array.isArray(dto.schoolNames) ? dto.schoolNames : [];
  return {
    id: dto.userId,
    nome: dto.name,
    email: dto.email ?? '',
    role: dto.role ?? '',
    roleLabel: dto.roleLabel ?? '',
    schoolNames,
    referencia: buildReferencia(dto.roleLabel, schoolNames, dto.email),
    vinculado: Boolean(dto.linked),
    linkedAt: dto.linkedAt ?? null,
    hasAttendance: Boolean(dto.hasAttendance),
    quantidadeMarcacoesFrequencia: Number(dto.attendanceCount ?? 0),
  };
}

function mapAttendanceItem(dto: AttendanceItemDto): ItemChamada {
  const schoolNames = Array.isArray(dto.schoolNames) ? dto.schoolNames : [];
  const isPendente = dto.status === 'pendente';
  return {
    profissionalId: dto.userId,
    nome: dto.name,
    email: dto.email ?? '',
    role: dto.role ?? '',
    roleLabel: dto.roleLabel ?? '',
    schoolNames,
    referencia: buildReferencia(dto.roleLabel, schoolNames, dto.email),
    status: dto.status,
    minutos: isPendente ? null : Number(dto.attendedMinutes ?? 0),
    expectedMinutes: Number(dto.expectedMinutes ?? 0),
    updatedAt: dto.updatedAt ?? null,
  };
}

// --- Erros ---

export function extractConflictError(err: unknown): ConflictErrorData | null {
  if (!axios.isAxiosError(err) || err.response?.status !== 409) return null;
  const data = err.response.data;
  if (data && typeof data === 'object') {
    return data as ConflictErrorData;
  }
  return {};
}

export function getErrorMessage(err: unknown, fallback = 'Não foi possível concluir a operação.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { erro?: string; message?: string; error?: string } | undefined;
    const msg = data?.erro || data?.message || data?.error;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

// --- Formações e Painel ---

export async function listarFormacoes(): Promise<Formacao[]> {
  const { data } = await api.get<{ data: FormationDto[] }>(`${BASE}/formations`);
  const list = Array.isArray(data?.data) ? data.data : [];
  return list.map(mapFormation);
}

export async function obterFormacao(formacaoId: string): Promise<Formacao> {
  const { data } = await api.get<FormationDto>(`${BASE}/formations/${formacaoId}`);
  return mapFormation(data);
}

export async function criarFormacao(values: FormacaoFormValues): Promise<Formacao> {
  const payload = {
    title: values.titulo.trim(),
    institution: values.instituicao.trim(),
    minAttendancePercent: Number(values.frequenciaMinima),
    secretaryName: values.secretarioNome?.trim() || undefined,
    secretaryRole: values.secretarioCargo?.trim() || undefined,
    trainerOrTeam: values.formador.trim(),
    firstMeeting: {
      meetingDate: values.primeiroEncontroData?.trim() || '',
      topic: values.primeiroEncontroTematica?.trim() || values.titulo.trim(),
      workloadHours: Number(values.primeiroEncontroHoras ?? 0),
      workloadMinutes: Number(values.primeiroEncontroMinutos ?? 0),
    },
  };
  const { data } = await api.post<FormationDto>(`${BASE}/formations`, payload);
  return mapFormation(data);
}

export async function atualizarFormacao(
  formacaoId: string,
  values: FormacaoFormValues,
): Promise<Formacao> {
  const payload = {
    title: values.titulo.trim(),
    institution: values.instituicao.trim(),
    minAttendancePercent: Number(values.frequenciaMinima),
    secretaryName: values.secretarioNome?.trim() ?? '',
    secretaryRole: values.secretarioCargo?.trim() || DEFAULT_SECRETARIO_CARGO,
    trainerOrTeam: values.formador.trim(),
  };
  const { data } = await api.patch<FormationDto>(`${BASE}/formations/${formacaoId}`, payload);
  return mapFormation(data);
}

export async function excluirFormacao(
  formacaoId: string,
): Promise<{ ok: true } | { ok: false; reason: string; hasAttendance?: boolean; attendanceCount?: number }> {
  try {
    await api.delete(`${BASE}/formations/${formacaoId}`);
    return { ok: true };
  } catch (err) {
    const conflict = extractConflictError(err);
    if (conflict) {
      return {
        ok: false,
        reason:
          conflict.erro ||
          'Esta formação possui encontros com chamada registrada e não pode ser excluída.',
        hasAttendance: conflict.hasAttendance,
        attendanceCount: conflict.attendanceCount,
      };
    }
    throw err;
  }
}

export async function obterDashboard(formacaoId: string): Promise<FormacaoDashboard> {
  const { data } = await api.get<DashboardDto>(`${BASE}/formations/${formacaoId}/dashboard`);
  return {
    formation: mapFormation(data.formation),
    indicators: data.indicators,
    participationByMeeting: Array.isArray(data.participationByMeeting)
      ? data.participationByMeeting
      : [],
    nextActions: data.nextActions,
  };
}

// --- Encontros ---

export async function listarEncontros(formacaoId: string): Promise<FormacaoEncontro[]> {
  const { data } = await api.get<{ data: MeetingDto[] }>(
    `${BASE}/formations/${formacaoId}/meetings`,
  );
  const list = Array.isArray(data?.data) ? data.data : [];
  return list.map(mapMeeting);
}

export async function criarEncontro(
  formacaoId: string,
  values: EncontroFormValues,
): Promise<FormacaoEncontro> {
  const payload = {
    meetingDate: values.data,
    topic: values.tematica.trim(),
    workloadHours: Number(values.horas),
    workloadMinutes: Number(values.minutos),
  };
  const { data } = await api.post<MeetingDto>(
    `${BASE}/formations/${formacaoId}/meetings`,
    payload,
  );
  return mapMeeting(data);
}

export async function atualizarEncontro(
  formacaoId: string,
  encontroId: string,
  values: EncontroFormValues,
): Promise<FormacaoEncontro> {
  const payload = {
    meetingDate: values.data,
    topic: values.tematica.trim(),
    workloadHours: Number(values.horas),
    workloadMinutes: Number(values.minutos),
  };
  const { data } = await api.patch<MeetingDto>(
    `${BASE}/formations/${formacaoId}/meetings/${encontroId}`,
    payload,
  );
  return mapMeeting(data);
}

export async function excluirEncontro(
  formacaoId: string,
  encontroId: string,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    await api.delete(`${BASE}/formations/${formacaoId}/meetings/${encontroId}`);
    return { ok: true };
  } catch (err) {
    const conflict = extractConflictError(err);
    if (conflict) {
      return {
        ok: false,
        reason:
          conflict.erro ||
          'Este encontro possui chamada. Limpe as marcações antes de excluir.',
      };
    }
    throw err;
  }
}

// --- Profissionais e Vínculos ---

export async function listarProfissionais(
  formacaoId: string,
  params?: { search?: string; status?: FiltroVinculoApi },
): Promise<ProfissionaisListResult> {
  const { data } = await api.get<{
    items: ProfessionalDto[];
    counts: ProfissionaisListResult['counts'];
  }>(`${BASE}/formations/${formacaoId}/professionals`, {
    params: {
      search: params?.search?.trim() || undefined,
      status: params?.status || 'all',
    },
  });
  return {
    items: Array.isArray(data?.items) ? data.items.map(mapProfessional) : [],
    counts: data?.counts ?? { total: 0, linked: 0, unlinked: 0, filtered: 0 },
  };
}

export async function vincular(formacaoId: string, userId: string): Promise<{
  linked: number;
  alreadyLinked: number;
  totalParticipants: number;
}> {
  const { data } = await api.post(`${BASE}/formations/${formacaoId}/participants`, { userId });
  return data;
}

export async function vincularEmLote(
  formacaoId: string,
  payload: { userIds?: string[]; search?: string; status?: FiltroVinculoApi },
): Promise<{
  linked: number;
  alreadyLinked: number;
  totalParticipants: number;
}> {
  const { data } = await api.post(`${BASE}/formations/${formacaoId}/participants/batch`, payload);
  return data;
}

export async function desvincular(
  formacaoId: string,
  userId: string,
  confirm = false,
): Promise<
  | { ok: true; removedAttendanceCount: number }
  | { ok: false; requiresConfirmation: true; attendanceCount: number; message: string }
> {
  try {
    const { data } = await api.delete<{
      unlinked: boolean;
      userId: string;
      removedAttendanceCount?: number;
    }>(`${BASE}/formations/${formacaoId}/participants/${userId}`, {
      params: confirm ? { confirm: true } : undefined,
    });
    return { ok: true, removedAttendanceCount: Number(data?.removedAttendanceCount ?? 0) };
  } catch (err) {
    const conflict = extractConflictError(err);
    if (conflict?.requiresConfirmation) {
      return {
        ok: false,
        requiresConfirmation: true,
        attendanceCount: Number(conflict.attendanceCount ?? 0),
        message:
          conflict.erro ||
          'Este profissional já possui frequência registrada nesta formação. Confirme para desvincular.',
      };
    }
    throw err;
  }
}

// --- Chamada e Lista de Presença ---

export async function listarChamada(
  formacaoId: string,
  encontroId: string,
  params?: { status?: 'all' | StatusChamada; search?: string },
): Promise<ChamadaListResult> {
  const { data } = await api.get<{
    meeting: MeetingDto;
    items: AttendanceItemDto[];
    summary: AttendanceSummary;
  }>(`${BASE}/formations/${formacaoId}/meetings/${encontroId}/attendance`, {
    params: {
      status: params?.status || 'all',
      search: params?.search?.trim() || undefined,
    },
  });
  return {
    meeting: mapMeeting(data.meeting),
    items: Array.isArray(data?.items) ? data.items.map(mapAttendanceItem) : [],
    summary: data.summary,
  };
}

export async function marcar(
  formacaoId: string,
  encontroId: string,
  userId: string,
  status: Exclude<StatusChamada, 'pendente'>,
  attendedMinutes?: number,
): Promise<{
  meetingId: string;
  userId: string;
  status: StatusChamada;
  attendedMinutes: number;
  expectedMinutes: number;
  updatedAt: string;
}> {
  const payload =
    status === 'parcial'
      ? { status, attendedMinutes }
      : { status };
  const { data } = await api.put(
    `${BASE}/formations/${formacaoId}/meetings/${encontroId}/attendance/${userId}`,
    payload,
  );
  return data;
}

export async function limparMarcacao(
  formacaoId: string,
  encontroId: string,
  userId: string,
): Promise<void> {
  await api.put(
    `${BASE}/formations/${formacaoId}/meetings/${encontroId}/attendance/${userId}`,
    { status: 'pendente' },
  );
}

export async function marcarEmLote(
  formacaoId: string,
  encontroId: string,
  payload: {
    status: 'presente' | 'falta';
    currentStatus?: 'all' | StatusChamada;
    search?: string;
    userIds?: string[];
  },
): Promise<{
  meetingId: string;
  status: 'presente' | 'falta';
  updatedCount: number;
  updatedUserIds: string[];
}> {
  const { data } = await api.post(
    `${BASE}/formations/${formacaoId}/meetings/${encontroId}/attendance/batch`,
    payload,
  );
  return data;
}

export async function obterListaPresenca(
  formacaoId: string,
  encontroId: string,
): Promise<AttendanceSheetResponse> {
  const { data } = await api.get<AttendanceSheetResponse>(
    `${BASE}/formations/${formacaoId}/meetings/${encontroId}/attendance-sheet`,
  );
  return data;
}

// --- Relatórios ---

export async function obterRelatorioProfissionais(
  formacaoId: string,
  params?: { situation?: FiltroSituacaoRelatorio; search?: string },
  signal?: AbortSignal,
): Promise<RelatorioProfissionaisResponse> {
  const trimmedSearch = params?.search?.trim();
  const { data } = await api.get<RelatorioProfissionaisResponse>(
    `${BASE}/formations/${formacaoId}/reports/professionals`,
    {
      params: {
        situation: params?.situation || 'all',
        search: trimmedSearch || undefined,
      },
      signal,
    },
  );
  return data;
}

export async function obterRelatorioEncontros(
  formacaoId: string,
  signal?: AbortSignal,
): Promise<RelatorioEncontrosResponse> {
  const { data } = await api.get<RelatorioEncontrosResponse>(
    `${BASE}/formations/${formacaoId}/reports/meetings`,
    { signal },
  );
  return data;
}

export async function obterRelatorioImpressao(
  formacaoId: string,
): Promise<RelatorioImpressaoResponse> {
  const { data } = await api.get<RelatorioImpressaoResponse>(
    `${BASE}/formations/${formacaoId}/reports/print`,
  );
  return data;
}

export async function exportarRelatorioExcel(
  formacaoId: string,
  params?: { situation?: FiltroSituacaoRelatorio; search?: string; tituloFormacao?: string },
): Promise<void> {
  const trimmedSearch = params?.search?.trim();
  const fallbackFilename = `relatorio_participacao_${sanitizeFilenamePart(
    params?.tituloFormacao || 'formacao',
  )}.xlsx`;

  await fetchAuthenticatedDownload(
    `${BASE}/formations/${formacaoId}/reports/export.xlsx`,
    fallbackFilename,
    {
      params: {
        situation: params?.situation && params.situation !== 'all' ? params.situation : undefined,
        search: trimmedSearch || undefined,
      },
    },
  );
}
