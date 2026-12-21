import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Filter, Loader2, Medal, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormFiltersApiService } from "@/services/formFiltersApi";
import { EvaluationResultsApiService, REPORT_ENTITY_TYPE_ANSWER_SHEET } from "@/services/evaluation/evaluationResultsApi";
import { AlunosFiltroSelect } from "@/components/filters/AlunosFiltroSelect";
import { ResultsPeriodMonthYearPicker } from "@/components/filters/ResultsPeriodMonthYearPicker";
import { RESULTADOS_ALUNOS_FILTRO_PADRAO } from "@/constants/resultadosAlunosFiltro";
import { RelatorioConsolidadoItensPicker } from "@/components/reports/relatorio-geral/RelatorioConsolidadoItensPicker";
import {
  RankingApiService,
  type ClassPeerRankingFilters,
} from "@/services/reports/rankingApi";
import { generateConsolidatedGeneralRankingPdf } from "@/services/reports/rankingPdf";
import { useToast } from "@/hooks/use-toast";
import ConsolidatedGeneralRankingPanel from "@/components/ranking/ConsolidatedGeneralRankingPanel";
import { CLASS_SHIFT_OPTIONS } from "@/lib/classShift";
import { normalizeResultsPeriodYm } from "@/utils/resultsPeriod";
import { toUserFacingErrorMessage } from "@/utils/userFacingError";
import { UI_MSG } from "@/constants/uiMessages";
import { SchoolYearSelect } from "@/components/filters/SchoolYearSelect";
import { useSchoolYear } from "@/hooks/useSchoolYear";

type FilterOption = { id: string; name: string };
type RankingItemOption = { id: string; label: string; testId?: string };
export type RankingGeralFlow = "digital" | "cartao";

type RankingGeralProps = {
  flow?: RankingGeralFlow;
  hidePageHeading?: boolean;
};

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

function getApiError(error: unknown, fallback: string): string {
  const maybe = error as { message?: string; response?: { data?: { error?: string; details?: string } } };
  return maybe?.response?.data?.error || maybe?.response?.data?.details || maybe?.message || fallback;
}

const INSTRUMENT_CLEAR_KEYS = [
  "evaluation_id",
  "evaluation_ids",
  "answer_sheet_id",
  "answer_sheet_ids",
  "page",
] as const;

