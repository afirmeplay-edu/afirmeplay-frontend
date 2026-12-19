import { api } from "@/lib/api";

export const SKILL_MATRIZES = ["BNCC", "SAEB", "CAED", "SAEB/BNCC", "SAVEAL"] as const;

export type SkillMatrizName = (typeof SKILL_MATRIZES)[number];

/** Valor do select que não envia filtro de matriz. */
export const SKILL_MATRIZ_ALL = "todos";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SkillMatrizOption {
  id: string;
  name: string;
  system: boolean;
}

export interface SkillMatrizRef {
  id: string;
  name: string;
}

export function isSkillMatrizAll(value: string | null | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return !normalized || normalized === "todos" || normalized === "todas" || normalized === "all";
}

export function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_RE.test(value.trim()));
}

export function fallbackSkillMatrizes(): SkillMatrizOption[] {
  return SKILL_MATRIZES.map((name) => ({ id: name, name, system: true }));
}

export async function fetchSkillMatrizes(): Promise<SkillMatrizOption[]> {
  const response = await api.get("/matrizes");
  if (!Array.isArray(response.data)) return [];
  return response.data
    .map((item: { id?: string; name?: string; system?: boolean }) => ({
      id: String(item.id ?? ""),
      name: String(item.name ?? "").trim(),
      system: Boolean(item.system),
    }))
    .filter((item: SkillMatrizOption) => item.id && item.name);
}

export function readSkillMatrizes(skill: {
  matrizes?: Array<{ id?: string; name?: string }> | null;
  matriz_ids?: string[] | null;
  matriz?: string | null;
}): SkillMatrizRef[] {
  if (Array.isArray(skill.matrizes) && skill.matrizes.length > 0) {
    return skill.matrizes
      .map((item) => ({
        id: String(item.id ?? item.name ?? ""),
        name: String(item.name ?? "").trim(),
      }))
      .filter((item) => item.id && item.name);
  }
  if (skill.matriz?.trim()) {
    return [{ id: skill.matriz.trim(), name: skill.matriz.trim() }];
  }
  return [];
}

export function buildSkillsListParams(filters: {
  subjectId?: string | null;
  gradeId?: string | null;
  matriz?: string | null;
  matrizId?: string | null;
}): Record<string, string> {
  const params: Record<string, string> = {};
  const subjectId = filters.subjectId?.trim();
  const gradeId = filters.gradeId?.trim();
  const matrizId = filters.matrizId?.trim();
  const matriz = filters.matriz?.trim();

  if (subjectId && subjectId !== "all") params.subject_id = subjectId;
  if (gradeId && gradeId !== "all") params.grade_id = gradeId;

  const selected = matrizId || matriz;
  if (selected && !isSkillMatrizAll(selected)) {
    if (isUuid(selected)) params.matriz_id = selected;
    else params.matriz = selected;
  }

  return params;
}
