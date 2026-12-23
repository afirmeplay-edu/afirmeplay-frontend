import { isResultadosAlunosFiltro } from '@/constants/resultadosAlunosFiltro';
import { api } from '@/lib/api';
import { getSelectedSchoolYear } from '@/lib/applicationCycle';

// Interfaces baseadas no retorno do backend (evaluation_comparison_service.py)
export interface EvolutionMetrics {
  value: number;
  percentage: number;
  direction: 'increase' | 'decrease' | 'stable';
}

/** Professor vinculado à turma (vínculo atual; o backend não guarda histórico). */
export interface EvaluationTeacherRef {
  id: string;
  name: string;
}

export interface EvaluationClassRef {
  id: string;
  name: string;
  /** Professores atuais da turma. `[]` quando não há vínculo; ausente em backends antigos. */
  professores?: EvaluationTeacherRef[];
}

/**
 * Média das avaliações juntas (bloco único, mesmo com 3+ avaliações).
 * - `proficiencia`: média simples da proficiência geral de cada avaliação.
 * - `nota`/`classificacao`: calculadas pelo backend a partir da proficiência média;
 *   vêm `null` quando `cursos_diferentes` é true.
 */
export interface MediaGeral {
  proficiencia: number | null;
  nota: number | null;
  classificacao: string | null;
  total_avaliacoes: number;
  cursos_diferentes: boolean;
}

export interface EvaluationScopeFields {
  grade_id?: string;
  grade_name?: string;
  grade_names?: string[];
  classes?: EvaluationClassRef[];
}

export interface EvaluationInfo extends EvaluationScopeFields {
  order: number;
  id: string;
  title: string;
  created_at?: string;
  application_date?: string;
}

export interface ComparisonEvaluationRef extends EvaluationScopeFields {
  id: string;
  title: string;
  order: number;
  created_at?: string;
  application_date?: string;
}

export interface GeneralComparison {
  average_grade: {
    evaluation_1: number;
    evaluation_2: number;
    evolution: EvolutionMetrics;
  };
  average_proficiency: {
    evaluation_1: number;
    evaluation_2: number;
    evolution: EvolutionMetrics;
  };
  total_students: {
    evaluation_1: number;
    evaluation_2: number;
  };
  classification_distribution: {
    evaluation_1: Record<string, number>;
    evaluation_2: Record<string, number>;
  };
  // Taxa de aprovação/classificação calculada pelo backend
  approval_rate?: {
    evaluation_1: number;
    evaluation_2: number;
    evolution: EvolutionMetrics;
  };
  // Evoluções por nível de classificação (calculadas pelo backend)
  classification_levels_evolution?: {
    [levelName: string]: {
      evaluation_1: number;
      evaluation_2: number;
      evolution: EvolutionMetrics;
    };
  };
}

export interface SubjectComparison {
  [subjectName: string]: {
    subject_id: string;
    average_grade: {
      evaluation_1: number;
      evaluation_2: number;
      evolution: EvolutionMetrics;
    };
    average_proficiency: {
      evaluation_1: number;
      evaluation_2: number;
      evolution: EvolutionMetrics;
    };
    total_students: {
      evaluation_1: number;
      evaluation_2: number;
    };
    classification_distribution: {
      evaluation_1: Record<string, number>;
      evaluation_2: Record<string, number>;
    };
    // Taxa de aprovação/classificação por disciplina calculada pelo backend
    approval_rate?: {
      evaluation_1: number;
      evaluation_2: number;
      evolution: EvolutionMetrics;
    };
    // Evoluções por nível de classificação por disciplina (calculadas pelo backend)
    classification_levels_evolution?: {
      [levelName: string]: {
        evaluation_1: number;
        evaluation_2: number;
        evolution: EvolutionMetrics;
      };
    };
  };
}

export interface SkillsComparison {
  [subjectName: string]: {
    [skillCode: string]: {
      code: string;
      description: string;
      evaluation_1: {
        correct_answers: number;
        total_questions: number;
        percentage: number;
      };
      evaluation_2: {
        correct_answers: number;
        total_questions: number;
        percentage: number;
      };
      evolution: EvolutionMetrics;
    };
  };
}

