import { formatDataBr, formatDuracao } from '@/types/formacao-continuada';

/** Remove acentos e normaliza para comparação de busca. */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function labelEncontro(data: string, tematica: string, duracaoMinutos: number): string {
  return `${formatDataBr(data)} · ${tematica} · ${formatDuracao(duracaoMinutos)}`;
}

export function sanitizeFilenamePart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 60) || 'formacao';
}

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Formata percentual em pt-BR com até 2 casas decimais (ex.: "83,3%"). */
export function formatPercentPtBr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return `${percentFormatter.format(value)}%`;
}

// calculado no front até o backend devolver o valor
export function calcularFrequenciaColetiva(
  items: ReadonlyArray<{ completedMinutes: number; expectedMinutes: number }>,
): number | null {
  let completed = 0;
  let expected = 0;
  for (const item of items) {
    completed += Number(item.completedMinutes || 0);
    expected += Number(item.expectedMinutes || 0);
  }
  if (expected <= 0) return null;
  return (completed / expected) * 100;
}

/** Percentual cumprido sobre minutos lançados; retorna null quando launchedMinutes <= 0. */
export function calcularPercentualLancados(
  completedMinutes: number,
  launchedMinutes: number,
): number | null {
  if (!launchedMinutes || launchedMinutes <= 0) return null;
  return (Number(completedMinutes || 0) / launchedMinutes) * 100;
}

/** Formata um timestamp ISO 8601 (ex.: generatedAt) como dd/mm/aaaa. */
export function formatIsoTimestampDateBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    const datePart = iso.split('T')[0];
    return formatDataBr(datePart);
  }
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = String(date.getFullYear());
  return `${d}/${m}/${y}`;
}

/** Formata um timestamp ISO 8601 como dd-mm-aaaa para uso em nomes de arquivo. */
export function formatIsoTimestampDateFilename(iso: string | null | undefined): string {
  const br = formatIsoTimestampDateBr(iso);
  if (br === '—') {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = String(now.getFullYear());
    return `${d}-${m}-${y}`;
  }
  return br.replace(/\//g, '-');
}

/** Formata o período (primeira e última data) de uma lista cronológica de encontros. */
export function formatPeriodoEncontros(
  meetings: ReadonlyArray<{ meetingDate: string; meetingDateFormatted?: string }>,
): string {
  if (!meetings.length) return '';
  const sorted = [...meetings].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const firstLabel = first.meetingDateFormatted || formatDataBr(first.meetingDate);
  const lastLabel = last.meetingDateFormatted || formatDataBr(last.meetingDate);
  if (first.meetingDate === last.meetingDate || firstLabel === lastLabel) {
    return firstLabel;
  }
  return `${firstLabel} a ${lastLabel}`;
}

/** Monta subtítulo de referência do profissional (papel · escolas, ou e-mail). */
export function formatReferenciaProfissional(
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
