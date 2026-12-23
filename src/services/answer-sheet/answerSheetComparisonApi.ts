import { api } from '@/lib/api';
import { getSelectedSchoolYear } from '@/lib/applicationCycle';
import { isResultadosAlunosFiltro } from '@/constants/resultadosAlunosFiltro';
import type {
  ComparisonResponse,
  EvolutionCompareScopeFilters,
  EvolutionGroupsResponse,
  EvolutionGroupViewBy,
  StudentComparisonResponse,
} from '@/services/evaluation/evaluationComparisonApi';
import type {
  EvolucaoAlunoItem,
  EvolucaoAlunosFiltersEcho,
  EvolucaoAlunosPagination,
  EvolucaoAlunosResponse,
} from '@/services/evaluation/evaluationResultsApi';
import { resolveEvolucaoAlunosPagination } from '@/services/evaluation/evaluationResultsApi';

/** Parâmetros para GET /answer-sheets/evolucao/opcoes-filtros */
export interface AnswerSheetEvolucaoOpcoesFiltrosParams {
  estado?: string;
  municipio?: string;
  escola?: string;
  serie?: string;
  tipo_area?: string;
}

/** Resposta de GET /answer-sheets/evolucao/opcoes-filtros (mesmo shape do online) */
export interface AnswerSheetEvolucaoOpcoesFiltrosResponse {
  estados?: Array<{ id: string; nome?: string; name?: string }>;
  municipios?: Array<{ id: string; nome?: string; name?: string }>;
  escolas?: Array<{ id: string; nome?: string; name?: string }>;
  series?: Array<{ id: string; nome?: string; name?: string }>;
  turmas?: Array<{ id: string; nome?: string; name?: string; shift?: string }>;
}

export interface AnswerSheetEvolucaoGabaritosFilters {
  estado: string;
  municipio: string;
  escola?: string;
  serie?: string;
  turma?: string;
  nome?: string;
  data_inicio?: string;
  data_fim?: string;
  tipo_area?: string;
}

export interface AnswerSheetEvolucaoGabaritoItem {
  id: string;
  titulo: string;
  data?: string | null;
  data_iso?: string | null;
  origem?: 'cartao_resposta' | string;
  disciplinas?: Array<{ id: string; nome: string }>;
  series?: Array<{ id: string; name: string }>;
  multi_serie?: boolean;
  etapas?: string[];
  turmas?: Array<{
    id: string;
    nome: string;
    serie_id?: string | null;
    serie?: string | null;
    escola_id?: string | null;
    escola?: string | null;
  }>;
  total_turmas?: number;
}

export interface AnswerSheetEvolucaoGabaritosResponse {
  source_type?: 'cartao_resposta';
  gabaritos?: AnswerSheetEvolucaoGabaritoItem[];
  total?: number;
}

export interface AnswerSheetEvolutionExportPayload extends EvolutionCompareScopeFilters {
  gabarito_ids: string[];
  /** @deprecated Preferir `estado` (mesmo contrato do compare). */
  municipality?: string;
  /** @deprecated Preferir `municipio`. */
  state?: string;
  department?: string;
}

/** Parâmetros para GET /answer-sheets/evolucao/alunos */
export interface AnswerSheetEvolucaoAlunosParams {
  estado: string;
  municipio: string;
  escola?: string;
  serie?: string;
  turma?: string;
  page?: number;
  per_page?: number;
  nome_aluno?: string;
  data_inicio?: string;
  data_fim?: string;
}

export type {
  EvolucaoAlunoEvaluationResult as AnswerSheetEvolucaoAlunoEvaluationResult,
  EvolucaoAlunoEvaluation as AnswerSheetEvolucaoAlunoEvaluation,
  EvolucaoAlunoEvolutionMetrics as AnswerSheetEvolucaoAlunoEvolutionMetrics,
  EvolucaoAlunoComparison as AnswerSheetEvolucaoAlunoComparison,
  EvolucaoAlunoItem as AnswerSheetEvolucaoAlunoItem,
  EvolucaoAlunosFiltersEcho as AnswerSheetEvolucaoAlunosFiltersEcho,
  EvolucaoAlunosPagination as AnswerSheetEvolucaoAlunosPagination,
} from '@/services/evaluation/evaluationResultsApi';

/** Resposta de GET /answer-sheets/evolucao/alunos */
export interface AnswerSheetEvolucaoAlunosResponse extends EvolucaoAlunosResponse {
  source_type?: 'cartao_resposta' | string;
  filters?: EvolucaoAlunosFiltersEcho;
  pagination?: EvolucaoAlunosPagination;
  students?: EvolucaoAlunoItem[];
}

export { resolveEvolucaoAlunosPagination };

