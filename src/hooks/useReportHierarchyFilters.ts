import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { normalizeResultsPeriodYm } from "@/utils/resultsPeriod";
import {
  EvaluationResultsApiService,
  REPORT_ENTITY_TYPE_ANSWER_SHEET,
  type ReportEntityTypeQuery,
} from "@/services/evaluation/evaluationResultsApi";
import { useToast } from "@/hooks/use-toast";
import {
  buildPickerContextLines,
  toInstrumentPickerItems,
  toInstrumentPickerSeries,
} from "@/components/filters/instrumentPickerHelpers";
import type {
  InstrumentPickerItem,
  InstrumentPickerSeriesOption,
} from "@/components/filters/InstrumentPickerModal";
import { formatCycleTitle } from "@/lib/applicationCycle";
import { useSchoolYear } from "@/hooks/useSchoolYear";

export interface ReportFilterState {
  id: string;
  name: string;
  uf: string;
}

export interface ReportFilterMunicipality {
  id: string;
  name: string;
  state: string;
}

export interface ReportFilterSchool {
  id: string;
  name: string;
  municipality: string;
}

interface Evaluation {
  id: string;
  titulo: string;
  disciplina: string;
  disciplinas?: string[];
  status: string;
  data_aplicacao: string;
}

export type UseReportHierarchyFiltersParams = {
  selectedState: string;
  selectedMunicipality: string;
  selectedSchool: string;
  selectedEvaluation: string;
  selectedPeriod?: string;
  onMunicipalityChange: (municipality: string) => void;
  onSchoolChange: (school: string) => void;
  onEvaluationChange: (evaluation: string) => void;
  isLoadingFilters: boolean;
  onLoadingChange: (loading: boolean) => void;
  userRole?: string;
  canSelectState?: boolean;
  canSelectMunicipality?: boolean;
  canSelectSchool?: boolean;
  fallbackSchools?: Array<{
    id: string;
    name: string;
    municipalityId?: string;
  }>;
  loadSchoolsAfterEvaluation?: boolean;
  reportEntityType?: ReportEntityTypeQuery;
  adminCityIdQuery?: string;
  showAreaTypeFilter?: boolean;
  selectedAreaType?: string;
};

export type UseReportHierarchyFiltersResult = {
  states: ReportFilterState[];
  municipalities: ReportFilterMunicipality[];
  schools: ReportFilterSchool[];
  statesForSelect: ReportFilterState[];
  municipalitiesForSelect: ReportFilterMunicipality[];
  schoolsForSelect: ReportFilterSchool[];
  mustSelectSpecificSchool: boolean;
  isAnswerSheetReport: boolean;
  evaluationFilterLabel: string;
  evaluationPlaceholder: string;
  evaluationPickerItems: InstrumentPickerItem[];
  modalEvaluationPickerItems: InstrumentPickerItem[];
  evaluationSeriesOptions: InstrumentPickerSeriesOption[];
  evaluationPickerContextLines: string[];
  evaluationPickerDisabled: boolean;
  evaluationPickerDisabledWithSchool: boolean;
  modalPickerLoading: boolean;
  fetchEvaluations: (
    modalFilters?: { serieFiltro: string; nome: string },
    forModal?: boolean
  ) => Promise<void>;
  schoolSelectDisabled: boolean;
};

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Carrega hierarquia de filtros (estado → município → avaliação/escola)
 * de forma controlada — a página mantém selected* e callbacks.
 */