export interface Comparison {
  from_evaluation: ComparisonEvaluationRef;
  to_evaluation: ComparisonEvaluationRef;
  general_comparison: GeneralComparison;
  subject_comparison: SubjectComparison;
  skills_comparison: SkillsComparison;
  /** Disciplinas de só um dos pontos (pontos juntados ou séries diferentes). */
  subjects_without_comparison?: SubjectWithoutComparison[];
}

export interface SubjectWithoutComparison {
  subject_id: string;
  subject: string;
  present_in: Array<'evaluation_1' | 'evaluation_2'>;
}

export interface ParticipationSnapshot {
  total_students: number;
  participating_students: number;
  participation_rate: number;
}

export interface ComparisonParticipation {
  general?: {
    evaluation_1?: ParticipationSnapshot;
    evaluation_2?: ParticipationSnapshot;
  };
  by_school?: {
    evaluation_1?: Record<string, ParticipationSnapshot & { school_name?: string }>;
    evaluation_2?: Record<string, ParticipationSnapshot & { school_name?: string }>;
  };
}

/** Filtros hierárquicos de comparação/export (turma > serie > escola > municipio). */
export interface EvolutionCompareScopeFilters {
  estado?: string | null;
  municipio?: string | null;
  escola?: string | null;
  serie?: string | null;
  turma?: string | null;
  tipo_area?: string | null;
  alunos?: string | null;
}

export type EvolutionGroupViewBy = 'turma' | 'serie' | 'escola';

export interface EvolutionGroupPoint {
  evaluation_id: string;
  evaluation_title?: string | null;
  order: number;
  average_grade: number | null;
  average_proficiency: number | null;
  level: string | null;
  total_students: number;
  total_alunos?: number;
  alunos_participantes?: number;
  alunos_ausentes?: number;
  percentual_comparecimento?: number;
  requer_filtro_serie?: boolean;
}

export interface EvolutionGroupTransition {
  from_order: number;
  to_order: number;
  from_level: string;
  to_level: string;
  level_changed: boolean;
  proficiency_delta: number | null;
  grade_pp_delta: number | null;
}

/** Nota por avaliação dentro de um recorte (disciplina ou Geral). */
export interface EvolutionGroupRecorteValue {
  evaluation_id: string;
  order: number;
  average_grade: number | null;
}

/** Transição de nota entre pares consecutivos de um recorte. */
export interface EvolutionGroupRecorteTransition {
  from_order: number;
  to_order: number;
  /** null quando falta nota em alguma das edições do par. */
  evolution: EvolutionMetrics | null;
}

/**
 * Breakdown de notas por disciplina (+ Geral) em cada grupo de compare-groups.
 * Usado na tabela da aba Escola / Série / Turma.
 */
export interface EvolutionGroupGradeByRecorte {
  recorte: string;
  subject_id?: string | null;
  is_geral: boolean;
  values: EvolutionGroupRecorteValue[];
  transitions: EvolutionGroupRecorteTransition[];
}

export interface EvolutionGroupBySerie {
  serie_id?: string | null;
  serie_name: string;
  course_name?: string | null;
  current_level?: string | null;
  points: EvolutionGroupPoint[];
  transitions: EvolutionGroupTransition[];
  grade_by_recorte?: EvolutionGroupGradeByRecorte[];
}

export interface EvolutionGroupCard {
  id: string;
  name: string;
  school_id?: string | null;
  school_name?: string | null;
  grade_id?: string | null;
  grade_name?: string | null;
  class_id?: string | null;
  class_name?: string | null;
  /** Professores atuais da turma (visão por turma). Ausente em backends antigos. */
  professores?: EvaluationTeacherRef[];
  current_level?: string | null;
  points: EvolutionGroupPoint[];
  transitions: EvolutionGroupTransition[];
  /** Notas por disciplina (+ Geral). Ausente em backends antigos. */
  grade_by_recorte?: EvolutionGroupGradeByRecorte[];
  /** Visão escola multi-série (cartão-resposta): média da escola omitida e séries em by_serie. */
  requer_filtro_serie?: boolean;
  by_serie?: EvolutionGroupBySerie[];
}

