import { useEffect, useMemo, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient, useQueries } from "@tanstack/react-query";
import { Download, Filter, Loader2, RefreshCw, Trophy, Users } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormFiltersApiService } from "@/services/formFiltersApi";
import { EvaluationResultsApiService, REPORT_ENTITY_TYPE_ANSWER_SHEET } from "@/services/evaluation/evaluationResultsApi";
import { AlunosFiltroSelect } from "@/components/filters/AlunosFiltroSelect";
import { SchoolYearSelect } from "@/components/filters/SchoolYearSelect";
import { formatCycleTitle } from "@/lib/applicationCycle";
import { useSchoolYear } from "@/hooks/useSchoolYear";
import { ResultsPeriodMonthYearPicker } from "@/components/filters/ResultsPeriodMonthYearPicker";
import { RESULTADOS_ALUNOS_FILTRO_PADRAO } from "@/constants/resultadosAlunosFiltro";
import { RelatorioConsolidadoItensPicker } from "@/components/reports/relatorio-geral/RelatorioConsolidadoItensPicker";
import { FormMultiSelect } from "@/components/ui/form-multi-select";
import {
  RankingApiService,
  type RankingFilters,
  type RankingScope,
} from "@/services/reports/rankingApi";
import {
  formatPtNameList,
  formatRankingDisciplinaLabel,
  generateRankingReportPdf,
} from "@/services/reports/rankingPdf";
import { useToast } from "@/hooks/use-toast";
import { RankingTeachersPanel } from "@/components/ranking/RankingTeachersPanel";
import RankingOverviewPanel from "@/components/ranking/RankingOverviewPanel";
import RankingSchoolClassPanel from "@/components/ranking/RankingSchoolClassPanel";
import { CLASS_SHIFT_OPTIONS } from "@/lib/classShift";
import { format, parse } from "date-fns";
import { ptBR } from "date-fns/locale";
import { normalizeResultsPeriodYm } from "@/utils/resultsPeriod";
import { toUserFacingErrorMessage } from "@/utils/userFacingError";
import { UI_MSG } from "@/constants/uiMessages";

type RankingTab = "visao-geral" | "escola-turma" | "professores";
type RankingEntityTab = "avaliacao" | "cartao";
type FilterOption = { id: string; name: string };
type RankingItemOption = { id: string; label: string; testId?: string };

export type RankingHubFlow = "digital" | "cartao";

type RankingHubProps = {
  flow?: RankingHubFlow;
  hidePageHeading?: boolean;
};

function resolveTab(value: string | null): RankingTab {
  if (value === "escola-turma") return "escola-turma";
  if (value === "professores") return "professores";
  return "visao-geral";
}

function normalizeParam(value: string | null): string {
  const v = (value || "").trim();
  return !v || v.toLowerCase() === "all" ? "" : v;
}

