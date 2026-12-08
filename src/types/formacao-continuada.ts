/** Tipos de UI do módulo Formação Continuada (sem contrato de API inventado). */

export interface FormacaoEncontro {
  id: string;
  formacaoId: string;
  /** Data ISO `YYYY-MM-DD`. */
  data: string;
  tematica: string;
  /** Duração total em minutos. */
  duracaoMinutos: number;
  /**
   * Indicador de chamada registrada.
   * Nome/semântica finais vêm do backend; até lá usamos este booleano local.
   */
  temChamada: boolean;
}

export interface Formacao {
  id: string;
  titulo: string;
  instituicao: string;
  /** Preenchido pelo contexto do usuário logado — não é seleção manual. */
  municipioId: string | null;
  municipioLabel: string;
  frequenciaMinima: number;
  secretarioNome: string;
  secretarioCargo: string;
  formador: string;
  publicoAlvo: string;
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
  formador?: string;
  publicoAlvo?: string;
  /** Só na criação. */
  primeiroEncontroData?: string;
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
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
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
  return formacao.encontros.reduce((sum, e) => sum + (e.duracaoMinutos || 0), 0);
}