export interface EvolutionGroupsResponse {
  view_by: EvolutionGroupViewBy | string;
  origem?: 'cartao_resposta' | 'avaliacao_online' | string;
  filtros_aplicados?: EvolutionCompareScopeFilters;
  evaluations: Array<{
    order: number;
    id: string;
    title: string;
    application_date?: string | null;
    series?: Array<{ id: string; name: string }>;
    origem?: string;
  }>;
  total_evaluations: number;
  total_groups: number;
  summary_by_level: Record<string, number>;
  requer_filtro_serie?: boolean;
  groups: EvolutionGroupCard[];
}

export interface ComparisonResponse {
  source_type?: 'cartao_resposta' | 'avaliacao_online' | string;
  nivel_granularidade?: 'municipio' | 'escola' | 'serie' | 'turma' | string;
  filtros_aplicados?: EvolutionCompareScopeFilters;
  evaluations: EvaluationInfo[];
  total_evaluations: number;
  comparisons: Comparison[];
  total_comparisons: number;
  participation?: ComparisonParticipation;
  /** Média geral das avaliações juntas. `null` se nenhuma comparação geral pôde ser calculada. */
  media_geral?: MediaGeral | null;
  /** Pontos de séries diferentes: ordem do usuário e sem comparação de habilidades. */
  series_diferentes?: boolean;
}

export interface StudentComparisonResponse {
  student: {
    id: string;
    user_id: string;
    name: string;
  };
  evaluations: EvaluationInfo[];
  total_evaluations: number;
  comparisons: Comparison[];
  total_comparisons: number;
}

// Interfaces para a nova API de filtros de comparação
export interface ComparisonFilterOptions {
  estado?: string;
  municipio?: string;
  avaliacoes?: string;
}

export interface ComparisonFilterResponse {
  filtros_aplicados: {
    avaliacoes?: string[];
    estado?: string;
    municipio?: string;
  };
  opcoes: {
    avaliacoes?: Array<{
      id: string;
      titulo: string;
    }>;
    escolas?: Array<{
      id: string;
      nome: string;
    }>;
    estados?: Array<{
      id: string;
      nome: string;
    }>;
    municipios?: Array<{
      id: string;
      nome: string;
    }>;
  };
}

export class EvaluationComparisonApiService {
  /**
   * Busca opções de filtros para comparação de avaliações
   * @param params Parâmetros opcionais para filtrar as opções
   * @returns Opções de filtros disponíveis
   */
  static async getComparisonFilterOptions(params?: ComparisonFilterOptions): Promise<ComparisonFilterResponse> {
    try {
      // Construir query params dinamicamente
      const queryParams = new URLSearchParams();
      
      if (params?.estado) queryParams.append('estado', params.estado);
      if (params?.municipio) queryParams.append('municipio', params.municipio);
      if (params?.avaliacoes) queryParams.append('avaliacoes', params.avaliacoes);

      // Usar endpoint correto - SEMPRE o mesmo, com ou sem params
      const url = queryParams.toString() 
        ? `/evaluation-results/opcoes-filtros-comparacao?${queryParams.toString()}`
        : '/evaluation-results/opcoes-filtros-comparacao';
      
      const requestConfig = params?.municipio ? { meta: { cityId: params.municipio } } : {};
      const response = await api.get(url, requestConfig);
      return response.data;
    } catch (error) {
      console.error('Erro ao buscar opções de filtros de comparação:', error);
      throw error;
    }
  }