export function useReportHierarchyFilters({
  selectedState,
  selectedMunicipality,
  selectedSchool,
  selectedEvaluation,
  selectedPeriod = "all",
  onMunicipalityChange,
  onSchoolChange,
  onEvaluationChange,
  isLoadingFilters,
  onLoadingChange,
  userRole,
  canSelectMunicipality = true,
  fallbackSchools = [],
  loadSchoolsAfterEvaluation = false,
  reportEntityType,
  adminCityIdQuery,
  showAreaTypeFilter = false,
  selectedAreaType = "all",
}: UseReportHierarchyFiltersParams): UseReportHierarchyFiltersResult {
  const { toast } = useToast();
  const [schoolYear] = useSchoolYear();

  const periodoForApi = useMemo(() => {
    if (selectedPeriod === "all") return undefined;
    const n = normalizeResultsPeriodYm(selectedPeriod);
    return n === "all" ? undefined : n;
  }, [selectedPeriod]);

  const isAnswerSheetReport = reportEntityType === REPORT_ENTITY_TYPE_ANSWER_SHEET;
  const evaluationFilterLabel = isAnswerSheetReport ? "Cartão resposta" : "Avaliações";
  const evaluationPlaceholder = isAnswerSheetReport
    ? "Selecione o cartão resposta"
    : "Selecione a avaliação";

  const schoolsRequestIdRef = useRef(0);
  const evaluationsRequestIdRef = useRef(0);

  const [states, setStates] = useState<ReportFilterState[]>([]);
  const [municipalities, setMunicipalities] = useState<ReportFilterMunicipality[]>([]);
  const [schools, setSchools] = useState<ReportFilterSchool[]>([]);
  const [evaluationsByMunicipality, setEvaluationsByMunicipality] = useState<Evaluation[]>([]);
  const [modalPickerEvaluations, setModalPickerEvaluations] = useState<Evaluation[]>([]);
  const [seriesDisponiveis, setSeriesDisponiveis] = useState<Array<{ id: string; nome: string }>>([]);
  const [modalSeriesDisponiveis, setModalSeriesDisponiveis] = useState<
    Array<{ id: string; nome: string }>
  >([]);
  const [modalPickerLoading, setModalPickerLoading] = useState(false);

  const normalizedRole = (userRole ?? "").toLowerCase();
  const mustSelectSpecificSchool = ["diretor", "coordenador", "professor"].includes(normalizedRole);

  const onMunicipalityChangeRef = useRef(onMunicipalityChange);
  const onSchoolChangeRef = useRef(onSchoolChange);
  const onEvaluationChangeRef = useRef(onEvaluationChange);

  useEffect(() => {
    onMunicipalityChangeRef.current = onMunicipalityChange;
  }, [onMunicipalityChange]);

  useEffect(() => {
    onSchoolChangeRef.current = onSchoolChange;
  }, [onSchoolChange]);

  useEffect(() => {
    onEvaluationChangeRef.current = onEvaluationChange;
  }, [onEvaluationChange]);

  const statesForSelect = useMemo(() => {
    if (selectedState === "all") return states;
    const exists = states.some((s) => s.id === selectedState);
    if (exists) return states;
    return [...states, { id: selectedState, name: "Carregando…", uf: selectedState }];
  }, [states, selectedState]);

  const municipalitiesForSelect = useMemo(() => {
    if (selectedMunicipality === "all") return municipalities;
    const exists = municipalities.some((m) => m.id === selectedMunicipality);
    if (exists) return municipalities;
    return [
      ...municipalities,
      { id: selectedMunicipality, name: "Carregando…", state: selectedState },
    ];
  }, [municipalities, selectedMunicipality, selectedState]);

  const schoolsForSelect = useMemo(() => {
    if (selectedSchool === "all") return schools;
    const exists = schools.some((s) => s.id === selectedSchool);
    if (exists) return schools;
    return [
      ...schools,
      { id: selectedSchool, name: "Carregando…", municipality: selectedMunicipality },
    ];
  }, [schools, selectedSchool, selectedMunicipality]);

  const periodResetInitRef = useRef(false);
  useEffect(() => {
    if (!periodResetInitRef.current) {
      periodResetInitRef.current = true;
      return;
    }
    onEvaluationChangeRef.current("all");
    onSchoolChangeRef.current("all");
  }, [selectedPeriod]);

  const loadInitialFilters = useCallback(async () => {
    try {
      onLoadingChange(true);
      const statesData = await EvaluationResultsApiService.getFilterStates(
        reportEntityType,
        adminCityIdQuery,
        periodoForApi
      );
      setStates(
        statesData.map((state) => ({
          id: state.id,
          name: state.nome,
          uf: state.id,
        }))
      );
    } catch {
      toast({
        title: "Erro ao carregar filtros",
        description: "Não foi possível carregar os filtros. Tente novamente.",
        variant: "destructive",
      });
    } finally {
      onLoadingChange(false);
    }
  }, [toast, onLoadingChange, reportEntityType, adminCityIdQuery, periodoForApi]);

  useEffect(() => {
    void loadInitialFilters();
  }, [loadInitialFilters]);

  useEffect(() => {
    const loadMunicipalities = async () => {
      if (selectedState !== "all") {
        try {
          onLoadingChange(true);
          const municipalitiesData = await EvaluationResultsApiService.getFilterMunicipalities(
            selectedState,
            reportEntityType,
            adminCityIdQuery,
            periodoForApi
          );
          const formattedMunicipalities = municipalitiesData.map((municipality) => ({
            id: municipality.id,
            name: municipality.nome,
            state: selectedState,
          }));
          setMunicipalities(formattedMunicipalities);
          setSchools([]);
          setEvaluationsByMunicipality([]);

          const municipalityExists = formattedMunicipalities.some(
            (municipality) => municipality.id === selectedMunicipality
          );

          if (!municipalityExists && canSelectMunicipality) {
            onMunicipalityChangeRef.current("all");
            onSchoolChangeRef.current("all");
            onEvaluationChangeRef.current("all");
          }
        } catch {
          // Silenciar
        } finally {
          onLoadingChange(false);
        }
      } else {
        setMunicipalities([]);
        setSchools([]);
        setEvaluationsByMunicipality([]);
        if (canSelectMunicipality) {
          onMunicipalityChangeRef.current("all");
          onSchoolChangeRef.current("all");
          onEvaluationChangeRef.current("all");
        }
      }
    };

    void loadMunicipalities();
    // selectedMunicipality lido via closure para validar pré-seleção; não re-dispara o load.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- espelha FilterComponentAnalise
  }, [selectedState, canSelectMunicipality, reportEntityType, adminCityIdQuery, periodoForApi, onLoadingChange, schoolYear]);

  useEffect(() => {
    if (!loadSchoolsAfterEvaluation) return;

    const loadSchools = async () => {
      const requestId = ++schoolsRequestIdRef.current;

      if (
        selectedMunicipality !== "all" &&
        selectedState !== "all" &&
        selectedEvaluation !== "all"
      ) {
        try {
          onLoadingChange(true);
          const schoolsData = await withTimeout(
            EvaluationResultsApiService.getFilterSchoolsByEvaluation({
              estado: selectedState,
              municipio: selectedMunicipality,
              avaliacao: selectedEvaluation,
              ...(reportEntityType ? { report_entity_type: reportEntityType } : {}),
              ...(adminCityIdQuery ? { city_id: adminCityIdQuery } : {}),
              ...(periodoForApi ? { periodo: periodoForApi } : {}),
              ...(showAreaTypeFilter && selectedAreaType !== "all"
                ? { tipo_area: selectedAreaType }
                : {}),
            }),
            20000,
            "Tempo esgotado ao carregar escolas."
          );

          let formattedSchools = schoolsData.map((school) => ({
            id: school.id,
            name: school.nome,
            municipality: selectedMunicipality,
          }));

          if (
            !(showAreaTypeFilter && selectedAreaType !== "all") &&
            formattedSchools.length === 0 &&
            fallbackSchools.length > 0
          ) {
            const fallbackMatches = fallbackSchools.filter(
              (school) =>
                !school.municipalityId || school.municipalityId === selectedMunicipality
            );
            formattedSchools = fallbackMatches.map((school) => ({
              id: school.id,
              name: school.name,
              municipality: selectedMunicipality,
            }));
          } else if (
            !(showAreaTypeFilter && selectedAreaType !== "all") &&
            fallbackSchools.length > 0
          ) {
            const existingIds = new Set(formattedSchools.map((school) => school.id));
            fallbackSchools.forEach((fallbackSchool) => {
              const matchesMunicipality =
                !fallbackSchool.municipalityId ||
                fallbackSchool.municipalityId === selectedMunicipality;
              if (matchesMunicipality && !existingIds.has(fallbackSchool.id)) {
                formattedSchools.push({
                  id: fallbackSchool.id,
                  name: fallbackSchool.name,
                  municipality: selectedMunicipality,
                });
              }
            });
          }

          if (requestId === schoolsRequestIdRef.current) setSchools(formattedSchools);

          if (mustSelectSpecificSchool && formattedSchools.length > 0) {
            const alreadySelected = formattedSchools.some(
              (school) => school.id === selectedSchool
            );
            if (!alreadySelected) {
              onSchoolChangeRef.current(formattedSchools[0].id);
            }
          } else if (!mustSelectSpecificSchool) {
            const alreadySelected = formattedSchools.some(
              (school) => school.id === selectedSchool
            );
            if (!alreadySelected && selectedSchool !== "all") {
              onSchoolChangeRef.current("all");
            }
          }
        } catch {
          if (requestId === schoolsRequestIdRef.current) setSchools([]);
        } finally {
          onLoadingChange(false);
        }
      } else {
        if (requestId === schoolsRequestIdRef.current) setSchools([]);
        onSchoolChangeRef.current("all");
      }
    };

    void loadSchools();
  }, [
    selectedMunicipality,
    selectedState,
    selectedEvaluation,
    selectedSchool,
    mustSelectSpecificSchool,
    fallbackSchools,
    loadSchoolsAfterEvaluation,
    reportEntityType,
    adminCityIdQuery,
    periodoForApi,
    onLoadingChange,
    selectedAreaType,
    showAreaTypeFilter,
    schoolYear,
  ]);

  useEffect(() => {
    if (loadSchoolsAfterEvaluation) return;

    const loadSchools = async () => {
      const requestId = ++schoolsRequestIdRef.current;

      if (selectedMunicipality !== "all" && selectedState !== "all") {
        try {
          onLoadingChange(true);
          const schoolsData = await withTimeout(
            EvaluationResultsApiService.getFilterSchools({
              municipio: selectedMunicipality,
              estado: selectedState,
              ...(reportEntityType ? { report_entity_type: reportEntityType } : {}),
              ...(adminCityIdQuery ? { city_id: adminCityIdQuery } : {}),
              ...(periodoForApi ? { periodo: periodoForApi } : {}),
              ...(showAreaTypeFilter && selectedAreaType !== "all"
                ? { tipo_area: selectedAreaType }
                : {}),
            }),
            20000,
            "Tempo esgotado ao carregar escolas."
          );

          let formattedSchools = schoolsData.map((school) => ({
            id: school.id,
            name: school.nome,
            municipality: selectedMunicipality,
          }));

          if (
            !(showAreaTypeFilter && selectedAreaType !== "all") &&
            formattedSchools.length === 0 &&
            fallbackSchools.length > 0
          ) {
            const fallbackMatches = fallbackSchools.filter(
              (school) =>
                !school.municipalityId || school.municipalityId === selectedMunicipality
            );
            formattedSchools = fallbackMatches.map((school) => ({
              id: school.id,
              name: school.name,
              municipality: selectedMunicipality,
            }));
          } else if (
            !(showAreaTypeFilter && selectedAreaType !== "all") &&
            fallbackSchools.length > 0
          ) {
            const existingIds = new Set(formattedSchools.map((school) => school.id));
            fallbackSchools.forEach((fallbackSchool) => {
              const matchesMunicipality =
                !fallbackSchool.municipalityId ||
                fallbackSchool.municipalityId === selectedMunicipality;
              if (matchesMunicipality && !existingIds.has(fallbackSchool.id)) {
                formattedSchools.push({
                  id: fallbackSchool.id,
                  name: fallbackSchool.name,
                  municipality: selectedMunicipality,
                });
              }
            });
          }

          if (requestId === schoolsRequestIdRef.current) setSchools(formattedSchools);
          setEvaluationsByMunicipality([]);

          if (mustSelectSpecificSchool && formattedSchools.length > 0) {
            const alreadySelected = formattedSchools.some(
              (school) => school.id === selectedSchool
            );
            if (!alreadySelected) {
              onSchoolChangeRef.current(formattedSchools[0].id);
              onEvaluationChangeRef.current("all");
            }
          } else if (!mustSelectSpecificSchool) {
            const alreadySelected = formattedSchools.some(
              (school) => school.id === selectedSchool
            );
            if (!alreadySelected && selectedSchool !== "all") {
              onSchoolChangeRef.current("all");
              onEvaluationChangeRef.current("all");
            }
          }
        } catch {
          if (requestId === schoolsRequestIdRef.current) setSchools([]);
        } finally {
          onLoadingChange(false);
        }
      } else {
        if (requestId === schoolsRequestIdRef.current) setSchools([]);
        setEvaluationsByMunicipality([]);
        onSchoolChangeRef.current("all");
        onEvaluationChangeRef.current("all");
      }
    };

    void loadSchools();
  }, [
    selectedMunicipality,
    selectedState,
    selectedSchool,
    mustSelectSpecificSchool,
    fallbackSchools,
    loadSchoolsAfterEvaluation,
    reportEntityType,
    adminCityIdQuery,
    periodoForApi,
    onLoadingChange,
    selectedAreaType,
    showAreaTypeFilter,
    schoolYear,
  ]);

  const mapEvaluationsResponse = useCallback(
    (
      evaluationsData: Array<{
        id: string;
        titulo: string;
        disciplina?: string;
        disciplinas?: string[];
        year?: number;
      }>
    ) =>
      evaluationsData.map((evaluation) => ({
        id: evaluation.id,
        titulo: formatCycleTitle(evaluation.titulo, evaluation.year ?? schoolYear),
        disciplina: evaluation.disciplina ?? "",
        disciplinas: evaluation.disciplinas,
        status: "concluida",
        data_aplicacao: new Date().toISOString(),
      })),
    [schoolYear]
  );

  const fetchEvaluations = useCallback(
    async (modalFilters?: { serieFiltro: string; nome: string }, forModal = false) => {
      const requestId = ++evaluationsRequestIdRef.current;
      const geoReady = selectedState !== "all" && selectedMunicipality !== "all";
      if (!geoReady) {
        if (requestId === evaluationsRequestIdRef.current) {
          setEvaluationsByMunicipality([]);
          setSeriesDisponiveis([]);
        }
        onEvaluationChangeRef.current("all");
        return;
      }

      const baseFilters = {
        estado: selectedState,
        municipio: selectedMunicipality,
        ...(!forModal && !loadSchoolsAfterEvaluation && selectedSchool !== "all"
          ? { escola: selectedSchool }
          : {}),
        ...(reportEntityType ? { report_entity_type: reportEntityType } : {}),
        ...(adminCityIdQuery ? { city_id: adminCityIdQuery } : {}),
        ...(periodoForApi ? { periodo: periodoForApi } : {}),
        ...(modalFilters?.serieFiltro && modalFilters.serieFiltro !== "all"
          ? { serie_filtro: modalFilters.serieFiltro }
          : {}),
        ...(modalFilters?.nome?.trim() ? { nome: modalFilters.nome.trim() } : {}),
      };

      try {
        if (forModal) setModalPickerLoading(true);
        else onLoadingChange(true);

        const { evaluations, seriesDisponiveis: series } = await withTimeout(
          EvaluationResultsApiService.getFilterEvaluationsWithSeries(baseFilters),
          20000,
          "Tempo esgotado ao carregar avaliações."
        );
        const mappedEvaluations = mapEvaluationsResponse(evaluations);
        if (requestId === evaluationsRequestIdRef.current) {
          if (forModal) {
            setModalPickerEvaluations(mappedEvaluations);
            if (!modalFilters) setModalSeriesDisponiveis(series);
          } else {
            setEvaluationsByMunicipality(mappedEvaluations);
            if (!modalFilters) setSeriesDisponiveis(series);
          }
        }
        if (!forModal) {
          const evaluationExists = mappedEvaluations.some(
            (evaluation) => evaluation.id === selectedEvaluation
          );
          if (!evaluationExists && selectedEvaluation !== "all") {
            onEvaluationChangeRef.current("all");
          }
        }
      } catch {
        if (requestId === evaluationsRequestIdRef.current) setEvaluationsByMunicipality([]);
      } finally {
        if (forModal) setModalPickerLoading(false);
        else onLoadingChange(false);
      }
    },
    [
      selectedState,
      selectedMunicipality,
      selectedSchool,
      loadSchoolsAfterEvaluation,
      reportEntityType,
      adminCityIdQuery,
      periodoForApi,
      mapEvaluationsResponse,
      selectedEvaluation,
      onLoadingChange,
      schoolYear,
    ]
  );

  useEffect(() => {
    void fetchEvaluations();
  }, [fetchEvaluations]);

  const evaluationPickerItems = useMemo(() => {
    const base = toInstrumentPickerItems(evaluationsByMunicipality);
    if (
      selectedEvaluation === "all" ||
      !selectedEvaluation ||
      base.some((item) => item.id === selectedEvaluation)
    ) {
      return base;
    }
    const selected = modalPickerEvaluations.find((e) => e.id === selectedEvaluation);
    return selected ? [...base, ...toInstrumentPickerItems([selected])] : base;
  }, [evaluationsByMunicipality, modalPickerEvaluations, selectedEvaluation]);

  const modalEvaluationPickerItems = useMemo(
    () =>
      toInstrumentPickerItems(
        modalPickerEvaluations.length > 0 ? modalPickerEvaluations : evaluationsByMunicipality
      ),
    [modalPickerEvaluations, evaluationsByMunicipality]
  );

  const evaluationSeriesOptions = useMemo(
    () =>
      toInstrumentPickerSeries(
        modalSeriesDisponiveis.length > 0 ? modalSeriesDisponiveis : seriesDisponiveis
      ),
    [modalSeriesDisponiveis, seriesDisponiveis]
  );

  const evaluationPickerDisabled =
    isLoadingFilters || selectedState === "all" || selectedMunicipality === "all";

  const evaluationPickerDisabledWithSchool =
    evaluationPickerDisabled ||
    (!loadSchoolsAfterEvaluation && mustSelectSpecificSchool && selectedSchool === "all");

  const evaluationPickerContextLines = useMemo(
    () =>
      buildPickerContextLines({
        estado: statesForSelect.find((s) => s.id === selectedState)?.name ?? selectedState,
        municipio:
          municipalitiesForSelect.find((m) => m.id === selectedMunicipality)?.name ??
          selectedMunicipality,
        escola:
          !loadSchoolsAfterEvaluation && selectedSchool !== "all"
            ? schoolsForSelect.find((s) => s.id === selectedSchool)?.name ?? selectedSchool
            : undefined,
        periodo:
          selectedPeriod !== "all"
            ? normalizeResultsPeriodYm(selectedPeriod) !== "all"
              ? normalizeResultsPeriodYm(selectedPeriod)
              : selectedPeriod
            : undefined,
      }),
    [
      statesForSelect,
      selectedState,
      municipalitiesForSelect,
      selectedMunicipality,
      loadSchoolsAfterEvaluation,
      selectedSchool,
      schoolsForSelect,
      selectedPeriod,
    ]
  );

  const schoolSelectDisabled =
    isLoadingFilters ||
    selectedMunicipality === "all" ||
    (loadSchoolsAfterEvaluation && selectedEvaluation === "all");

  return {
    states,
    municipalities,
    schools,
    statesForSelect,
    municipalitiesForSelect,
    schoolsForSelect,
    mustSelectSpecificSchool,
    isAnswerSheetReport,
    evaluationFilterLabel,
    evaluationPlaceholder,
    evaluationPickerItems,
    modalEvaluationPickerItems,
    evaluationSeriesOptions,
    evaluationPickerContextLines,
    evaluationPickerDisabled,
    evaluationPickerDisabledWithSchool,
    modalPickerLoading,
    fetchEvaluations,
    schoolSelectDisabled,
  };
}
