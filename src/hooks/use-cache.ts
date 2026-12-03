import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { api } from '@/lib/api';
import { DashboardApiService } from '@/services/dashboardApi';
import type {
  AdminDashboard,
  DiretorDashboard,
  ProfessorDashboard,
} from '@/types/dashboard';

// Configurações de cache
const CACHE_CONFIG = {
  evaluations: { ttl: 5 * 60 * 1000 }, // 5 minutos
  stats: { ttl: 2 * 60 * 1000 }, // 2 minutos
  questions: { ttl: 10 * 60 * 1000 }, // 10 minutos
  subjects: { ttl: 30 * 60 * 1000 }, // 30 minutos
  schools: { ttl: 30 * 60 * 1000 }, // 30 minutos
  default: { ttl: 5 * 60 * 1000 } // 5 minutos
};

interface CacheItem<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface CacheHookOptions {
  enabled?: boolean;
  staleTime?: number;
  cacheKey?: string;
  onError?: (error: Error | unknown) => void;
  skipInitialFetch?: boolean; // ✅ NOVO: Pular fetch inicial
}

// Cache global em memória
const cache = new Map<string, CacheItem<unknown>>();

// Utilitário para gerar chave de cache
const generateCacheKey = (url: string, params?: Record<string, unknown>): string => {
  const paramString = params ? JSON.stringify(params) : '';
  return `${url}${paramString}`;
};

// Verificar se o cache está válido
const isCacheValid = (cacheItem: CacheItem<unknown>): boolean => {
  return Date.now() - cacheItem.timestamp < cacheItem.ttl;
};

// Determinar TTL baseado na URL
const getTTL = (url: string): number => {
  if (url.includes('stats')) return CACHE_CONFIG.stats.ttl;
  if (url.includes('evaluations') || url.includes('test')) return CACHE_CONFIG.evaluations.ttl;
  if (url.includes('questions')) return CACHE_CONFIG.questions.ttl;
  if (url.includes('subjects')) return CACHE_CONFIG.subjects.ttl;
  if (url.includes('schools')) return CACHE_CONFIG.schools.ttl;
  return CACHE_CONFIG.default.ttl;
};

// Hook principal de cache
export function useCache<T>(
  url: string,
  options: CacheHookOptions = {}
) {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  const {
    enabled = true,
    staleTime = 0,
    cacheKey: customCacheKey,
    onError,
    skipInitialFetch = false // ✅ NOVO: Por padrão, fazer fetch inicial
  } = options;

  // Função para fazer fetch dos dados
  const fetchData = useCallback(async (params?: Record<string, unknown>, forceRefresh = false) => {
    if (!enabled) return;

    const cacheKey = customCacheKey || generateCacheKey(url, params);
    const cachedItem = cache.get(cacheKey);

    // Se há cache válido e não é refresh forçado, usar cache
    if (cachedItem && isCacheValid(cachedItem) && !forceRefresh) {
      setData(cachedItem.data as T);
      setIsLoading(false);
      setError(null);
      return cachedItem.data as T;
    }

    // Se há cache, mas está stale, mostrar dados stale enquanto revalida
    if (cachedItem && !forceRefresh) {
      setData(cachedItem.data as T);
      setIsValidating(true);
    } else {
      setIsLoading(true);
    }

    try {
      const response = await api.get(url, params ? { params } : undefined);
      const newData = response.data;

      // Atualizar cache
      const ttl = getTTL(url);
      cache.set(cacheKey, {
        data: newData,
        timestamp: Date.now(),
        ttl
      });

      setData(newData);
      setError(null);
      return newData;
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      setError(error);
      if (onError) onError(err);

      // Se há cache, mesmo expirado, usar em caso de erro
      if (cachedItem) {
        setData(cachedItem.data as T);
      }

      throw err;
    } finally {
      setIsLoading(false);
      setIsValidating(false);
    }
  }, [url, enabled, customCacheKey, onError]);

  // Função para invalidar cache
  const invalidateCache = useCallback((specificKey?: string) => {
    if (specificKey) {
      cache.delete(specificKey);
    } else {
      const cacheKey = customCacheKey || generateCacheKey(url);
      cache.delete(cacheKey);
    }
  }, [url, customCacheKey]);

  // Função para invalidar cache por padrão (para avaliações)
  const invalidateCacheByPattern = useCallback((pattern: string) => {
    for (const key of cache.keys()) {
      if (key.includes(pattern)) {
        cache.delete(key);
      }
    }
  }, []);

  // Função para refetch
  const refetch = useCallback((params?: Record<string, unknown>) => {
    return fetchData(params, true);
  }, [fetchData]);

  // Função para mutate (atualizar cache diretamente)
  const mutate = useCallback((newData: T, params?: Record<string, unknown>) => {
    const cacheKey = customCacheKey || generateCacheKey(url, params);
    const ttl = getTTL(url);

    cache.set(cacheKey, {
      data: newData,
      timestamp: Date.now(),
      ttl
    });

    setData(newData);
  }, [url, customCacheKey]);

  // ✅ CORREÇÃO: Fetch inicial apenas se não for pulado
  useEffect(() => {
    if (enabled && !skipInitialFetch) {
      fetchData();
    }
  }, [fetchData, enabled, skipInitialFetch]);

  return {
    data,
    isLoading,
    error,
    isValidating,
    refetch,
    mutate,
    invalidateCache,
    invalidateCacheByPattern
  };
}