  /**
   * Compara múltiplas avaliações e mostra a evolução sequencial entre elas.
   * POST /test/compare — body: test_ids + filtros hierárquicos (estado, municipio, escola, serie, turma).
   */
  static async compareEvaluations(
    testIds: string[],
    scopeFilters?: EvolutionCompareScopeFilters,
    grupos?: string[][],
    nomes?: Array<string | null>
  ): Promise<ComparisonResponse> {
    try {
      if (testIds.length < 2) {
        throw new Error('Mínimo de 2 avaliações necessário para comparação');
      }

      const payload = {
        test_ids: testIds,
        ...(grupos && grupos.some((group) => group.length > 1) ? { grupos } : {}),
        ...(nomes && nomes.some((name) => name && name.trim()) ? { nomes } : {}),
        estado: scopeFilters?.estado ?? null,
        municipio: scopeFilters?.municipio ?? null,
        escola: scopeFilters?.escola ?? null,
        serie: scopeFilters?.serie ?? null,
        turma: scopeFilters?.turma ?? null,
        tipo_area: scopeFilters?.tipo_area && scopeFilters.tipo_area !== 'all' ? scopeFilters.tipo_area : null,
        ...(isResultadosAlunosFiltro(scopeFilters?.alunos) ? { alunos: scopeFilters.alunos } : {}),
        ano: getSelectedSchoolYear(),
      };

      const requestConfig = scopeFilters?.municipio
        ? { meta: { cityId: scopeFilters.municipio } }
        : {};

      const response = await api.post('/test/compare', payload, requestConfig);
      return response.data;
    } catch (error) {
      console.error('Erro ao comparar avaliações:', error);
      throw error;
    }
  }

  /**
   * Evolução por grupos (turma / série / escola) ao longo das avaliações.
   * POST /test/compare-groups
   */
  static async compareEvaluationsByGroups(
    testIds: string[],
    viewBy: EvolutionGroupViewBy,
    scopeFilters?: EvolutionCompareScopeFilters,
    grupos?: string[][]
  ): Promise<EvolutionGroupsResponse> {
    if (testIds.length < 2) {
      throw new Error('Mínimo de 2 avaliações necessário para comparação');
    }

    const payload = {
      test_ids: testIds,
      ...(grupos && grupos.some((group) => group.length > 1) ? { grupos } : {}),
      visualizar_por: viewBy,
      estado: scopeFilters?.estado ?? null,
      municipio: scopeFilters?.municipio ?? null,
      escola: scopeFilters?.escola ?? null,
      serie: scopeFilters?.serie ?? null,
      turma: scopeFilters?.turma ?? null,
      tipo_area: scopeFilters?.tipo_area && scopeFilters.tipo_area !== 'all' ? scopeFilters.tipo_area : null,
      ...(isResultadosAlunosFiltro(scopeFilters?.alunos) ? { alunos: scopeFilters.alunos } : {}),
      ano: getSelectedSchoolYear(),
    };

    const requestConfig = scopeFilters?.municipio
      ? { meta: { cityId: scopeFilters.municipio } }
      : {};

    const response = await api.post('/test/compare-groups', payload, requestConfig);
    return response.data;
  }

  /**
   * Compara múltiplas avaliações específicas de um aluno
   * @param studentId ID do aluno (pode ser user_id ou student_id)
   * @param testIds Array de IDs das avaliações (mínimo 2)
   * @returns Dados de comparação do aluno entre as avaliações
   */
  static async compareStudentEvaluations(
    studentId: string, 
    testIds: string[]
  ): Promise<StudentComparisonResponse> {
    try {
      if (testIds.length < 2) {
        throw new Error('Mínimo de 2 avaliações necessário para comparação');
      }

      const response = await api.post(`/student/${studentId}/compare`, {
        test_ids: testIds
      });

      return response.data;
    } catch (error) {
      console.error('Erro ao comparar avaliações do aluno:', error);
      throw error;
    }
  }

  /**
   * Valida se as avaliações podem ser comparadas
   * @param testIds Array de IDs das avaliações
   * @returns true se pode comparar, false caso contrário
   */
  static validateComparison(testIds: string[]): { valid: boolean; message?: string } {
    if (testIds.length < 2) {
      return { valid: false, message: 'Selecione pelo menos 2 avaliações para comparar' };
    }

    if (testIds.length > 10) {
      return { valid: false, message: 'Máximo de 10 avaliações por comparação' };
    }

    return { valid: true };
  }
}
