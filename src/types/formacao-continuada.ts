/** Tipos do módulo Formação Continuada alinhados ao contrato /continuing-education. */

export interface MunicipioResumo {
  id: string;
  name: string;
  state: string | null;
  slug: string | null;
  label: string;
}

export interface AttendanceSummary {
  hasAttendance: boolean;
  linkedCount: number;
  presentCount: number;
  absentCount: number;
  partialCount: number;
  pendingCount: number;
  completedMinutes: number;
  expectedMinutes: number;
  participationRatePercent: number;
}

export interface FormacaoEncontro {
  id: string;
  formacaoId: string;
  /** Data ISO `YYYY-MM-DD`. */
  data: string;
  tematica: string;
  horas: number;
  minutos: number;
  /** Duração total em minutos. */
  duracaoMinutos: number;
  cargaFormatada: string;
  calendarEventId: string | null;
  /** Indicador de chamada registrada (`hasAttendance`). */
  temChamada: boolean;
  attendanceSummary?: AttendanceSummary;
  createdAt?: string;
  updatedAt?: string;
}

export interface Formacao {
  id: string;
  titulo: string;
  instituicao: string;
  municipioId: string | null;
  municipioLabel: string;
  municipio?: MunicipioResumo | null;
  frequenciaMinima: number;
  secretarioNome: string;
  secretarioCargo: string;
  formador: string;
  meetingsCount: number;
  participantsCount: number;
  totalWorkloadMinutes: number;
  totalWorkloadFormatted: string;
  encontros: FormacaoEncontro[];
  createdAt: string;
  updatedAt: string;
}

export interface FormacaoFormValues {
  titulo: string;
  instituicao: string;
  frequenciaMinima: number;
  secretarioNome?: string;
  secretarioCargo?: string;
  formador: string;
  /** Obrigatório na criação (`firstMeeting`). */
  primeiroEncontroData?: string;
  primeiroEncontroTematica?: string;
  primeiroEncontroHoras?: number;
  primeiroEncontroMinutos?: number;
}

export interface EncontroFormValues {
  tematica: string;
  data: string;
  horas: number;
  minutos: number;
}

export const DEFAULT_SECRETARIO_CARGO = 'Secretário(a) Municipal de Educação';