// Hook específico para avaliações com paginação
export function useEvaluations(params: {
  page?: number;
  per_page?: number;
  status?: string;
  subject_id?: string;
  type?: string;
  model?: string;
  grade_id?: string;
  created_by?: string;
  sort?: string;
  order?: string;
  types?: string;
} = {}) {
  // ✅ CORREÇÃO: Usar useRef para rastrear os parâmetros anteriores (deve ser chamado antes de useCache)
  const prevParamsRef = useRef<string>('');
  
  // ✅ CORREÇÃO: Calcular paramsString de forma estável usando dependências explícitas
  // IMPORTANTE: useMemo deve ser chamado antes de useCache para manter a ordem dos hooks
  const paramsString = useMemo(() => {
    return JSON.stringify({
      page: params.page,
      per_page: params.per_page,
      status: params.status,
      subject_id: params.subject_id,
      type: params.type,
      model: params.model,
      grade_id: params.grade_id,
      created_by: params.created_by,
      sort: params.sort,
      order: params.order,
      types: params.types,
    });
  }, [
    params.page,
    params.per_page,
    params.status,
    params.subject_id,
    params.type,
    params.model,
    params.grade_id,
    params.created_by,
    params.sort,
    params.order,
    params.types,
  ]);
  
  // ✅ CORREÇÃO: Calcular cacheKey de forma estável
  const cacheKey = useMemo(() => `evaluations-${paramsString}`, [paramsString]);

  // ✅ CORREÇÃO: useCache deve ser chamado sempre na mesma posição
  const result = useCache<{
    data: Array<Record<string, unknown>>;
    pagination: {
      page: number;
      per_page: number;
      total: number;
      pages: number;
      has_next: boolean;
      has_prev: boolean;
      next_num: number | null;
      prev_num: number | null;
    };
  }>('/test/', {
    cacheKey,
    staleTime: 2 * 60 * 1000, // 2 minutos
    skipInitialFetch: true // ✅ CORREÇÃO: Pular fetch inicial do useCache, fazer manualmente com parâmetros
  });
  
  // ✅ CORREÇÃO: useEffect deve ser chamado sempre na mesma posição após useCache
  // Fazer fetch inicial e quando os parâmetros mudarem
  useEffect(() => {
    // Fazer fetch inicial (quando prevParamsRef está vazio) ou quando os parâmetros mudarem
    if (prevParamsRef.current === '' || prevParamsRef.current !== paramsString) {
      prevParamsRef.current = paramsString;
      // Usar refetch com os parâmetros corretos
      result.refetch(params as Record<string, unknown>).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramsString]);

  // ✅ MELHORADO: Função para invalidar cache de avaliações de forma mais abrangente
  const invalidateEvaluationsCache = useCallback(() => {
    result.invalidateCache();
    result.invalidateCacheByPattern('evaluations-');
    result.invalidateCacheByPattern('evaluation-stats');
    result.invalidateCacheByPattern('/evaluations/stats');
  }, [result]);

  // ✅ NOVO: Função para forçar refresh imediato
  const forceRefresh = useCallback(async () => {
    try {
      invalidateEvaluationsCache();
      await new Promise(resolve => setTimeout(resolve, 150));
      const newData = await result.refetch();
      return newData;
    } catch (error) {
      throw error;
    }
  }, [invalidateEvaluationsCache, result]);

  // ✅ NOVO: Função para invalidar cache após operações CRUD
  const invalidateAfterCRUD = useCallback(async () => {
    try {
      invalidateEvaluationsCache();
      await new Promise(resolve => setTimeout(resolve, 200));
      await result.refetch();
    } catch {
      // Silenciar erro ao invalidar cache
    }
  }, [invalidateEvaluationsCache, result]);

  // Garantir que sempre retornamos um objeto válido
  return {
    ...result,
    invalidateEvaluationsCache,
    forceRefresh,
    invalidateAfterCRUD,
    data: result.data || {
      data: [],
      pagination: {
        page: 1,
        per_page: 10,
        total: 0,
        pages: 1,
        has_next: false,
        has_prev: false,
        next_num: null,
        prev_num: null
      }
    }
  };
}

// ✅ NOVO: Hook personalizado para gerenciar atualizações de avaliações
export function useEvaluationsManager() {
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  const [isUpdating, setIsUpdating] = useState(false);

  // Função para forçar atualização de todas as instâncias de avaliações
  const forceUpdateAllEvaluations = useCallback(async () => {
    setIsUpdating(true);
    try {
      for (const key of cache.keys()) {
        if (key.includes('evaluations-') || key.includes('/test/')) {
          cache.delete(key);
        }
      }
      for (const key of cache.keys()) {
        if (key.includes('evaluation-stats') || key.includes('/evaluations/stats')) {
          cache.delete(key);
        }
      }
      setLastUpdate(Date.now());
    } catch {
      // Silenciar erro ao limpar cache
    } finally {
      setIsUpdating(false);
    }
  }, []);

  // Função para atualizar após operações CRUD
  const updateAfterCRUD = useCallback(async () => {
    setIsUpdating(true);
    try {
      await forceUpdateAllEvaluations();
      await new Promise(resolve => setTimeout(resolve, 250));
    } catch {
      // Silenciar erro
    } finally {
      setIsUpdating(false);
    }
  }, [forceUpdateAllEvaluations]);

  return {
    lastUpdate,
    isUpdating,
    forceUpdateAllEvaluations,
    updateAfterCRUD
  };
}

// Hook específico para estatísticas de avaliações (apenas AVALIACAO/SIMULADO; não contabiliza competições nem olimpíadas)
const EVALUATION_STATS_URL = '/evaluations/stats?types=AVALIACAO,SIMULADO';
export function useEvaluationStats() {
  return useCache<{
    total: number;
    this_month: number;
    total_questions: number;
    average_questions: number;
    virtual_evaluations: number;
    physical_evaluations: number;
    by_type: Record<string, number>;
    by_model: Record<string, number>;
    by_status: Record<string, number>;
    last_sync: string;
  }>(EVALUATION_STATS_URL, {
    staleTime: 60 * 1000 // 1 minuto
  });
}

// ===== NOVOS HOOKS PARA ENDPOINTS DE DASHBOARD =====

// Hook para métricas gerais do dashboard
export function useDashboardStats() {
  return useCache<{
    total_evaluations: number;
    active_evaluations: number;
    completed_evaluations: number;
    total_students: number;
    average_completion_rate: number;
    pending_evaluations: number;
    this_month_evaluations: number;
  }>('/dashboard/stats', {
    staleTime: 2 * 60 * 1000 // 2 minutos
  });
}

// Hook para estatísticas ampliadas do dashboard
export function useComprehensiveDashboardStats() {
  return useCache<{
    evaluations: {
      total: number;
      by_status: Record<string, number>;
      by_type: Record<string, number>;
      by_subject: Record<string, number>;
    };
    students: {
      total: number;
      active: number;
      by_grade: Record<string, number>;
    };
    schools: {
      total: number;
      with_evaluations: number;
      by_municipality: Record<string, number>;
    };
    performance: {
      average_score: number;
      average_proficiency: number;
      completion_rate: number;
    };
  }>('/dashboard/comprehensive-stats', {
    staleTime: 5 * 60 * 1000 // 5 minutos
  });
}

// Hook para estatísticas globais de resultados
export function useGlobalResultsStats() {
  return useCache<{
    total_avaliacoes_concluidas: number;
    total_avaliacoes_pendentes: number;
    media_nota_global: number;
    total_alunos: number;
    tempo_medio_execucao: number;
    disciplina_melhor_desempenho: {
      nome: string;
      media_nota: number;
      media_proficiencia: number;
    };
  }>('/evaluation-results/stats', {
    staleTime: 3 * 60 * 1000 // 3 minutos
  });
}

// Hook para estatísticas de status das avaliações (para gráficos de pizza/donut)
export function useEvaluationStatusStats() {
  return useCache<{
    total_evaluations: number;
    by_status: Array<{
      status: string;
      count: number;
      percentage: number;
      label: string;
    }>;
    last_updated: string;
  }>('/evaluation-results/avaliacoes/estatisticas-status', {
    staleTime: 2 * 60 * 1000 // 2 minutos
  });
}

// Hook para lista de avaliações com agregados (para tabelas/rankings)
export function useEvaluationsListWithAggregates(
  page: number = 1,
  perPage: number = 10,
  filters?: {
    status?: string;
    subject?: string;
    municipality?: string;
    school?: string;
  }
) {
  const params = new URLSearchParams({
    page: page.toString(),
    per_page: perPage.toString(),
  });

  if (filters?.status) params.append('status', filters.status);
  if (filters?.subject) params.append('subject', filters.subject);
  if (filters?.municipality) params.append('municipality', filters.municipality);
  if (filters?.school) params.append('school', filters.school);

  return useCache<{
    data: Array<{
      id: string;
      titulo: string;
      disciplina: string;
      municipio: string;
      escola: string;
      status: string;
      total_alunos: number;
      alunos_concluidos: number;
      media_nota: number;
      ultima_atualizacao: string;
      progress_percentage: number;
    }>;
    pagination: {
      current_page: number;
      per_page: number;
      total: number;
      total_pages: number;
    };
  }>(`/evaluation-results/list?${params}`, {
    staleTime: 1 * 60 * 1000, // 1 minuto
    cacheKey: `evaluations-list-${page}-${perPage}-${JSON.stringify(filters || {})}`
  });
}

// ===== HOOKS PARA OPERAÇÕES ESPECÍFICAS DE AVALIAÇÕES =====

// Hook para verificação em lote de status (operação mais pesada, cache maior)
export function useBulkEvaluationStatusCheck() {
  const [isChecking, setIsChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  
  const checkAllEvaluations = useCallback(async (filters?: {
    municipio?: string;
    escola?: string;
    status?: string;
  }) => {
    setIsChecking(true);
    try {
      // Importar o serviço dinamicamente para evitar dependência circular
      const { EvaluationResultsApiService } = await import('@/services/evaluation/evaluationResultsApi');
      const result = await EvaluationResultsApiService.verificarTodasAvaliacoes(filters);
      setLastCheck(new Date());
      return result;
    } catch {
      return null;
    } finally {
      setIsChecking(false);
    }
  }, []);

  return {
    checkAllEvaluations,
    isChecking,
    lastCheck
  };
}

// Hook para limpeza de cache
export function useCacheManager() {
  const clearCache = useCallback(() => {
    cache.clear();
  }, []);

  const clearCacheByPattern = useCallback((pattern: string) => {
    for (const key of cache.keys()) {
      if (key.includes(pattern)) {
        cache.delete(key);
      }
    }
  }, []);

  const getCacheSize = useCallback(() => {
    return cache.size;
  }, []);

  const getCacheInfo = useCallback(() => {
    const info = Array.from(cache.entries()).map(([key, item]) => ({
      key,
      size: JSON.stringify(item.data).length,
      age: Date.now() - item.timestamp,
      ttl: item.ttl,
      isValid: isCacheValid(item)
    }));
    return info;
  }, []);

  return {
    clearCache,
    clearCacheByPattern,
    getCacheSize,
    getCacheInfo
  };
}

// ===== HOOKS PARA DASHBOARDS POR ROLE =====

// Hook base para dashboards
function useDashboardData<T>(
  fetchFn: () => Promise<T | null>,
  cacheKey: string
) {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const result = await fetchFn();
      if (result) {
        setData(result);
      } else {
        setError(new Error("Dados não disponíveis"));
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      setError(error);
    } finally {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const refetch = useCallback(() => {
    return fetchData();
  }, [fetchData]);

  return { data, isLoading, error, refetch };
}

// Hook para dashboard Admin
export function useAdminDashboard() {
  return useDashboardData<AdminDashboard>(
    () => DashboardApiService.getAdminDashboard(),
    "admin-dashboard"
  );
}

// Hook para dashboard TecAdm
export function useTecAdmDashboard() {
  return useDashboardData<AdminDashboard>(
    () => DashboardApiService.getTecAdmDashboard(),
    "tecadm-dashboard"
  );
}

// Hook para dashboard Diretor
export function useDiretorDashboard() {
  return useDashboardData<DiretorDashboard>(
    () => DashboardApiService.getDiretorDashboard(),
    "diretor-dashboard"
  );
}

// Hook para dashboard Coordenador
export function useCoordenadorDashboard() {
  return useDashboardData<DiretorDashboard>(
    () => DashboardApiService.getCoordenadorDashboard(),
    "coordenador-dashboard"
  );
}

// Hook para dashboard Professor
export function useProfessorDashboard() {
  return useDashboardData<ProfessorDashboard>(
    () => DashboardApiService.getProfessorDashboard(),
    "professor-dashboard"
  );
}

// Hook genérico que retorna o dashboard baseado no role
export function useDashboardByRole(role: string) {
  const normalizedRole = role.toLowerCase();

  switch (normalizedRole) {
    case "admin":
      return useAdminDashboard();
    case "tecadm":
      return useTecAdmDashboard();
    case "diretor":
      return useDiretorDashboard();
    case "coordenador":
      return useCoordenadorDashboard();
    case "professor":
      return useProfessorDashboard();
    default:
      // Retorna um hook vazio para roles não reconhecidos
      return {
        data: null,
        isLoading: false,
        error: new Error(`Role não reconhecido: ${role}`),
        refetch: async () => null,
      };
  }
} 