import type { EvaluationClassRef, EvaluationInfo } from '@/services/evaluation/evaluationComparisonApi';
import { formatTurmasFromRefs } from '@/utils/evolution/formatTurmasAgrupadas';

export type EvaluationScopeLike = Pick<
  EvaluationInfo,
  'grade_name' | 'grade_names' | 'classes' | 'title' | 'application_date' | 'created_at' | 'order'
>;

export function formatEvaluationGradeNames(
  evaluation: Pick<EvaluationScopeLike, 'grade_name' | 'grade_names'>
): string {
  const fromList = (evaluation.grade_names ?? []).map((n) => n.trim()).filter(Boolean);
  if (fromList.length > 0) return fromList.join(', ');
  const single = evaluation.grade_name?.trim();
  return single ?? '';
}

export function formatEvaluationClassNames(
  evaluation: Pick<EvaluationScopeLike, 'classes'>
): string {
  return formatTurmasFromRefs(
    (evaluation.classes ?? []).map((c: EvaluationClassRef) => ({
      id: c.id,
      name: c.name,
    }))
  );
}

export type EvaluationClassWithTeachers = {
  id: string;
  name: string;
  teachers: string[];
};

/** True quando o backend enviou `professores` em ao menos uma turma (campo ausente em backends antigos). */
export function hasEvaluationTeacherInfo(evaluation: Pick<EvaluationScopeLike, 'classes'>): boolean {
  return (evaluation.classes ?? []).some((c) => Array.isArray(c.professores));
}

/** Turmas (sem repetir class_id) com os nomes dos professores atuais de cada uma. */
export function listEvaluationClassesWithTeachers(
  evaluation: Pick<EvaluationScopeLike, 'classes'>
): EvaluationClassWithTeachers[] {
  const seen = new Set<string>();
  const result: EvaluationClassWithTeachers[] = [];
  for (const c of evaluation.classes ?? []) {
    const name = c.name?.trim();
    if (!name) continue;
    const id = c.id?.trim() ?? '';
    if (id) {
      const key = id.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const teachers = (c.professores ?? [])
      .map((p) => p.name?.trim())
      .filter((n): n is string => Boolean(n));
    result.push({ id, name, teachers });
  }
  return result;
}

/** "5º Ano A — Prof.: Ana Souza, Carlos Lima" ou "5º Ano A — sem professor vinculado". */
export function formatClassWithTeachersLine(item: EvaluationClassWithTeachers): string {
  return item.teachers.length > 0
    ? `${item.name} — Prof.: ${item.teachers.join(', ')}`
    : `${item.name} — sem professor vinculado`;
}

/** Uma linha por turma. Vazio quando não há informação de professores (usar o formato agrupado). */
export function formatEvaluationClassLinesWithTeachers(
  evaluation: Pick<EvaluationScopeLike, 'classes'>
): string[] {
  if (!hasEvaluationTeacherInfo(evaluation)) return [];
  return listEvaluationClassesWithTeachers(evaluation).map(formatClassWithTeachersLine);
}

export function formatEvaluationScopeDate(dateString?: string | null): string {
  if (dateString == null || String(dateString).trim() === '') return '';
  try {
    const d = new Date(String(dateString).trim());
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR');
  } catch {
    return '';
  }
}

export function sortEvaluationsByOrder<T extends { order?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