export class AnswerSheetComparisonApiService {
  /**
   * Opções geo para Evolução cartão-resposta.
   * GET /answer-sheets/evolucao/opcoes-filtros
   */
  static async getEvolucaoOpcoesFiltros(
    params: AnswerSheetEvolucaoOpcoesFiltrosParams = {}
  ): Promise<AnswerSheetEvolucaoOpcoesFiltrosResponse> {
    const search = new URLSearchParams();
    if (params.estado) search.set('estado', params.estado);
    if (params.municipio) search.set('municipio', params.municipio);
    if (params.escola) search.set('escola', params.escola);
    if (params.serie) search.set('serie', params.serie);
    if (params.tipo_area && params.tipo_area !== 'all') search.set('tipo_area', params.tipo_area);
    search.set('ano', String(getSelectedSchoolYear()));
    const query = search.toString();
    const url = `/answer-sheets/evolucao/opcoes-filtros${query ? `?${query}` : ''}`;
    const requestConfig = params.municipio ? { meta: { cityId: params.municipio } } : {};
    const response = await api.get<AnswerSheetEvolucaoOpcoesFiltrosResponse>(url, requestConfig);
    return response.data ?? {};
  }

  /**
   * Lista alunos com evolução individual (cartão-resposta).
   * GET /answer-sheets/evolucao/alunos
   */
  static async getEvolucaoAlunos(
    filters: AnswerSheetEvolucaoAlunosParams
  ): Promise<AnswerSheetEvolucaoAlunosResponse> {
    const params = new URLSearchParams({
      estado: filters.estado,
      municipio: filters.municipio,
      page: String(filters.page ?? 1),
      per_page: String(filters.per_page ?? 50),
    });
    if (filters.escola && filters.escola !== 'all') params.set('escola', filters.escola);
    if (filters.serie && filters.serie !== 'all') params.set('serie', filters.serie);
    if (filters.turma && filters.turma !== 'all') params.set('turma', filters.turma);
    if (filters.nome_aluno?.trim()) params.set('nome_aluno', filters.nome_aluno.trim());
    if (filters.data_inicio) params.set('data_inicio', filters.data_inicio);
    if (filters.data_fim) params.set('data_fim', filters.data_fim);
    params.set('ano', String(getSelectedSchoolYear()));

    const requestConfig = { meta: { cityId: filters.municipio } };
    const response = await api.get<AnswerSheetEvolucaoAlunosResponse>(
      `/answer-sheets/evolucao/alunos?${params.toString()}`,
      requestConfig
    );
    return response.data ?? { students: [], source_type: 'cartao_resposta' };
  }

  /**
   * Lista gabaritos comparáveis para Evolução.
   * GET /answer-sheets/evolucao/gabaritos
   */
  static async getEvolucaoGabaritos(
    filters: AnswerSheetEvolucaoGabaritosFilters
  ): Promise<AnswerSheetEvolucaoGabaritosResponse> {
    const params = new URLSearchParams({
      estado: filters.estado,
      municipio: filters.municipio,
    });
    if (filters.escola && filters.escola !== 'all') params.set('escola', filters.escola);
    if (filters.tipo_area && filters.tipo_area !== 'all') params.set('tipo_area', filters.tipo_area);
    if (filters.serie && filters.serie !== 'all') params.set('serie', filters.serie);
    if (filters.turma && filters.turma !== 'all') params.set('turma', filters.turma);
    if (filters.nome?.trim()) params.set('nome', filters.nome.trim());
    if (filters.data_inicio) params.set('data_inicio', filters.data_inicio);
    if (filters.data_fim) params.set('data_fim', filters.data_fim);
    params.set('ano', String(getSelectedSchoolYear()));

    const requestConfig = { meta: { cityId: filters.municipio } };
    const response = await api.get<AnswerSheetEvolucaoGabaritosResponse>(
      `/answer-sheets/evolucao/gabaritos?${params.toString()}`,
      requestConfig
    );
    return response.data ?? { gabaritos: [], total: 0 };
  }

  /**
   * POST /answer-sheets/compare — body: gabarito_ids + filtros hierárquicos.
   * Sem escola/serie/turma → média hierárquica municipal.
   */
  static async compareAnswerSheets(
    gabaritoIds: string[],
    scopeFilters?: EvolutionCompareScopeFilters
  ): Promise<ComparisonResponse> {
    if (gabaritoIds.length < 2) {
      throw new Error('Mínimo de 2 gabaritos necessário para comparação');
    }

    const municipio = scopeFilters?.municipio ?? null;
    const requestConfig = municipio ? { meta: { cityId: municipio } } : {};
    const response = await api.post<ComparisonResponse>(
      '/answer-sheets/compare',
      {
        gabarito_ids: gabaritoIds,
        estado: scopeFilters?.estado ?? null,
        municipio,
        escola: scopeFilters?.escola ?? null,
        serie: scopeFilters?.serie ?? null,
        turma: scopeFilters?.turma ?? null,
        tipo_area:
          scopeFilters?.tipo_area && scopeFilters.tipo_area !== 'all' ? scopeFilters.tipo_area : null,
      },
      requestConfig
    );
    return response.data;
  }

