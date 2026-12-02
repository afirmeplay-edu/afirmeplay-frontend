import type {
  ComparisonResponse,
  EvaluationTeacherRef,
  EvolutionGroupCard,
  EvolutionGroupGradeByRecorte,
  EvolutionGroupsResponse,
} from '@/services/evaluation/evaluationComparisonApi';

export function sortGradeByRecorte(
  rows: EvolutionGroupGradeByRecorte[]
): EvolutionGroupGradeByRecorte[] {
  return [...rows].sort((a, b) => {
    if (a.is_geral !== b.is_geral) return a.is_geral ? 1 : -1;
    return a.recorte.localeCompare(b.recorte, 'pt-BR', { sensitivity: 'base' });
  });
}

/** Colunas = pontos da comparação (ordem), sem evaluation_title de disciplinas. */
export function buildGroupEvaluationColumns(
  group: Pick<EvolutionGroupCard, 'points'>,
  fallbackEvaluations?: EvolutionGroupsResponse['evaluations'],
  columnPrefix = 'Avaliação'
): Array<{ order: number; id: string; title: string }> {
  if (group.points?.length) {
    return [...group.points]
      .sort((a, b) => a.order - b.order)
      .map((point) => ({
        order: point.order,
        id: point.evaluation_id,
        title: `${columnPrefix} ${point.order}`,
      }));
  }
  return [...(fallbackEvaluations ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((evaluation) => ({
      order: evaluation.order,
      id: evaluation.id,
      title: `${columnPrefix} ${evaluation.order}`,
    }));
}

export function buildVariationHeaders(
  orders: number[]
): Array<{ from: number; to: number; label: string }> {
  if (orders.length < 2) return [];
  return orders.slice(0, -1).map((from, index) => {
    const to = orders[index + 1];
    return {
      from,
      to,
      label: orders.length === 2 ? 'Variação' : `Variação ${from}→${to}`,
    };
  });
}

/** Média simples das notas disponíveis no recorte (ignora null). */
export function averageRecorteGrades(grades: Array<number | null | undefined>): number | null {
  const values = grades.filter((value): value is number => value != null && !Number.isNaN(Number(value)));
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + Number(value), 0) / values.length;
}

/** Junta professores únicos por id (ou nome, se não houver id). */
export function mergeTeachers(
  ...lists: Array<EvaluationTeacherRef[] | null | undefined>
): EvaluationTeacherRef[] {
  const seen = new Set<string>();
  const result: EvaluationTeacherRef[] = [];
  for (const list of lists) {
    for (const teacher of list ?? []) {
      const name = teacher.name?.trim();
      if (!name) continue;
      const id = teacher.id?.trim();
      const key = id ? `id:${id.toLowerCase()}` : `name:${name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ id: id || name, name });
    }
  }
  return result;
}

export function formatTeacherNames(teachers: EvaluationTeacherRef[] | null | undefined): string {
  return (teachers ?? [])
    .map((teacher) => teacher.name?.trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * Indexa professores por turma a partir da resposta de compare
 * (`evaluations[].classes[].professores`).
 */
export function buildTeachersByClassId(
  comparison: ComparisonResponse | null | undefined
): Record<string, EvaluationTeacherRef[]> {
  const map: Record<string, EvaluationTeacherRef[]> = {};
  for (const evaluation of comparison?.evaluations ?? []) {
    for (const turma of evaluation.classes ?? []) {
      const classId = turma.id?.trim();
      if (!classId || !Array.isArray(turma.professores)) continue;
      map[classId] = mergeTeachers(map[classId], turma.professores);
    }
  }
  return map;
}

export interface EvolutionSchoolTurmaGroup {
  schoolKey: string;
  schoolName: string;
  turmas: EvolutionGroupCard[];
}

/** Agrupa cards de turma por escola (ordem alfabética). */
export function groupTurmasBySchool(groups: EvolutionGroupCard[]): EvolutionSchoolTurmaGroup[] {
  const map = new Map<string, EvolutionSchoolTurmaGroup>();

  for (const group of groups) {
    const schoolName = (group.school_name ?? '').trim() || 'Escola não informada';
    const schoolKey = (group.school_id ?? '').trim() || schoolName.toLowerCase();
    const existing = map.get(schoolKey);
    if (existing) {
      existing.turmas.push(group);
    } else {
      map.set(schoolKey, { schoolKey, schoolName, turmas: [group] });
    }
  }

  const schools = Array.from(map.values()).sort((a, b) =>
    a.schoolName.localeCompare(b.schoolName, 'pt-BR', { sensitivity: 'base' })
  );

  for (const school of schools) {
    school.turmas.sort((a, b) => {
      const grade = (a.grade_name ?? '').localeCompare(b.grade_name ?? '', 'pt-BR', {
        sensitivity: 'base',
      });
      if (grade !== 0) return grade;
      return (a.name ?? '').localeCompare(b.name ?? '', 'pt-BR', { sensitivity: 'base' });
    });
  }

  return schools;
}