export function formatDuracao(minutos: number): string {
  const safe = Math.max(0, Math.round(minutos || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h <= 0) return `${m} min`;
  if (m <= 0) return `${h} h`;
  return `${h} h ${m} min`;
}

export function formatDataBr(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function cargaPrevistaMinutos(formacao: Formacao): number {
  if (typeof formacao.totalWorkloadMinutes === 'number' && formacao.encontros.length === 0) {
    return formacao.totalWorkloadMinutes;
  }
  if (formacao.encontros.length > 0) {
    return formacao.encontros.reduce((sum, e) => sum + (e.duracaoMinutos || 0), 0);
  }
  return formacao.totalWorkloadMinutes || 0;
}

export type StatusChamada = 'pendente' | 'presente' | 'parcial' | 'falta';

export type FiltroVinculoApi = 'all' | 'linked' | 'unlinked';

export interface ProfissionalFormacao {
  id: string;
  nome: string;
  email: string;
  role: string;
  roleLabel: string;
  schoolNames: string[];
  referencia: string;
  vinculado: boolean;
  linkedAt: string | null;
  hasAttendance: boolean;
  quantidadeMarcacoesFrequencia: number;
}

export interface ProfissionaisCounts {
  total: number;
  linked: number;
  unlinked: number;
  filtered: number;
}

export interface ProfissionaisListResult {
  items: ProfissionalFormacao[];
  counts: ProfissionaisCounts;
}

export interface ItemChamada {
  profissionalId: string;
  nome: string;
  email: string;
  role: string;
  roleLabel: string;
  schoolNames: string[];
  referencia: string;
  status: StatusChamada;
  /** `null` quando pendente; 0 quando falta; minutos efetivos quando presente/parcial. */
  minutos: number | null;
  expectedMinutes: number;
  updatedAt: string | null;
}

export interface ChamadaListResult {
  meeting: FormacaoEncontro;
  items: ItemChamada[];
  summary: AttendanceSummary;
}

export interface DashboardIndicators {
  callsCompleted: number;
  totalMeetings: number;
  linkedProfessionalsCount: number;
  expectedMinutes: number;
  completedMinutes: number;
  expectedWorkloadFormatted: string;
  completedWorkloadFormatted: string;
  attendanceRatePercent: number;
}

export interface DashboardMeetingParticipation {
  meetingId: string;
  meetingDate: string;
  topic: string;
  workloadFormatted: string;
  totalMinutes: number;
  presentCount: number;
  absentCount: number;
  partialCount: number;
  pendingCount: number;
  linkedCount: number;
  participationRatePercent: number;
  hasAttendance: boolean;
}

export interface DashboardNextActions {
  needsProfessionalsLink: boolean;
  pendingMeetingsCount: number;
  pendingAttendancesCount: number;
  certificatesEnabled: boolean;
}

export interface FormacaoDashboard {
  formation: Formacao;
  indicators: DashboardIndicators;
  participationByMeeting: DashboardMeetingParticipation[];
  nextActions: DashboardNextActions;
}

export interface AttendanceSheetParticipant {
  order: number;
  userId: string;
  name: string;
  role: string;
  roleLabel: string;
  schoolNames: string[];
  signature: string;
}

export interface AttendanceSheetResponse {
  header: {
    formationId: string;
    formationTitle: string;
    institution: string;
    municipality: MunicipioResumo | null;
    trainerOrTeam: string;
    secretaryName: string;
    secretaryRole: string;
    minAttendancePercent: number;
  };
  meeting: {
    id: string;
    topic: string;
    meetingDate: string;
    meetingDateFormatted: string;
    workloadHours: number;
    workloadMinutes: number;
    totalMinutes: number;
    workloadFormatted: string;
  };
  participants: AttendanceSheetParticipant[];
  totalParticipants: number;
  responsibleSignature: {
    label: string;
    responsibleName: string;
    trainerOrTeam: string;
  };
  generatedAt: string;
}

export type SituacaoRelatorio =
  | 'apto'
  | 'abaixo_do_minimo'
  | 'chamada_pendente'
  | 'em_andamento'
  | 'sem_encontros';

export type FiltroSituacaoRelatorio = 'all' | SituacaoRelatorio;

export interface RelatorioFormationInfo {
  id: string;
  municipalityId?: string | null;
  municipality?: MunicipioResumo | null;
  title: string;
  institution: string;
  minAttendancePercent: number;
  secretaryName?: string | null;
  secretaryRole?: string | null;
  trainerOrTeam?: string | null;
  meetingsCount: number;
  participantsCount: number;
  totalWorkloadMinutes: number;
  totalWorkloadFormatted: string;
}

export interface RelatorioBySituationCounts {
  apto: number;
  abaixo_do_minimo: number;
  chamada_pendente: number;
  em_andamento: number;
  sem_encontros: number;
}

export interface RelatorioProfissionaisSummary {
  total: number;
  filtered: number;
  bySituation: RelatorioBySituationCounts;
}

export interface RelatorioProfissionalItem {
  userId: string;
  name: string;
  email?: string | null;
  role?: string | null;
  roleLabel?: string | null;
  schoolNames: string[];
  completedMinutes: number;
  completedWorkloadFormatted: string;
  launchedMinutes: number;
  launchedWorkloadFormatted: string;
  expectedMinutes: number;
  expectedWorkloadFormatted: string;
  attendancePercent: number | null;
  pendingCount: number;
  presentCount: number;
  partialCount: number;
  absentCount: number;
  situation: SituacaoRelatorio;
  situationLabel: string;
}

export interface RelatorioProfissionaisResponse {
  formation: RelatorioFormationInfo;
  minAttendancePercent: number;
  filters: {
    situation: FiltroSituacaoRelatorio;
    search: string;
  };
  summary: RelatorioProfissionaisSummary;
  items: RelatorioProfissionalItem[];
}

export interface RelatorioEncontrosSummary {
  totalMeetings: number;
  linkedProfessionalsCount: number;
  averageParticipationRatePercent: number | null;
}

export interface RelatorioEncontroItem {
  meetingId: string;
  meetingDate: string;
  meetingDateFormatted: string;
  topic: string;
  workloadHours: number;
  workloadMinutes: number;
  totalMinutes: number;
  workloadFormatted: string;
  linkedCount: number;
  presentCount: number;
  partialCount: number;
  participatedCount: number;
  absentCount: number;
  pendingCount: number;
  participationRatePercent: number | null;
  completedMinutes: number;
  expectedMinutes: number;
  hasAttendance: boolean;
}

export interface RelatorioEncontrosResponse {
  formation: RelatorioFormationInfo;
  minAttendancePercent: number;
  summary: RelatorioEncontrosSummary;
  items: RelatorioEncontroItem[];
}

export interface RelatorioImpressaoResponse {
  formation: RelatorioFormationInfo;
  minAttendancePercent: number;
  professionalsSummary: RelatorioProfissionaisSummary;
  professionals: RelatorioProfissionalItem[];
  meetingsSummary: RelatorioEncontrosSummary;
  meetings: RelatorioEncontroItem[];
  generatedAt: string;
}