export default function RankingGeral({
  flow = "digital",
  hidePageHeading = false,
}: RankingGeralProps = {}) {
  const isCartao = flow === "cartao";
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const [schoolYear] = useSchoolYear();
  const [estados, setEstados] = useState<FilterOption[]>([]);
  const [municipios, setMunicipios] = useState<FilterOption[]>([]);
  const [schools, setSchools] = useState<FilterOption[]>([]);
  const [series, setSeries] = useState<FilterOption[]>([]);
  const [turmas, setTurmas] = useState<FilterOption[]>([]);
  const [instrumentItems, setInstrumentItems] = useState<RankingItemOption[]>([]);
  const [selectedAlunos, setSelectedAlunos] = useState(RESULTADOS_ALUNOS_FILTRO_PADRAO);
  const [loadingFilters, setLoadingFilters] = useState({
    estados: false,
    municipios: false,
    escolas: false,
    series: false,
    turmas: false,
    instrumento: false,
  });
  const [exporting, setExporting] = useState(false);

  const filters = useMemo(
    () => ({
      estado: normalizeParam(searchParams.get("estado")),
      municipio: normalizeParam(searchParams.get("municipio")),
      escola: normalizeParam(searchParams.get("escola")),
      serie: normalizeParam(searchParams.get("serie")),
      turma: normalizeParam(searchParams.get("turma")),
      periodo: normalizeParam(searchParams.get("periodo")),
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
  const selectedInstrumentIds = isCartao ? selectedAnswerSheetIds : selectedEvaluationIds;
  const turnoFilter = normalizeParam(searchParams.get("turno"));
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);

  const setFilters = (
    updates: Partial<
      Record<
        | "estado"
        | "municipio"
        | "escola"
        | "serie"
        | "turma"
        | "turno"
        | "periodo"
        | "page"
        | "evaluation_ids"
        | "evaluation_id"
        | "answer_sheet_ids"
        | "answer_sheet_id",
        string
      >
    >,
    clearKeys: Array<
      | "estado"
      | "municipio"
      | "escola"
      | "serie"
      | "turma"
      | "turno"
      | "periodo"
      | "page"
      | "evaluation_ids"
      | "evaluation_id"
      | "answer_sheet_ids"
      | "answer_sheet_id"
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

  const setSelectedInstrumentIds = (ids: string[]) => {
    const unique = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    const next = new URLSearchParams(searchParams);
    if (isCartao) {
      if (unique.length === 0) {
        next.delete("answer_sheet_ids");
        next.delete("answer_sheet_id");
      } else {
        next.set("answer_sheet_ids", unique.join(","));
        next.set("answer_sheet_id", unique[0]);
      }
    } else if (unique.length === 0) {
      next.delete("evaluation_ids");
      next.delete("evaluation_id");
    } else {
      next.set("evaluation_ids", unique.join(","));
      next.set("evaluation_id", unique[0]);
    }
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const normalizedSelectedPeriod = useMemo(
    () => (filters.periodo ? normalizeResultsPeriodYm(filters.periodo) : "all"),
    [filters.periodo]
  );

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
  }, [filters.estado, filters.municipio, filters.escola]);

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
      setInstrumentItems([]);
      return;
    }
    let cancelled = false;
    setLoadingFilters((s) => ({ ...s, instrumento: true }));
    EvaluationResultsApiService.getFilterEvaluations({
      estado: filters.estado,
      municipio: filters.municipio,
      ...(filters.escola ? { escola: filters.escola } : {}),
      ...(isCartao ? { report_entity_type: REPORT_ENTITY_TYPE_ANSWER_SHEET } : {}),
      ...(filters.periodo ? { periodo: filters.periodo } : {}),
    })
      .then((list) => {
        if (cancelled) return;
        setInstrumentItems(
          (list || []).map((item) => ({
            id: item.id,
            label: item.titulo || item.id,
            testId: item.test_id,
          }))
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingFilters((s) => ({ ...s, instrumento: false }));
      });
    return () => {
      cancelled = true;
    };
  }, [filters.estado, filters.municipio, filters.escola, filters.periodo, isCartao, schoolYear]);

  const turmaNomeFromFilter = useMemo(() => {
    if (!filters.turma) return "";
    return turmas.find((item) => item.id === filters.turma)?.name || "";
  }, [filters.turma, turmas]);

  const requestFilters = useMemo<ClassPeerRankingFilters | null>(() => {
    if (selectedInstrumentIds.length === 0 || !filters.municipio) return null;
    const scope = filters.escola ? "escola" : "municipio";
    if (scope === "escola" && !filters.escola) return null;
    const rankingIds = selectedInstrumentIds.map(
      (id) => instrumentItems.find((item) => item.id === id)?.testId || id
    );
    return {
      scope,
      municipio: filters.municipio,
      ...(isCartao
        ? {
            answer_sheet_id: selectedInstrumentIds[0],
            answer_sheet_ids: selectedInstrumentIds,
          }
        : {
            evaluation_id: rankingIds[0],
            evaluation_ids: rankingIds,
          }),
      ...(filters.escola ? { escola: filters.escola } : {}),
      ...(filters.serie ? { serie: filters.serie } : {}),
      ...(turmaNomeFromFilter ? { turma_nome: turmaNomeFromFilter } : {}),
      ...(turnoFilter ? { turno: turnoFilter } : {}),
      ...(!isCartao ? { alunos: selectedAlunos } : {}),
    };
  }, [
    selectedInstrumentIds,
    instrumentItems,
    filters.municipio,
    filters.escola,
    filters.serie,
    turmaNomeFromFilter,
    turnoFilter,
    selectedAlunos,
    isCartao,
  ]);

  const rankingQuery = useQuery({
    queryKey: [
      "ranking",
      "geral",
      flow,
      requestFilters?.scope,
      requestFilters?.municipio,
      requestFilters?.escola,
      requestFilters?.serie,
      requestFilters?.turma_nome,
      requestFilters?.turno,
      requestFilters?.alunos,
      selectedInstrumentIds.join(","),
      page,
      schoolYear,
    ],
    queryFn: () =>
      RankingApiService.getConsolidatedGeneralRanking(requestFilters as ClassPeerRankingFilters, page, 20),
    enabled: Boolean(requestFilters),
    staleTime: 0,
  });

  const rankingError = rankingQuery.error
    ? getApiError(rankingQuery.error, "Erro ao carregar ranking geral.")
    : undefined;
  const rankingInitialLoading = rankingQuery.isLoading && !rankingQuery.data;
  const rankingRefreshing = rankingQuery.isFetching && !rankingInitialLoading;
  const isAnyFilterLoading = Object.values(loadingFilters).some(Boolean);

  const estadoNome = estados.find((item) => item.id === filters.estado)?.name || "";
  const municipioNome = municipios.find((item) => item.id === filters.municipio)?.name || "";
  const escolaNome = schools.find((item) => item.id === filters.escola)?.name || "";
  const serieNome = series.find((item) => item.id === filters.serie)?.name || "";
  const turmaNome = turmas.find((item) => item.id === filters.turma)?.name || "";
  const totalStudents = Number(
    rankingQuery.data?.pagination?.total ?? rankingQuery.data?.totals?.students_count ?? 0
  );
  const instrumentPlural = isCartao ? "cartões-resposta" : "avaliações";
  const instrumentSingular = isCartao ? "cartão-resposta" : "avaliação";

  const setPage = (nextPage: number) => {
    setFilters(nextPage <= 1 ? { page: "" } : { page: String(nextPage) });
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    const aba = searchParams.get("aba");
    if (aba) next.set("aba", aba);
    setSearchParams(next, { replace: true });
  };

  const handleExportPdf = async () => {
    if (!requestFilters) {
      toast({
        title: "Filtros obrigatórios",
        description: `Selecione município e ao menos um ${instrumentSingular} para exportar.`,
        variant: "destructive",
      });
      return;
    }
    try {
      setExporting(true);
      const entityTitle = selectedInstrumentIds
        .map((id) => instrumentItems.find((item) => item.id === id)?.label || id)
        .join(" · ");
      const data = await RankingApiService.getAllConsolidatedGeneralRanking(requestFilters);
      await generateConsolidatedGeneralRankingPdf({
        data,
        filterLabels: {
          estado: estadoNome || "Todos",
          municipio: municipioNome || "Todos",
          escola: escolaNome || "Todas",
          serie: serieNome || "Todas",
          turma: turmaNome || "Todas",
          turno: turnoFilter
            ? CLASS_SHIFT_OPTIONS.find((item) => item.value === turnoFilter)?.label || turnoFilter
            : "Todos",
          avaliacao: entityTitle || "—",
        },
        cityId: filters.municipio || null,
        fileNameBase: "ranking-geral",
        instrumentoCardLabel: isCartao ? "CARTÃO-RESPOSTA" : "AVALIAÇÃO",
      });
      toast({
        title: "PDF gerado",
        description: "O ranking geral foi exportado com sucesso.",
      });
    } catch (error) {
      toast({
        title: "Erro ao gerar PDF",
        description: toUserFacingErrorMessage(error, UI_MSG.GENERIC_ACTION_FAILED),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const studentsBadge = (
    <Badge variant="outline" className="gap-1.5">
      {rankingInitialLoading ? (
        <>
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          Carregando...
        </>
      ) : (
        `${totalStudents} aluno${totalStudents === 1 ? "" : "s"}`
      )}
    </Badge>
  );

  return (
    <div className={hidePageHeading ? "w-full min-w-0 space-y-6" : "w-full min-w-0 space-y-6 pb-8"}>
      {!hidePageHeading ? (
        <header className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
              <Medal className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" aria-hidden />
              Ranking Geral
            </h1>
            {studentsBadge}
          </div>
          <p className="text-sm text-muted-foreground">
            Listagem única de alunos das {instrumentPlural} selecionadas, sem separação por série ou turma.
          </p>
        </header>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Listagem única de alunos das {instrumentPlural} selecionadas, sem separação por série ou turma.
          </p>
          {studentsBadge}
        </div>
      )}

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
            <Label htmlFor="rg-estado">Estado</Label>
            <Select
              disabled={loadingFilters.estados}
              value={filters.estado || "all"}
              onValueChange={(value) =>
                setFilters(
                  { estado: value === "all" ? "" : value },
                  ["municipio", "escola", "serie", "turma", ...INSTRUMENT_CLEAR_KEYS]
                )
              }
            >
              <SelectTrigger id="rg-estado">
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
            <Label htmlFor="rg-municipio">Município</Label>
            <Select
              value={filters.municipio || "all"}
              onValueChange={(value) =>
                setFilters(
                  { municipio: value === "all" ? "" : value },
                  ["escola", "serie", "turma", ...INSTRUMENT_CLEAR_KEYS]
                )
              }
              disabled={!filters.estado || loadingFilters.municipios}
            >
              <SelectTrigger id="rg-municipio">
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
            <Label>Período</Label>
            <ResultsPeriodMonthYearPicker
              value={normalizedSelectedPeriod}
              onChange={(next) =>
                setFilters(
                  { periodo: next === "all" ? "" : next },
                  [...INSTRUMENT_CLEAR_KEYS]
                )
              }
              disabled={!filters.municipio}
            />
          </div>

          {!isCartao ? (
            <AlunosFiltroSelect value={selectedAlunos} onChange={setSelectedAlunos} />
          ) : null}

          <RelatorioConsolidadoItensPicker
            label={isCartao ? "Cartões resposta" : "Avaliações"}
            items={instrumentItems.map((item) => ({ id: item.id, titulo: item.label }))}
            selected={selectedInstrumentIds}
            onChange={setSelectedInstrumentIds}
            disabled={!filters.municipio}
            loading={loadingFilters.instrumento}
            placeholder={
              loadingFilters.instrumento
                ? isCartao
                  ? "Carregando cartões..."
                  : "Carregando avaliações..."
                : isCartao
                  ? "Selecione um ou mais cartões-resposta"
                  : "Selecione uma ou mais avaliações"
            }
            modalTitle={isCartao ? "Selecionar cartões-resposta" : "Selecionar avaliações"}
            entityLabel={isCartao ? "cartões" : "avaliações"}
            emptyMessage={isCartao ? "Nenhum cartão encontrado." : "Nenhuma avaliação encontrada."}
          />

          <div className="space-y-1.5">
            <Label htmlFor="rg-escola">Escola</Label>
            <Select
              value={filters.escola || "all"}
              onValueChange={(value) =>
                setFilters(
                  { escola: value === "all" ? "" : value },
                  ["serie", "turma", "page"]
                )
              }
              disabled={!filters.municipio || loadingFilters.escolas}
            >
              <SelectTrigger id="rg-escola">
                <SelectValue placeholder="Todas as escolas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {schools.map((escola) => (
                  <SelectItem key={escola.id} value={escola.id}>
                    {escola.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rg-serie">Série</Label>
            <Select
              value={filters.serie || "all"}
              onValueChange={(value) =>
                setFilters({ serie: value === "all" ? "" : value }, ["turma", "page"])
              }
              disabled={!filters.escola || loadingFilters.series}
            >
              <SelectTrigger id="rg-serie">
                <SelectValue placeholder={!filters.escola ? "Selecione a escola" : "Todas as séries"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {series.map((serie) => (
                  <SelectItem key={serie.id} value={serie.id}>
                    {serie.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rg-turma">Turma</Label>
            <Select
              value={filters.turma || "all"}
              onValueChange={(value) =>
                setFilters({ turma: value === "all" ? "" : value }, ["page"])
              }
              disabled={!filters.serie || loadingFilters.turmas}
            >
              <SelectTrigger id="rg-turma">
                <SelectValue placeholder={!filters.serie ? "Selecione a série" : "Todas as turmas"} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {turmas.map((turma) => (
                  <SelectItem key={turma.id} value={turma.id}>
                    {turma.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="rg-turno">Turno</Label>
            <Select
              value={turnoFilter || "all"}
              onValueChange={(value) =>
                setFilters({ turno: value === "all" ? "" : value }, ["page"])
              }
            >
              <SelectTrigger id="rg-turno">
                <SelectValue placeholder="Todos os turnos" />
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
              disabled={!requestFilters || rankingInitialLoading || exporting}
            >
              {exporting || rankingInitialLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Exportar PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {!requestFilters ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Selecione o município e ao menos um {instrumentSingular} para ver o ranking geral.
          </CardContent>
        </Card>
      ) : (
        <ConsolidatedGeneralRankingPanel
          data={rankingQuery.data}
          isLoading={rankingInitialLoading}
          isRefreshing={rankingRefreshing}
          errorMessage={rankingError}
          page={page}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