function parseCsvIds(value: string | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of value.split(",")) {
    const id = part.trim();
    if (!id || id.toLowerCase() === "all" || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function deriveScope(filters: RankingFilters): RankingScope {
  if (filters.turma) return "turma";
  if (filters.escola) return "escola";
  return "municipio";
}

function getApiError(error: unknown, fallback: string): string {
  const maybe = error as { message?: string; response?: { data?: { error?: string; details?: string } } };
  return maybe?.response?.data?.error || maybe?.response?.data?.details || maybe?.message || fallback;
}

export default function RankingHub({
  flow = "digital",
  hidePageHeading = false,
}: RankingHubProps = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const shouldRedirectToRankingGeral = searchParams.get("tipo") === "ranking-geral";
  const tab = resolveTab(searchParams.get("tipo"));
  const rankingEntityTab: RankingEntityTab = flow === "cartao" ? "cartao" : "avaliacao";
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [schoolYear] = useSchoolYear();
  const [estados, setEstados] = useState<FilterOption[]>([]);
  const [municipios, setMunicipios] = useState<FilterOption[]>([]);
  const [schools, setSchools] = useState<FilterOption[]>([]);
  const [series, setSeries] = useState<FilterOption[]>([]);
  const [turmas, setTurmas] = useState<FilterOption[]>([]);
  const [evaluationItems, setEvaluationItems] = useState<RankingItemOption[]>([]);
  const [answerSheetItems, setAnswerSheetItems] = useState<RankingItemOption[]>([]);
  const [selectedAlunos, setSelectedAlunos] = useState(RESULTADOS_ALUNOS_FILTRO_PADRAO);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [loadingFilters, setLoadingFilters] = useState({
    estados: false,
    municipios: false,
    escolas: false,
    series: false,
    turmas: false,
    avaliacao: false,
    cartao: false,
  });

  const filters = useMemo<RankingFilters>(
    () => ({
      estado: normalizeParam(searchParams.get("estado")),
      municipio: normalizeParam(searchParams.get("municipio")),
      escola: normalizeParam(searchParams.get("escola")),
      serie: normalizeParam(searchParams.get("serie")),
      turma: normalizeParam(searchParams.get("turma")),
      periodo: normalizeParam(searchParams.get("periodo")),
      disciplina: normalizeParam(searchParams.get("disciplina")),
      evaluation_id: normalizeParam(searchParams.get("evaluation_id")),
      answer_sheet_id: normalizeParam(searchParams.get("answer_sheet_id")),
    }),
    [searchParams]
  );
  const selectedEvaluationIds = useMemo(() => {
    const fromMulti = parseCsvIds(searchParams.get("evaluation_ids"));
    if (fromMulti.length > 0) return fromMulti;
    return filters.evaluation_id ? [filters.evaluation_id] : [];
  }, [searchParams, filters.evaluation_id]);
  const selectedAnswerSheetIds = useMemo(() => {
    const fromMulti = parseCsvIds(searchParams.get("answer_sheet_ids"));
    if (fromMulti.length > 0) return fromMulti;
    return filters.answer_sheet_id ? [filters.answer_sheet_id] : [];
  }, [searchParams, filters.answer_sheet_id]);
  const selectedSchoolIds = useMemo(() => {
    const fromMulti = parseCsvIds(searchParams.get("escolas"));
    if (fromMulti.length > 0) return fromMulti;
    return filters.escola ? [filters.escola] : [];
  }, [searchParams, filters.escola]);
  const schoolIdForOtherTabs = selectedSchoolIds.length === 1 ? selectedSchoolIds[0] : "";
  const selectedDisciplineIds = useMemo(() => {
    const fromMulti = parseCsvIds(searchParams.get("disciplinas"));
    if (fromMulti.length > 0) return fromMulti;
    return filters.disciplina ? [filters.disciplina] : [];
  }, [searchParams, filters.disciplina]);
  const disciplinaForSharedQuery =
    selectedDisciplineIds.length === 1 ? selectedDisciplineIds[0] : "";
  const turnoFilter = normalizeParam(searchParams.get("turno"));
  const hasBaseFilters = Boolean(filters.estado && filters.municipio);
  const hasEntitySelection = Boolean(
    selectedEvaluationIds.length > 0 || selectedAnswerSheetIds.length > 0
  );
  /** Uma escola: abas Escola/turma e Professores seguem o recorte atual. */
  const hasSchoolFilter = Boolean(schoolIdForOtherTabs);
  const derivedScope = deriveScope({ ...filters, escola: schoolIdForOtherTabs });
  const requestFilters = useMemo<RankingFilters>(() => {
    const base: RankingFilters = { ...filters, scope: derivedScope };
    // Visão geral: overview municipal (todas as escolas) e recorte no cliente.
    // O backend só aceita `escola` como um ID (`school_id ==`); CSV quebraria o filtro.
    if (tab === "visao-geral") {
      base.scope = filters.turma ? "turma" : "municipio";
      delete base.escola;
    } else if (schoolIdForOtherTabs) {
      base.escola = schoolIdForOtherTabs;
      base.scope = filters.turma ? "turma" : "escola";
    } else {
      delete base.escola;
      base.scope = filters.turma ? "turma" : "municipio";
    }
    // Preferir evaluation_ids (CSV); evaluation_id = primeiro (compat).
    if (selectedEvaluationIds.length > 0) {
      const rankingIds = selectedEvaluationIds.map(
        (id) => evaluationItems.find((item) => item.id === id)?.testId || id
      );
      base.evaluation_id = rankingIds[0];
      base.evaluation_ids = rankingIds.join(",");
    }
    if (selectedAnswerSheetIds.length > 0) {
      base.answer_sheet_id = selectedAnswerSheetIds[0];
      base.answer_sheet_ids = selectedAnswerSheetIds.join(",");
    }
    if (disciplinaForSharedQuery) {
      base.disciplina = disciplinaForSharedQuery;
    } else {
      delete base.disciplina;
    }
    const enviaAlunos =
      rankingEntityTab === "avaliacao" &&
      selectedEvaluationIds.length > 0 &&
      selectedAnswerSheetIds.length === 0;
    if (enviaAlunos) {
      base.alunos = selectedAlunos;
    } else {
      delete base.alunos;
    }
    return base;
  }, [
    filters,
    derivedScope,
    selectedEvaluationIds,
    selectedAnswerSheetIds,
    evaluationItems,
    tab,
    schoolIdForOtherTabs,
    disciplinaForSharedQuery,
    rankingEntityTab,
    selectedAlunos,
  ]);
  const rankingQueryKey = useMemo(
    () =>
      [
        "ranking",
        "model",
        filters.estado,
        filters.municipio,
        tab === "visao-geral" ? "" : schoolIdForOtherTabs,
        filters.serie,
        filters.turma,
        filters.periodo,
        selectedEvaluationIds.join(","),
        selectedAnswerSheetIds.join(","),
        requestFilters.scope || "",
        disciplinaForSharedQuery,
        requestFilters.alunos || "",
        schoolYear,
      ] as const,
    [
      filters.estado,
      filters.municipio,
      tab,
      schoolIdForOtherTabs,
      filters.serie,
      filters.turma,
      filters.periodo,
      selectedEvaluationIds,
      selectedAnswerSheetIds,
      disciplinaForSharedQuery,
      requestFilters.scope,
      requestFilters.alunos,
      schoolYear,
    ]
  );
  const normalizedSelectedPeriod = useMemo(
    () => (filters.periodo ? normalizeResultsPeriodYm(filters.periodo) : "all"),
    [filters.periodo]
  );
  const periodCalendarSelected = useMemo(() => {
    if (normalizedSelectedPeriod === "all") return undefined;
    return parse(`${normalizedSelectedPeriod}-01`, "yyyy-MM-dd", new Date());
  }, [normalizedSelectedPeriod]);

  useEffect(() => {
    if (!filters.evaluation_id || !filters.answer_sheet_id) return;
    setFilters({ answer_sheet_id: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.evaluation_id, filters.answer_sheet_id]);

  const setFilters = (
    updates: Partial<
      Record<
        keyof RankingFilters | "turno" | "evaluation_ids" | "answer_sheet_ids" | "escolas" | "disciplinas",
        string
      >
    >,
    clearKeys: Array<
      keyof RankingFilters | "turno" | "evaluation_ids" | "answer_sheet_ids" | "escolas" | "disciplinas"
    > = []
  ) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([k, v]) => {
      if (v && v.trim() && v !== "all") next.set(k, v);
      else next.delete(k);
    });
    clearKeys.forEach((k) => next.delete(k));
    setSearchParams(next, { replace: true });
  };

  const setSelectedEvaluationIds = (ids: string[]) => {
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const next = new URLSearchParams(searchParams);
    if (unique.length === 0) {
      next.delete("evaluation_ids");
      next.delete("evaluation_id");
    } else {
      next.set("evaluation_ids", unique.join(","));
      next.set("evaluation_id", unique[0]);
    }
    next.delete("answer_sheet_id");
    next.delete("answer_sheet_ids");
    next.delete("disciplina");
    next.delete("disciplinas");
    setSearchParams(next, { replace: true });
  };

  const setSelectedAnswerSheetIds = (ids: string[]) => {
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const next = new URLSearchParams(searchParams);
    if (unique.length === 0) {
      next.delete("answer_sheet_ids");
      next.delete("answer_sheet_id");
    } else {
      next.set("answer_sheet_ids", unique.join(","));
      next.set("answer_sheet_id", unique[0]);
    }
    next.delete("evaluation_id");
    next.delete("evaluation_ids");
    next.delete("disciplina");
    next.delete("disciplinas");
    setSearchParams(next, { replace: true });
  };

  const setSelectedSchoolIds = (ids: string[]) => {
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const next = new URLSearchParams(searchParams);
    if (unique.length === 0) {
      next.delete("escolas");
      next.delete("escola");
    } else {
      next.set("escolas", unique.join(","));
      if (unique.length === 1) next.set("escola", unique[0]);
      else next.delete("escola");
    }
    next.delete("serie");
    next.delete("turma");
    next.delete("turno");
    setSearchParams(next, { replace: true });
  };

  const setSelectedDisciplineIds = (ids: string[]) => {
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const next = new URLSearchParams(searchParams);
    if (unique.length === 0) {
      next.delete("disciplinas");
      next.delete("disciplina");
    } else {
      next.set("disciplinas", unique.join(","));
      if (unique.length === 1) next.set("disciplina", unique[0]);
      else next.delete("disciplina");
    }
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, estados: true }));
    FormFiltersApiService.getFormFilterStates()
      .then((list) => {
        if (cancelled) return;
        setEstados(list.map((e) => ({ id: e.id, name: e.nome })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, estados: false }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!filters.estado) {
      setMunicipios([]);
      setSchools([]);
      setSeries([]);
      setTurmas([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, municipios: true }));
    FormFiltersApiService.getFormFilterMunicipalities(filters.estado)
      .then((list) => {
        if (cancelled) return;
        setMunicipios(list.map((m) => ({ id: m.id, name: m.nome })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, municipios: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado]);

  useEffect(() => {
    if (!filters.estado || !filters.municipio) {
      setSchools([]);
      setSeries([]);
      setTurmas([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, escolas: true }));
    FormFiltersApiService.getFormFilterSchools({ estado: filters.estado, municipio: filters.municipio })
      .then((list) => {
        if (cancelled) return;
        setSchools(list.map((s) => ({ id: s.id, name: s.nome })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, escolas: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio]);

  useEffect(() => {
    if (!filters.estado || !filters.municipio || !filters.escola) {
      setSeries([]);
      setTurmas([]);
      return;
    }
    if (hasEntitySelection) {
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, series: true }));
    FormFiltersApiService.getFormFilterGrades({
      estado: filters.estado,
      municipio: filters.municipio,
      escola: filters.escola,
    })
      .then((list) => {
        if (cancelled) return;
        setSeries(list.map((g) => ({ id: g.id, name: g.nome })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, series: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio, filters.escola, hasEntitySelection]);

  useEffect(() => {
    if (!filters.estado || !filters.municipio || !filters.escola || !filters.serie) {
      setTurmas([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, turmas: true }));
    FormFiltersApiService.getFormFilterClasses({
      estado: filters.estado,
      municipio: filters.municipio,
      escola: filters.escola,
      serie: filters.serie,
    })
      .then((list) => {
        if (cancelled) return;
        setTurmas(list.map((t) => ({ id: t.id, name: t.nome })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, turmas: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio, filters.escola, filters.serie]);

  useEffect(() => {
    if (!filters.estado || !filters.municipio) {
      setEvaluationItems([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, avaliacao: true }));
    EvaluationResultsApiService.getFilterEvaluations({
      estado: filters.estado,
      municipio: filters.municipio,
      ...(filters.escola ? { escola: filters.escola } : {}),
      ...(filters.periodo ? { periodo: filters.periodo } : {}),
    })
      .then((list) => {
        if (cancelled) return;
        setEvaluationItems((list || []).map((item) => ({
          id: item.id,
          label: formatCycleTitle(item.titulo || item.id, item.year ?? schoolYear),
          testId: item.test_id,
        })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, avaliacao: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio, filters.escola, filters.periodo, schoolYear]);

  useEffect(() => {
    if (!filters.estado || !filters.municipio) {
      setAnswerSheetItems([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, cartao: true }));
    EvaluationResultsApiService.getFilterEvaluations({
      estado: filters.estado,
      municipio: filters.municipio,
      ...(filters.escola ? { escola: filters.escola } : {}),
      report_entity_type: REPORT_ENTITY_TYPE_ANSWER_SHEET,
      ...(filters.periodo ? { periodo: filters.periodo } : {}),
    })
      .then((list) => {
        if (cancelled) return;
        setAnswerSheetItems((list || []).map((item) => ({ id: item.id, label: formatCycleTitle(item.titulo || item.id, item.year ?? schoolYear) })));
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, cartao: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio, filters.escola, filters.periodo, schoolYear]);

  const rankingQuery = useQuery({
    queryKey: rankingQueryKey,
    queryFn: () => RankingApiService.getGeneralRanking(requestFilters, 1, 200),
    enabled: hasBaseFilters && hasEntitySelection,
    staleTime: 0,
  });

  const showSplitDisciplineOverviews = tab === "visao-geral" && selectedDisciplineIds.length > 1;
  const extraDisciplineQueries = useQueries({
    queries:
      showSplitDisciplineOverviews && hasBaseFilters && hasEntitySelection
        ? selectedDisciplineIds.map((id) => ({
            queryKey: [...rankingQueryKey.slice(0, -1), id],
            queryFn: () =>
              RankingApiService.getGeneralRanking({ ...requestFilters, disciplina: id }, 1, 200),
            staleTime: 0,
          }))
        : [],
  });

  const extraDisciplinePending = extraDisciplineQueries.some(
    (query) => query.isFetching || (query.isLoading && !query.data)
  );
  const disciplineDataPending =
    extraDisciplinePending ||
    (hasEntitySelection &&
      rankingQuery.isFetching &&
      disciplinaForSharedQuery !== (rankingQuery.data?.selected_discipline ?? ""));

  useEffect(() => {
    if (!hasBaseFilters || !hasEntitySelection) return;
    const disciplines = rankingQuery.data?.discipline_options || [];
    if (!disciplines.length) return;

    disciplines.forEach((discipline) => {
      const disciplineFilters: RankingFilters = {
        ...requestFilters,
        disciplina: discipline.id,
      };
      queryClient.prefetchQuery({
        queryKey: [...rankingQueryKey.slice(0, -1), discipline.id],
        queryFn: () => RankingApiService.getGeneralRanking(disciplineFilters, 1, 200),
        staleTime: 0,
      });
    });
  }, [
    hasBaseFilters,
    hasEntitySelection,
    rankingQuery.data?.discipline_options,
    queryClient,
    requestFilters,
    rankingQueryKey,
  ]);

  const rankingError = rankingQuery.error ? getApiError(rankingQuery.error, "Erro ao carregar relatório de ranking.") : undefined;
  const rankingInitialLoading = rankingQuery.isLoading && !rankingQuery.data;
  const rankingRefreshing =
    disciplineDataPending || (rankingQuery.isFetching && !rankingInitialLoading);
  const isAnyFilterLoading = Object.values(loadingFilters).some(Boolean);

  const gradeOptionsFromApi = rankingQuery.data?.grade_options || [];
  /**
   * Usa as séries vindas da API sempre que a avaliação/cartão estiver selecionada,
   * mesmo sem escola escolhida — assim o filtro lista só as séries que participaram
   * daquele recorte (e o filtro de escola continua opcional).
   */
  const useApiGradeOptions = hasEntitySelection;
  const serieOptions = useApiGradeOptions ? gradeOptionsFromApi : series;
  const serieFilterLoading = useApiGradeOptions
    ? rankingQuery.isLoading || rankingQuery.isFetching
    : loadingFilters.series;
  const serieFilterEnabled = hasEntitySelection || hasSchoolFilter;

  useEffect(() => {
    if (!useApiGradeOptions || !filters.serie) return;
    const valid = gradeOptionsFromApi.some((item) => item.id === filters.serie);
    if (!valid) {
      setFilters({ serie: "" }, ["turma", "turno"]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useApiGradeOptions, gradeOptionsFromApi, filters.serie]);

  const currentCount =
    tab === "visao-geral"
      ? selectedSchoolIds.length > 0
        ? selectedSchoolIds.length
        : Number(rankingQuery.data?.overview?.summary?.total_schools || 0)
      : tab === "escola-turma"
          ? filters.serie
            ? Number(rankingQuery.data?.classes_ranking?.items?.length || 0)
            : Number(rankingQuery.data?.school_class_ranking?.school_options?.length || 0)
          : Number(rankingQuery.data?.teachers_top?.totals?.count || 0);
  const estadoNome = estados.find((item) => item.id === filters.estado)?.name || "";
  const municipioNome = municipios.find((item) => item.id === filters.municipio)?.name || "";
  const escolaNome =
    selectedSchoolIds.length === 0
      ? ""
      : selectedSchoolIds.map((id) => schools.find((item) => item.id === id)?.name || id).join(" · ");
  const serieNome =
    serieOptions.find((item) => item.id === filters.serie)?.name ||
    series.find((item) => item.id === filters.serie)?.name ||
    rankingQuery.data?.classes_ranking?.grade_name ||
    "";
  const turmaNome = turmas.find((item) => item.id === filters.turma)?.name || "";
  const recorteLabel = [estadoNome, municipioNome].filter(Boolean).join(" / ");
  const periodoLabel =
    normalizedSelectedPeriod !== "all" && periodCalendarSelected
      ? format(periodCalendarSelected, "MMMM 'de' yyyy", { locale: ptBR })
      : "Todos os períodos";

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    [
      "estado",
      "municipio",
      "escola",
      "escolas",
      "serie",
      "turma",
      "turno",
      "periodo",
      "disciplina",
      "disciplinas",
      "evaluation_id",
      "evaluation_ids",
      "answer_sheet_id",
      "answer_sheet_ids",
      "scope",
      "peer_page",
    ].forEach((key) => next.delete(key));
    setSearchParams(next, { replace: true });
  };

  const handleExportPdf = async () => {
    try {
      if (!hasBaseFilters) {
        toast({
          title: "Filtros obrigatórios",
          description: "Selecione estado e município para exportar o ranking.",
          variant: "destructive",
        });
        return;
      }

      if (!hasEntitySelection) {
        toast({
          title: "Seleção obrigatória",
          description: "Selecione uma ou mais avaliações ou cartões-resposta para visualizar e exportar o ranking.",
          variant: "destructive",
        });
        return;
      }

      if (disciplineDataPending || rankingQuery.isFetching) {
        toast({
          title: "Aguarde a atualização",
          description: "O ranking ainda está carregando o filtro atual. Espere terminar antes de exportar.",
          variant: "destructive",
        });
        return;
      }

      const entityTitle =
        selectedEvaluationIds.length > 0
          ? formatPtNameList(
              selectedEvaluationIds.map(
                (id) => evaluationItems.find((item) => item.id === id)?.label || id
              )
            )
          : formatPtNameList(
              selectedAnswerSheetIds.map(
                (id) => answerSheetItems.find((item) => item.id === id)?.label || id
              )
            );

      setExportingPdf(true);

      // Sempre busca dados frescos na API (evita PDF com cache/prefetch desatualizado).
      const probeData = await RankingApiService.getGeneralRanking(requestFilters, 1, 200);
      queryClient.setQueryData(rankingQueryKey, probeData);

      const disciplineOptions = probeData.discipline_options || [];
      let disciplinesForReport =
        selectedDisciplineIds.length > 0
          ? disciplineOptions.filter((item) => selectedDisciplineIds.includes(item.id))
          : [...disciplineOptions];

      if (selectedDisciplineIds.length > 0 && disciplinesForReport.length === 0) {
        disciplinesForReport = selectedDisciplineIds.map((id) => ({ id, name: "Disciplina selecionada" }));
      }

      // N disciplinas + 1 Geral (N+1). Sem opções de disciplina: só Geral.
      const disciplineSections = await Promise.all(
        disciplinesForReport.map(async (discipline) => {
          const disciplineData = await RankingApiService.getGeneralRanking(
            { ...requestFilters, disciplina: discipline.id },
            1,
            200
          );
          return {
            scopeTitle: discipline.name,
            disciplineLabel: discipline.name,
            data: disciplineData,
          };
        })
      );

      const geralData = !disciplinaForSharedQuery
        ? probeData
        : await RankingApiService.getGeneralRanking(
            { ...requestFilters, disciplina: "" },
            1,
            200
          );

      const geralDisciplineLabel = formatRankingDisciplinaLabel(geralData, { disciplina: "" });
      const reportSections =
        disciplineSections.length > 0
          ? [
              ...disciplineSections,
              {
                scopeTitle: "Geral",
                disciplineLabel: geralDisciplineLabel,
                data: geralData,
              },
            ]
          : [
              {
                scopeTitle: "Geral",
                disciplineLabel: geralDisciplineLabel,
                data: geralData,
              },
            ];

      await generateRankingReportPdf({
        rankingType: "general",
        data: geralData,
        filters: requestFilters,
        rankingScopeTitle: "Geral",
        reportSections,
        contextTitle: entityTitle,
        filterLabels: {
          estado: estadoNome || "Todos",
          municipio: municipioNome || "Todos",
          escola: escolaNome || "Todas",
          serie: serieNome || "Todas",
          turma: turmaNome || "Todas",
          periodo: periodoLabel,
          avaliacao: entityTitle || "—",
          disciplina: geralDisciplineLabel,
        },
        fileNameBase: "ranking-completo",
      });
      toast({
        title: "PDF gerado",
        description:
          reportSections.length > 1
            ? `Relatório com ${reportSections.length - 1} disciplina(s) e a seção Geral ao final.`
            : "O relatório de ranking foi exportado com sucesso.",
      });
    } catch (error) {
      toast({
        title: "Erro ao gerar PDF",
        description: toUserFacingErrorMessage(error, UI_MSG.GENERIC_ACTION_FAILED),
        variant: "destructive",
      });
    } finally {
      setExportingPdf(false);
    }
  };

  if (shouldRedirectToRankingGeral) {
    const next = new URLSearchParams(searchParams);
    next.delete("tipo");
    next.delete("peer_page");
    if (!next.get("aba")) {
      next.set("aba", rankingEntityTab);
    }
    const qs = next.toString();
    return <Navigate to={`/app/relatorios/ranking-geral${qs ? `?${qs}` : ""}`} replace />;
  }

  return (
    <div className={hidePageHeading ? "w-full min-w-0 space-y-6" : "w-full min-w-0 space-y-6 pb-8"}>
      {!hidePageHeading && (
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
              <Trophy className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" aria-hidden />
              Relatório de ranking
            </h1>
            <Badge variant="outline" className="gap-1.5">
              {rankingInitialLoading ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                  Carregando...
                </>
              ) : (
                `${currentCount ?? 0} registros`
              )}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Visão geral, escola/turma e ranking de professores com os mesmos filtros.
          </p>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{recorteLabel || "Sem filtros municipais"}</span>
            <span className="text-border">•</span>
            <span className="capitalize">{periodoLabel}</span>
          </div>
        </header>
      )}

      {hidePageHeading ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{recorteLabel || "Sem filtros municipais"}</span>
            <span className="text-border">•</span>
            <span className="capitalize">{periodoLabel}</span>
          </div>
          <Badge variant="outline" className="gap-1.5">
            {rankingInitialLoading ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                Carregando...
              </>
            ) : (
              `${currentCount ?? 0} registros`
            )}
          </Badge>
        </div>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="h-5 w-5 text-primary" />
            Filtros
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {isAnyFilterLoading ? (
            <div className="col-span-full flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-sm text-primary">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
              <span>Carregando opções dos filtros...</span>
            </div>
          ) : null}
          <SchoolYearSelect disabled={isAnyFilterLoading} />
          <div className="space-y-1.5">
            <Label htmlFor="estado">Estado</Label>
            <Select
              disabled={loadingFilters.estados}
              value={filters.estado || "all"}
              onValueChange={(value) =>
                setFilters(
                  { estado: value === "all" ? "" : value },
                  ["municipio", "escola", "escolas", "serie", "turma", "evaluation_id", "evaluation_ids", "answer_sheet_id", "disciplina", "disciplinas"]
                )
              }
            >
              <SelectTrigger id="estado">
                <SelectValue placeholder={loadingFilters.estados ? "Carregando estados..." : "Selecione o estado"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Selecione</SelectItem>
                {estados.map((estado) => (
                  <SelectItem key={estado.id} value={estado.id}>
                    {estado.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="municipio">Município</Label>
            <Select
              value={filters.municipio || "all"}
              onValueChange={(value) =>
                setFilters(
                  { municipio: value === "all" ? "" : value },
                  ["escola", "escolas", "serie", "turma", "evaluation_id", "evaluation_ids", "answer_sheet_id", "disciplina", "disciplinas"]
                )
              }
              disabled={!filters.estado || loadingFilters.municipios}
            >
              <SelectTrigger id="municipio">
                <SelectValue
                  placeholder={loadingFilters.municipios ? "Carregando municípios..." : "Selecione o município"}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Selecione</SelectItem>
                {municipios.map((municipio) => (
                  <SelectItem key={municipio.id} value={municipio.id}>
                    {municipio.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Período (mês/ano)</Label>
            <ResultsPeriodMonthYearPicker
              value={normalizedSelectedPeriod}
              onChange={(next) =>
                setFilters({ periodo: next === "all" ? "" : next })
              }
              disabled={!filters.municipio}
            />
          </div>

          {rankingEntityTab === "avaliacao" && selectedEvaluationIds.length > 0 ? (
            <AlunosFiltroSelect value={selectedAlunos} onChange={setSelectedAlunos} />
          ) : null}

          {rankingEntityTab === "avaliacao" ? (
            <RelatorioConsolidadoItensPicker
              label="Avaliações"
              items={evaluationItems.map((item) => ({ id: item.id, titulo: item.label }))}
              selected={selectedEvaluationIds}
              onChange={setSelectedEvaluationIds}
              disabled={!filters.municipio}
              loading={loadingFilters.avaliacao}
              placeholder={
                loadingFilters.avaliacao
                  ? "Carregando avaliações..."
                  : "Selecione uma ou mais avaliações"
              }
              modalTitle="Selecionar avaliações"
              entityLabel="avaliações"
              emptyMessage="Nenhuma avaliação encontrada."
            />
          ) : (
            <RelatorioConsolidadoItensPicker
              label="Cartões resposta"
              items={answerSheetItems.map((item) => ({ id: item.id, titulo: item.label }))}
              selected={selectedAnswerSheetIds}
              onChange={setSelectedAnswerSheetIds}
              disabled={!filters.municipio}
              loading={loadingFilters.cartao}
              placeholder={
                loadingFilters.cartao
                  ? "Carregando cartões..."
                  : "Selecione um ou mais cartões-resposta"
              }
              modalTitle="Selecionar cartões-resposta"
              entityLabel="cartões"
              emptyMessage="Nenhum cartão encontrado."
            />
          )}

          <div className="space-y-1.5">
            <Label>Escola</Label>
            <FormMultiSelect
              options={schools}
              selected={selectedSchoolIds}
              onChange={setSelectedSchoolIds}
              placeholder={
                loadingFilters.escolas
                  ? "Carregando escolas..."
                  : selectedSchoolIds.length === 0
                    ? "Todas as escolas"
                    : `${selectedSchoolIds.length} selecionada(s)`
              }
              className={!filters.municipio || loadingFilters.escolas ? "pointer-events-none opacity-60" : undefined}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="serie">Série</Label>
            <Select
              value={filters.serie || "all"}
              onValueChange={(value) =>
                setFilters({ serie: value === "all" ? "" : value }, ["turma", "turno"])
              }
              disabled={!serieFilterEnabled || serieFilterLoading}
            >
              <SelectTrigger id="serie">
                <SelectValue
                  placeholder={
                    serieFilterLoading
                      ? "Carregando séries..."
                      : useApiGradeOptions
                        ? "Séries com participação na avaliação"
                        : "Selecione a série"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as séries</SelectItem>
                {serieOptions.map((serie) => (
                  <SelectItem key={serie.id} value={serie.id}>
                    {serie.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="turma">Turma</Label>
            <Select
              value={filters.turma || "all"}
              onValueChange={(value) =>
                setFilters({ turma: value === "all" ? "" : value })
              }
              disabled={!filters.serie || loadingFilters.turmas}
            >
              <SelectTrigger id="turma">
                <SelectValue placeholder={loadingFilters.turmas ? "Carregando turmas..." : "Selecione a turma"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as turmas</SelectItem>
                {turmas.map((turma) => (
                  <SelectItem key={turma.id} value={turma.id}>
                    {turma.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="turno">Turno</Label>
            <Select
              value={turnoFilter || "all"}
              onValueChange={(value) =>
                setFilters({ turno: value === "all" ? "" : value })
              }
              disabled={!filters.serie}
            >
              <SelectTrigger id="turno">
                <SelectValue placeholder="Selecione o turno" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os turnos</SelectItem>
                {CLASS_SHIFT_OPTIONS.map((shift) => (
                  <SelectItem key={shift.value} value={shift.value}>
                    {shift.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-end gap-2 md:col-span-3">
            <Button type="button" variant="outline" onClick={clearFilters}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Limpar filtros
            </Button>
            <Button
              type="button"
              onClick={handleExportPdf}
              disabled={
                !hasEntitySelection ||
                rankingInitialLoading ||
                exportingPdf ||
                disciplineDataPending ||
                rankingQuery.isFetching
              }
            >
              {rankingInitialLoading || exportingPdf || disciplineDataPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              {exportingPdf ? "Gerando PDF…" : "Exportar PDF"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = new URLSearchParams(searchParams);
          next.set("tipo", value);
          setSearchParams(next, { replace: true });
        }}
      >
        <TabsList
          className="sticky top-2 z-10 grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-border bg-background/90 p-1 backdrop-blur sm:grid-cols-3"
        >
          <TabsTrigger value="visao-geral" className="gap-2">
            <Trophy className="h-4 w-4" />
            Visão geral
          </TabsTrigger>
          <TabsTrigger value="escola-turma" className="gap-2">
            <Filter className="h-4 w-4" />
            {filters.serie ? "Ranking de turmas" : "Por escola/série"}
          </TabsTrigger>
          <TabsTrigger value="professores" className="gap-2">
            <Users className="h-4 w-4" />
            Professores
          </TabsTrigger>
        </TabsList>

        {hasEntitySelection && (rankingQuery.data?.discipline_options?.length || 0) > 0 ? (
          <div className="mt-4 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Disciplina</span>
              <Button
                type="button"
                size="sm"
                variant={selectedDisciplineIds.length === 0 ? "default" : "outline"}
                onClick={() => setSelectedDisciplineIds([])}
              >
                Geral
              </Button>
              {(rankingQuery.data?.discipline_options || []).map((discipline) => {
                const isOn = selectedDisciplineIds.includes(discipline.id);
                return (
                  <Button
                    key={discipline.id}
                    type="button"
                    size="sm"
                    variant={isOn ? "default" : "outline"}
                    onClick={() => {
                      if (isOn) {
                        setSelectedDisciplineIds(selectedDisciplineIds.filter((id) => id !== discipline.id));
                        return;
                      }
                      setSelectedDisciplineIds([...selectedDisciplineIds, discipline.id]);
                    }}
                  >
                    {discipline.name}
                  </Button>
                );
              })}
            </div>
            {selectedDisciplineIds.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Geral:{" "}
                {formatRankingDisciplinaLabel(rankingQuery.data || {}, { disciplina: "" })}
                . No PDF: uma seção por disciplina e a seção Geral (mesma média) ao final.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Tela com{" "}
                {formatPtNameList(
                  (rankingQuery.data?.discipline_options || [])
                    .filter((d) => selectedDisciplineIds.includes(d.id))
                    .map((d) => d.name)
                ) || "disciplinas escolhidas"}
                {selectedDisciplineIds.length > 1 ? " lado a lado" : ""}. No PDF: seção de cada
                disciplina escolhida e a Geral ao final.
              </p>
            )}
          </div>
        ) : null}

        {!hasEntitySelection ? (
          <div className="mt-6">
            <Card className="border border-dashed border-border/70">
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Selecione uma ou mais avaliações ou cartões-resposta para exibir o ranking.
              </CardContent>
            </Card>
          </div>
        ) : (
          <>
            <TabsContent value="visao-geral" className="mt-6 space-y-8">
                {showSplitDisciplineOverviews ? (
                  extraDisciplineQueries.map((query, index) => {
                    const disciplineId = selectedDisciplineIds[index];
                    const disciplineName =
                      rankingQuery.data?.discipline_options?.find((item) => item.id === disciplineId)?.name ||
                      disciplineId;
                    return (
                      <RankingOverviewPanel
                        key={disciplineId}
                        data={query.data}
                        isLoading={query.isLoading && !query.data}
                        isRefreshing={query.isFetching && !(query.isLoading && !query.data)}
                        errorMessage={
                          query.error ? getApiError(query.error, "Erro ao carregar ranking geral.") : undefined
                        }
                        visibleSchoolIds={selectedSchoolIds}
                        sectionTitle={disciplineName}
                      />
                    );
                  })
                ) : (
                  <RankingOverviewPanel
                    data={rankingQuery.data}
                    isLoading={rankingInitialLoading}
                    isRefreshing={rankingRefreshing}
                    errorMessage={rankingError}
                    visibleSchoolIds={selectedSchoolIds}
                  />
                )}
              </TabsContent>

            <TabsContent value="escola-turma" className="mt-6">
              <RankingSchoolClassPanel
                data={rankingQuery.data}
                isLoading={rankingInitialLoading}
                isRefreshing={rankingRefreshing}
                errorMessage={rankingError}
                filterSchoolId={schoolIdForOtherTabs}
                filterSerieId={filters.serie}
                filterSchoolName={
                  schoolIdForOtherTabs
                    ? schools.find((item) => item.id === schoolIdForOtherTabs)?.name || ""
                    : ""
                }
                filterSerieName={serieNome}
              />
            </TabsContent>

            <TabsContent value="professores" className="mt-6">
              <RankingTeachersPanel
                data={rankingQuery.data}
                isLoading={rankingInitialLoading}
                isRefreshing={rankingRefreshing}
                errorMessage={rankingError}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}