  /**
   * POST /answer-sheets/compare-groups — evolução por grupos (turma / série / escola).
   * Mesmo contrato de POST /test/compare-groups, com suporte a by_serie na visão escola.
   */
  static async compareAnswerSheetsByGroups(
    gabaritoIds: string[],
    viewBy: EvolutionGroupViewBy,
    scopeFilters?: EvolutionCompareScopeFilters
  ): Promise<EvolutionGroupsResponse> {
    if (gabaritoIds.length < 2) {
      throw new Error('Mínimo de 2 gabaritos necessário para comparação');
    }

    const municipio = scopeFilters?.municipio ?? null;
    const payload = {
      gabarito_ids: gabaritoIds,
      visualizar_por: viewBy,
      estado: scopeFilters?.estado ?? null,
      municipio,
      escola: scopeFilters?.escola ?? null,
      serie: scopeFilters?.serie ?? null,
      turma: scopeFilters?.turma ?? null,
      tipo_area:
        scopeFilters?.tipo_area && scopeFilters.tipo_area !== 'all' ? scopeFilters.tipo_area : null,
      ...(isResultadosAlunosFiltro(scopeFilters?.alunos) ? { alunos: scopeFilters.alunos } : {}),
    };
    const requestConfig = municipio ? { meta: { cityId: municipio } } : {};
    const response = await api.post<EvolutionGroupsResponse>(
      '/answer-sheets/compare-groups',
      payload,
      requestConfig
    );
    return response.data;
  }

  /**
   * POST /answer-sheets/compare-groups/export-excel — Excel por grupos (cartão-resposta).
   */
  static async exportAnswerSheetsGroupsExcel(
    gabaritoIds: string[],
    viewBy: EvolutionGroupViewBy,
    scopeFilters?: EvolutionCompareScopeFilters,
    extra?: { municipality?: string; state?: string; department?: string }
  ): Promise<{ data: Blob; headers: Record<string, string> }> {
    if (gabaritoIds.length < 2) {
      throw new Error('Mínimo de 2 gabaritos necessário para exportação');
    }

    const municipio = scopeFilters?.municipio ?? null;
    const payload = {
      gabarito_ids: gabaritoIds,
      visualizar_por: viewBy,
      estado: scopeFilters?.estado ?? null,
      municipio,
      escola: scopeFilters?.escola ?? null,
      serie: scopeFilters?.serie ?? null,
      turma: scopeFilters?.turma ?? null,
      tipo_area:
        scopeFilters?.tipo_area && scopeFilters.tipo_area !== 'all' ? scopeFilters.tipo_area : null,
      ...(isResultadosAlunosFiltro(scopeFilters?.alunos) ? { alunos: scopeFilters.alunos } : {}),
      ...(extra?.municipality ? { municipality: extra.municipality } : {}),
      ...(extra?.state ? { state: extra.state } : {}),
      ...(extra?.department ? { department: extra.department } : {}),
    };
    const requestConfig = {
      responseType: 'blob' as const,
      ...(municipio ? { meta: { cityId: municipio } } : {}),
    };
    const response = await api.post('/answer-sheets/compare-groups/export-excel', payload, requestConfig);
    return { data: response.data, headers: response.headers as Record<string, string> };
  }

  static async exportEvolutionExcel(
    payload: AnswerSheetEvolutionExportPayload,
    cityId?: string
  ): Promise<{ data: Blob; headers: Record<string, string> }> {
    const municipio = payload.municipio ?? cityId ?? null;
    const body = {
      gabarito_ids: payload.gabarito_ids,
      estado: payload.estado ?? payload.state ?? null,
      municipio,
      escola: payload.escola ?? null,
      serie: payload.serie ?? null,
      turma: payload.turma ?? null,
    };
    const requestConfig = {
      responseType: 'blob' as const,
      ...(municipio ? { meta: { cityId: municipio } } : {}),
    };
    const response = await api.post('/answer-sheets/evolution/export-excel', body, requestConfig);
    return { data: response.data, headers: response.headers as Record<string, string> };
  }

  static async compareStudentAnswerSheets(
    studentId: string,
    gabaritoIds: string[],
    cityId?: string
  ): Promise<StudentComparisonResponse> {
    if (gabaritoIds.length < 2) {
      throw new Error('Mínimo de 2 gabaritos necessário para comparação');
    }

    const requestConfig = cityId ? { meta: { cityId } } : {};
    const response = await api.post<StudentComparisonResponse>(
      `/answer-sheets/student/${studentId}/compare`,
      { gabarito_ids: gabaritoIds },
      requestConfig
    );
    return response.data;
  }

  static async compareLoggedStudentAnswerSheets(
    studentId: string,
    gabaritoIds: string[],
    cityId?: string
  ): Promise<StudentComparisonResponse> {
    if (gabaritoIds.length < 2) {
      throw new Error('Mínimo de 2 gabaritos necessário para comparação');
    }

    const requestConfig = cityId ? { meta: { cityId } } : {};
    const response = await api.post<StudentComparisonResponse>(
      '/answer-sheets/student/compare',
      { student_id: studentId, gabarito_ids: gabaritoIds },
      requestConfig
    );
    return response.data;
  }
}
