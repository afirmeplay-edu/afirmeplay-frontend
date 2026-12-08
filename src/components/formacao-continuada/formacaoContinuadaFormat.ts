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
