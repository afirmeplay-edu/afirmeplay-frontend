export const SKILL_MATRIZES = ["BNCC", "SAEB", "CAED", "SAEB/BNCC", "SAVEAL"] as const;

export type SkillMatriz = (typeof SKILL_MATRIZES)[number];

/** Valor do select que não envia `matriz` na query. */
export const SKILL_MATRIZ_ALL = "todos";

export function isSkillMatrizAll(value: string | null | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return !normalized || normalized === "todos" || normalized === "todas";
}

export function buildSkillsListParams(filters: {
  subjectId?: string | null;
  gradeId?: string | null;
  matriz?: string | null;
}): Record<string, string> {
  const params: Record<string, string> = {};
  const subjectId = filters.subjectId?.trim();
  const gradeId = filters.gradeId?.trim();
  const matriz = filters.matriz?.trim();

  if (subjectId && subjectId !== "all") params.subject_id = subjectId;
  if (gradeId && gradeId !== "all") params.grade_id = gradeId;
  if (matriz && !isSkillMatrizAll(matriz)) params.matriz = matriz;

  return params;
}
