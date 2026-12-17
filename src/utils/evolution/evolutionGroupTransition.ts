/** Campos usados pela regra de exibição (compatível com EvolutionGroupTransition). */
export interface DisplayedGroupTransition {
  from_order: number;
  to_order: number;
  from_level: string;
  to_level: string;
  level_changed: boolean;
  proficiency_delta: number | null;
  grade_pp_delta: number | null;
}

/**
 * Mesma regra da tela (GroupTimelineAndTransition):
 * última transição com mudança de nível OU variação de nota.
 * O texto "Básico → Adequado" só aparece se essa transição tiver level_changed.
 */
export function pickDisplayedGroupTransition(
  transitions: DisplayedGroupTransition[] | null | undefined
): DisplayedGroupTransition | undefined {
  return [...(transitions || [])]
    .reverse()
    .find((transition) => transition.level_changed || transition.grade_pp_delta != null);
}

/** Rótulo "from → to" quando a tela também mostraria o badge de mudança de nível. */
export function getDisplayedLevelChangeLabel(
  transitions: DisplayedGroupTransition[] | null | undefined
): string | null {
  const transition = pickDisplayedGroupTransition(transitions);
  if (!transition?.level_changed) return null;
  return `${transition.from_level} → ${transition.to_level}`;
}
