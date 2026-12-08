/** Formata data yyyy-mm-dd → dd/mm/aaaa */
export function formatDataBr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

/** Formata minutos → "X h" | "X h Y min" | "Y min" */
export function formatDuracao(minutos: number): string {
  if (!Number.isFinite(minutos) || minutos < 0) return '—';
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h > 0 && m > 0) return `${h} h ${m} min`;
  if (h > 0) return `${h} h`;
  return `${m} min`;
}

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

/** Período dos encontros: "a definir" | "dd/mm/aaaa" | "dd/mm/aaaa a dd/mm/aaaa" */
export function formatPeriodoEncontros(datasIso: string[]): string {
  const sorted = [...datasIso].filter(Boolean).sort((a, b) => a.localeCompare(b));
  if (!sorted.length) return 'a definir';
  const first = formatDataBr(sorted[0]);
  const last = formatDataBr(sorted[sorted.length - 1]);
  return first === last ? first : `${first} a ${last}`;
}

/** Ex.: 75 → "75%"; 75.5 → "75,5%" (até 2 casas). */
export function formatPercentualBr(value: number): string {
  const fixed = Number(value.toFixed(2));
  return `${fixed.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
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
