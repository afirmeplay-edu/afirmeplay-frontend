import type { FormationCertificateEvent, FormationDesign } from '@/types/formation-certificates';

/**
 * Modelo temporário enviado pela SEMED de Limoeiro de Anadia.
 * A escolha do design fica no campo `subtitle` já existente, com um marcador
 * interno, para não exigir coluna nova nem migração. Remova este módulo e os
 * pontos que o importam quando o modelo deixar de ser usado.
 */
export const SEMED_LIMOEIRO_DESIGN: FormationDesign = 'semed-limoeiro';

/**
 * Texto oficial do SEMED (antes e depois desta demanda): já usa {formador} e {ano}.
 * Não tem {publico} — “Professores e formadores” fica fixo na frase.
 * Antes, o save forçava exatamente esta string em certificateText.
 */
export const SEMED_OFFICIAL_TEXT =
  'participou das Formações Continuadas para Professores e formadores da Secretaria Municipal de Educação (SEMED), ministradas por {formador}, realizadas no ano de {ano}';

/** Mesma substituição de variáveis do modelo do sistema. */
export function fillFormationTokens(
  text: string,
  event: Pick<FormationCertificateEvent, 'audience' | 'trainer' | 'year'>
): string {
  return text
    .replaceAll('{publico}', event.audience || '')
    .replaceAll('{formador}', event.trainer || '')
    .replaceAll('{ano}', event.year || '');
}

/**
 * Normaliza o texto salvo do SEMED sem gravar no banco:
 * vazio/nulo → padrão com variáveis; texto oficial antigo (já com tokens) → padrão.
 */
export function normalizeSemedCertificateText(saved?: string | null): string {
  const trimmed = (saved ?? '').trim();
  if (!trimmed || trimmed === SEMED_OFFICIAL_TEXT) {
    return SEMED_OFFICIAL_TEXT;
  }
  return trimmed;
}

const MARKER_RE = /^\[\[afirme-design:([a-z0-9-]+)(?:;intro=(0|1))?\]\]\n?/;

export function semedArtworkUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}certificates/semed-limoeiro-anadia.jpg`;
}

export function isLimoeiroDeAnadiaName(name?: string | null, state?: string | null): boolean {
  return isLimoeiroDeAnadiaCity({ name, state });
}

/** Nome oficial, nome curto "Limoeiro" em AL, ou slug do subdomínio. */
export function isLimoeiroDeAnadiaCity(parts: {
  name?: string | null;
  state?: string | null;
  slug?: string | null;
}): boolean {
  const name = fold(parts.name || '');
  const slug = fold(parts.slug || '').replace(/[^a-z0-9]/g, '');
  const state = fold(parts.state || '');
  const otherState = Boolean(state) && state !== 'al' && !state.includes('alagoas');

  const explicit =
    (name.includes('limoeiro') && name.includes('anadia')) ||
    (slug.includes('limoeiro') && slug.includes('anadia'));
  if (explicit) return !otherState;

  const shortSlug = slug.includes('limoeiro') && !slug.includes('norte');
  if (shortSlug) return !otherState;

  const shortName = name.includes('limoeiro') && !name.includes('norte') && !name.includes('anadia');
  return shortName && (state === 'al' || state.includes('alagoas'));
}

export function unpackFormationSubtitle(subtitle?: string | null): {
  design: FormationDesign;
  subtitle: string;
  showIntro: boolean;
} {
  const raw = subtitle ?? '';
  const match = raw.match(MARKER_RE);
  if (!match) {
    return { design: 'system', subtitle: raw, showIntro: true };
  }
  const design = match[1] === SEMED_LIMOEIRO_DESIGN ? SEMED_LIMOEIRO_DESIGN : 'system';
  return {
    design,
    subtitle: raw.slice(match[0].length),
    showIntro: match[2] !== '0',
  };
}

export function packFormationSubtitle(input: {
  design: FormationDesign;
  subtitle: string;
  showIntro: boolean;
}): string | null {
  const clean = input.subtitle.replace(MARKER_RE, '').trim();
  if (input.design !== SEMED_LIMOEIRO_DESIGN) {
    return clean || null;
  }
  const marker = `[[afirme-design:${SEMED_LIMOEIRO_DESIGN};intro=${input.showIntro ? '1' : '0'}]]`;
  return clean ? `${marker}\n${clean}` : marker;
}

export function resolveFormationPresentation(event: Pick<
  FormationCertificateEvent,
  'subtitle' | 'design' | 'showCertificationIntro'
>): { design: FormationDesign; subtitle: string; showIntro: boolean } {
  const unpacked = unpackFormationSubtitle(event.subtitle);
  const design =
    event.design === SEMED_LIMOEIRO_DESIGN || unpacked.design === SEMED_LIMOEIRO_DESIGN
      ? SEMED_LIMOEIRO_DESIGN
      : 'system';
  return {
    design,
    subtitle: unpacked.subtitle,
    showIntro: event.showCertificationIntro ?? unpacked.showIntro,
  };
}

export function formatFormationHours(total: number): string {
  const rounded = Math.round(total * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function semedBackHeading(event: Pick<
  FormationCertificateEvent,
  'subtitle' | 'audience' | 'design' | 'showCertificationIntro'
>): string {
  const custom = resolveFormationPresentation(event).subtitle.trim();
  if (custom) return custom;
  const audience = (event.audience || 'Professores e formadores').trim();
  return `PARA ${audience.toUpperCase()}`;
}

/** Texto da frente do SEMED com tokens; formador/ano vazios viram traços como hoje. */
export function semedBodyText(
  event: Pick<FormationCertificateEvent, 'certificateText' | 'audience' | 'trainer' | 'year'>
): string {
  const template = normalizeSemedCertificateText(event.certificateText);
  return fillFormationTokens(template, {
    audience: event.audience || '',
    trainer: (event.trainer || '').trim() || '_______________',
    year: (event.year || '').trim() || '______',
  });
}

function fold(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
