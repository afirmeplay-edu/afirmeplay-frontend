import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Activity, ClipboardCheck, Download, Filter, RefreshCw, TrendingUp, UserX, Users } from "lucide-react";
import { InstrumentPickerField } from "@/components/filters";
import {
  buildPickerContextLines,
  toInstrumentPickerSeries,
} from "@/components/filters/instrumentPickerHelpers";
import type { InstrumentPickerItem } from "@/components/filters";
import {
  subjectiveTestApi,
  parseSubjectiveTurmaFilterValue,
  subjectiveTurmaFilterValue,
  type SubjectiveDashboardResponse,
  type SubjectiveFilterEntity,
  type SubjectiveFilterEvaluation,
  type SubjectiveSaebLevel,
} from "@/services/evaluation/subjectiveTestApi";
import {
  buildSubjectiveDashboardTableItems,
  generateSubjectiveDashboardPdf,
  type SubjectiveStudentSortMode,
} from "@/services/reports/subjectiveDashboardPdf";
import { generateSubjectiveCorrectionResponsesPdf } from "@/services/reports/subjectiveCorrectionResponsesPdf";
import { RUBRIC_COLORS, SAEB_LEVELS, saebFromLevel } from "@/lib/subjectiveSaeb";
import { DEFAULT_RUBRIC_MARKS } from "@/lib/subjectiveRubric";
import { DisciplineTag } from "@/components/ui/discipline-tag";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Tooltip as UiTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const SKILL_AXIS_FULL_LABEL_LIMIT = 8;
const SKILL_AXIS_MIN_PX_PER_TICK = 72;

/** Quebra rótulo do eixo X em até 3 linhas por palavra; excedente vira "…". */
function wrapSkillAxisLabel(text: string, maxCharsPerLine = 14, maxLines = 3): string[] {
  const normalized = String(text || "").trim().replace(/\s+/g, " ");
  if (!normalized) return ["—"];
  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";
  let overflow = false;

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }
    if (current) {
      if (lines.length + 1 >= maxLines) {
        overflow = true;
        break;
      }
      lines.push(current);
      current = "";
      i -= 1;
      continue;
    }
    lines.push(word.slice(0, maxCharsPerLine));
    overflow = word.length > maxCharsPerLine || i < words.length - 1;
    if (lines.length >= maxLines) {
      overflow = overflow || i < words.length - 1 || word.length > maxCharsPerLine;
      current = "";
      break;
    }
    current = "";
  }
  if (current) {
    if (lines.length < maxLines) lines.push(current);
    else overflow = true;
  }
  if (overflow && lines.length > 0) {
    const last = lines[lines.length - 1].replace(/\s+$/g, "");
    lines[lines.length - 1] = `${last.slice(0, Math.max(1, maxCharsPerLine - 1))}…`;
  }
  return lines.slice(0, maxLines);
}

function SkillAxisTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: string };
  useShortLabels?: boolean;
}) {
  const { x = 0, y = 0, payload, useShortLabels } = props;
  const raw = String(payload?.value || "");
  const lines = useShortLabels ? [raw] : wrapSkillAxisLabel(raw);
  return (
    <g transform={`translate(${x},${y})`}>
      {lines.map((line, idx) => (
        <text
          key={`${line}-${idx}`}
          x={0}
          y={0}
          dy={12 + idx * 11}
          textAnchor="middle"
          fill="currentColor"
          className="fill-muted-foreground"
          fontSize={10}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function evaluationSubjectName(e?: SubjectiveFilterEvaluation | null): string | undefined {
  if (!e) return undefined;
  const fromSubject = e.subject?.name?.trim();
  if (fromSubject) return fromSubject;
  const fromDisciplina = e.disciplina?.trim();
  return fromDisciplina || undefined;
}

function toPickerItems(evaluations: SubjectiveFilterEvaluation[]): InstrumentPickerItem[] {
  return evaluations.map((e) => {
    const disciplina = evaluationSubjectName(e);
    const typeBadge = e.test_type?.trim() || undefined;
    const badges = [disciplina, typeBadge].filter((b): b is string => Boolean(b));
    return {
      id: e.id,
      label: e.titulo || "—",
      badge: disciplina,
      badges,
      subtitle: disciplina,
    };
  });
}

const SubjectiveDashboard = () => {
  const { toast } = useToast();
  const [selectedState, setSelectedState] = useState("all");
  const [selectedMunicipality, setSelectedMunicipality] = useState("all");
  const [selectedSchool, setSelectedSchool] = useState("all");
  const [selectedGrade, setSelectedGrade] = useState("all");
  const [gradeTouched, setGradeTouched] = useState(false);
  const [selectedEvaluation, setSelectedEvaluation] = useState("");
  const [selectedClass, setSelectedClass] = useState("all");

  const [states, setStates] = useState<SubjectiveFilterEntity[]>([]);
  const [municipalities, setMunicipalities] = useState<SubjectiveFilterEntity[]>([]);
  const [schools, setSchools] = useState<SubjectiveFilterEntity[]>([]);
  const [grades, setGrades] = useState<SubjectiveFilterEntity[]>([]);
  const [evaluations, setEvaluations] = useState<SubjectiveFilterEvaluation[]>([]);
  const [classes, setClasses] = useState<SubjectiveFilterEntity[]>([]);
  const [escolaPreSelecionada, setEscolaPreSelecionada] = useState<string | null>(null);

  const [modalSerieFiltro, setModalSerieFiltro] = useState("all");
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [loadingDash, setLoadingDash] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isExportingResponses, setIsExportingResponses] = useState(false);
  const [dash, setDash] = useState<SubjectiveDashboardResponse | null>(null);
  const [studentSortMode, setStudentSortMode] = useState<SubjectiveStudentSortMode>("name");
  const skillChartRef = useRef<HTMLDivElement | null>(null);
  const [skillChartWidth, setSkillChartWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const filtersRequestIdRef = useRef(0);
  const schoolLocked = Boolean(escolaPreSelecionada);
  const schoolsForSelect = useMemo(() => {
    if (selectedSchool === "all") return schools;
    if (schools.some((s) => s.id === selectedSchool)) return schools;
    const preName =
      schools.find((s) => s.id === selectedSchool)?.nome ||
      (escolaPreSelecionada === selectedSchool ? "Escola vinculada" : "Carregando…");
    return [...schools, { id: selectedSchool, nome: preName }];
  }, [schools, selectedSchool, escolaPreSelecionada]);

  const resetFromMunicipality = useCallback(() => {
    setSelectedSchool("all");
    setSelectedGrade("all");
    setGradeTouched(false);
    setSelectedEvaluation("");
    setSelectedClass("all");
    setEscolaPreSelecionada(null);
    setSchools([]);
    setGrades([]);
    setEvaluations([]);
    setClasses([]);
  }, []);

  const resetFromSchool = useCallback(() => {
    setSelectedGrade("all");
    setGradeTouched(false);
    setSelectedEvaluation("");
    setSelectedClass("all");
  }, []);

  const resetFromGrade = useCallback(() => {
    setSelectedEvaluation("");
    setSelectedClass("all");
  }, []);

  const resetFromEvaluation = useCallback(() => {
    setSelectedClass("all");
  }, []);

  // Cascata: GET /subjective-tests/opcoes-filtros
  useEffect(() => {
    const requestId = ++filtersRequestIdRef.current;
    let active = true;

    const load = async () => {
      setLoadingFilters(true);
      try {
        const opts = await subjectiveTestApi.getFilterOptions({
          estado: selectedState,
          municipio: selectedMunicipality,
          escola: selectedSchool,
          serie: selectedGrade,
          avaliacao: selectedEvaluation || undefined,
        });

        if (!active || requestId !== filtersRequestIdRef.current) return;

        if (opts.error) {
          setError(opts.error);
        } else {
          setError((prev) =>
            prev === "Não foi possível carregar os filtros." ? null : prev
          );
        }

        setStates(opts.estados || []);
        setMunicipalities(opts.municipios || []);
        setSchools(opts.escolas || []);
        setGrades(opts.series || []);
        setEvaluations(opts.avaliacoes || []);
        setClasses(opts.turmas || []);

        const pre = opts.escola_pre_selecionada ? String(opts.escola_pre_selecionada) : null;
        setEscolaPreSelecionada(pre);

        if (pre && selectedMunicipality !== "all" && selectedSchool !== pre) {
          setSelectedSchool(pre);
        }

        if (
          selectedEvaluation &&
          !(opts.avaliacoes || []).some((a) => a.id === selectedEvaluation)
        ) {
          setSelectedEvaluation("");
          setSelectedClass("all");
        } else if (
          selectedClass !== "all" &&
          !(opts.turmas || []).some((t) => subjectiveTurmaFilterValue(t) === selectedClass)
        ) {
          setSelectedClass("all");
        }
      } catch (err) {
        console.error(err);
        if (active && requestId === filtersRequestIdRef.current) {
          setError("Não foi possível carregar os filtros.");
          if (selectedState === "all") setStates([]);
          if (selectedMunicipality === "all") {
            setMunicipalities([]);
            setSchools([]);
            setGrades([]);
            setEvaluations([]);
            setClasses([]);
          }
        }
      } finally {
        if (active && requestId === filtersRequestIdRef.current) {
          setLoadingFilters(false);
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [selectedState, selectedMunicipality, selectedSchool, selectedGrade, selectedEvaluation]);

  // Dashboard
  useEffect(() => {
    if (!selectedEvaluation || selectedMunicipality === "all") {
      setDash(null);
      return;
    }
    let active = true;
    setLoadingDash(true);
    setError(null);
    const turmaFiltro = selectedClass === "all" ? null : parseSubjectiveTurmaFilterValue(selectedClass);
    const schoolId = selectedSchool !== "all" ? selectedSchool : null;
    subjectiveTestApi
      .getDashboard(
        selectedEvaluation,
        turmaFiltro?.classId ?? null,
        selectedMunicipality,
        turmaFiltro?.subturmaId,
        schoolId
      )
      .then((data) => {
        if (active) setDash(data);
      })
      .catch((err) => {
        console.error(err);
        if (active) {
          setDash(null);
          setError("Não foi possível carregar o dashboard desta avaliação.");
        }
      })
      .finally(() => {
        if (active) setLoadingDash(false);
      });
    return () => {
      active = false;
    };
  }, [selectedEvaluation, selectedClass, selectedMunicipality, selectedSchool]);

  const pickerItems = useMemo(() => toPickerItems(evaluations), [evaluations]);

  const modalItems = useMemo(() => {
    if (modalSerieFiltro === "all") return pickerItems;
    return toPickerItems(evaluations.filter((e) => e.grade_id === modalSerieFiltro));
  }, [evaluations, modalSerieFiltro, pickerItems]);

  const seriesOptions = useMemo(() => toInstrumentPickerSeries(grades), [grades]);

  const contextLines = useMemo(
    () =>
      buildPickerContextLines({
        estado: states.find((s) => s.id === selectedState)?.nome,
        municipio: municipalities.find((m) => m.id === selectedMunicipality)?.nome,
        escola:
          selectedSchool !== "all"
            ? schools.find((s) => s.id === selectedSchool)?.nome
            : undefined,
      }),
    [states, municipalities, schools, selectedState, selectedMunicipality, selectedSchool]
  );

  const kpis = dash?.kpis;
  const hitInfo = saebFromLevel(kpis?.saeb_level, kpis?.saeb_label);
  const filtersReady = selectedState !== "all" && selectedMunicipality !== "all";
  const canLoadDashboard = filtersReady && Boolean(selectedEvaluation);
  const selectedEval = evaluations.find((e) => e.id === selectedEvaluation);
  const selectedEvalSubjectName =
    selectedEval ? evaluationSubjectName(selectedEval) : dash?.subjective_test?.subject?.name;
  const selectedEvalSubjectId =
    selectedEval?.subject?.id || selectedEval?.subject_id || dash?.subjective_test?.subject?.id;

  const scope = useMemo(
    () => {
      const evalItem = evaluations.find((e) => e.id === selectedEvaluation);
      return {
      estado: states.find((s) => s.id === selectedState)?.nome ?? "—",
      municipio: municipalities.find((m) => m.id === selectedMunicipality)?.nome ?? "—",
      escola:
        selectedSchool !== "all"
          ? schools.find((s) => s.id === selectedSchool)?.nome ?? "—"
          : "Todas",
      serie:
        selectedGrade !== "all"
          ? grades.find((g) => g.id === selectedGrade)?.nome ?? "—"
          : "Todas",
      avaliacao: evalItem?.titulo ?? "—",
      disciplina: evaluationSubjectName(evalItem) || dash?.subjective_test?.subject?.name || "—",
      turma:
        selectedClass !== "all"
          ? classes.find((c) => subjectiveTurmaFilterValue(c) === selectedClass)?.nome ?? "—"
          : "Todas",
    };
    },
    [
      states,
      municipalities,
      schools,
      grades,
      evaluations,
      classes,
      selectedState,
      selectedMunicipality,
      selectedSchool,
      selectedGrade,
      selectedEvaluation,
      selectedClass,
      dash,
    ]
  );

  const downloadPdf = async () => {
    if (!dash) return;
    try {
      setIsGeneratingPdf(true);
      const scopeSchools = (dash.scope?.schools || [])
        .map((s) => s.name?.trim())
        .filter((n): n is string => Boolean(n));
      const scopeGrades = (dash.scope?.grades || [])
        .map((g) => g.name?.trim())
        .filter((n): n is string => Boolean(n));
      const scopeClasses = (dash.scope?.classes || [])
        .map((c) => (c.name || c.class_name || "").trim())
        .filter(Boolean);
      await generateSubjectiveDashboardPdf(dash, {
        estado: states.find((s) => s.id === selectedState)?.nome,
        municipio:
          municipalities.find((m) => m.id === selectedMunicipality)?.nome ||
          dash.scope?.municipality?.name ||
          undefined,
        municipioId: selectedMunicipality !== "all" ? selectedMunicipality : null,
        escola:
          selectedSchool !== "all"
            ? schools.find((s) => s.id === selectedSchool)?.nome
            : undefined,
        escolas: selectedSchool === "all" ? scopeSchools : undefined,
        serie:
          selectedGrade !== "all"
            ? grades.find((g) => g.id === selectedGrade)?.nome
            : scopeGrades.length
              ? scopeGrades.join(", ")
              : "Todas",
        turma:
          selectedClass !== "all"
            ? classes.find((c) => subjectiveTurmaFilterValue(c) === selectedClass)?.nome
            : scopeClasses.length
              ? scopeClasses.join(", ")
              : "Todas as turmas",
        avaliacaoTitulo:
          evaluations.find((e) => e.id === selectedEvaluation)?.titulo ||
          dash.scope?.evaluation_title ||
          dash.subjective_test?.title,
        sortMode: studentSortMode,
      });
      toast({
        title: "Relatório baixado",
        description: "O PDF da análise subjetiva foi salvo no seu dispositivo.",
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Erro ao gerar PDF",
        description: "Não foi possível gerar o relatório no navegador. Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const downloadResponsesPdf = async () => {
    if (!dash?.students?.length || !dash.per_question?.length) {
      toast({
        title: "Sem respostas para exportar",
        description: "Selecione uma avaliação com lançamentos de alunos.",
        variant: "destructive",
      });
      return;
    }
    try {
      setIsExportingResponses(true);
      const turmaLabel =
        selectedClass !== "all"
          ? classes.find((c) => subjectiveTurmaFilterValue(c) === selectedClass)?.nome || "Turma"
          : "Todas as turmas";
      const scopeSchools = (dash.scope?.schools || [])
        .map((s) => s.name?.trim())
        .filter((n): n is string => Boolean(n));
      const scopeGrades = (dash.scope?.grades || [])
        .map((g) => g.name?.trim())
        .filter((n): n is string => Boolean(n));
      const scopeClasses = (dash.scope?.classes || [])
        .map((c) => (c.name || c.class_name || "").trim())
        .filter(Boolean);
      await generateSubjectiveCorrectionResponsesPdf({
        subjective_test: dash.subjective_test,
        class: { id: dash.filters.class_id || "all", name: turmaLabel },
        questions: dash.per_question.map((q) => ({
          id: q.id,
          number: q.number,
          code: q.code,
          skill_description: q.skill_description,
        })),
        students: dash.students.map((s) => ({
          id: s.id,
          name: s.name,
          registration: s.registration || "",
          present: s.present,
          results: s.results || {},
          school_id: s.school_id,
          school_name: s.school_name,
          class_id: s.class_id,
          class_name: s.class_name,
          subclass_name: s.subclass_name,
          evaluation:
            s.score_percentage != null
              ? {
                  score_percentage: s.score_percentage,
                  grade: 0,
                  proficiency: s.score_percentage,
                  classification: s.saeb_label || "",
                  correct_answers: 0,
                  total_questions: dash.per_question.length,
                  persisted: false,
                }
              : null,
        })),
        rubric_marks: dash.rubric_marks,
      }, {
        municipio:
          municipalities.find((m) => m.id === selectedMunicipality)?.nome ||
          dash.scope?.municipality?.name ||
          undefined,
        municipioId: selectedMunicipality !== "all" ? selectedMunicipality : null,
        escola: selectedSchool !== "all" ? schools.find((s) => s.id === selectedSchool)?.nome : undefined,
        escolas: selectedSchool === "all" ? scopeSchools : undefined,
        serie:
          selectedGrade !== "all"
            ? grades.find((g) => g.id === selectedGrade)?.nome
            : scopeGrades.length
              ? scopeGrades.join(", ")
              : undefined,
        turma: turmaLabel,
        turmas: selectedClass === "all" ? scopeClasses : undefined,
        avaliacaoTitulo:
          evaluations.find((e) => e.id === selectedEvaluation)?.titulo ||
          dash.scope?.evaluation_title ||
          dash.subjective_test?.title,
      });
      toast({
        title: "Respostas exportadas",
        description: "O PDF com as respostas dos alunos foi baixado.",
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Erro ao exportar respostas",
        description: "Não foi possível gerar o relatório de respostas.",
        variant: "destructive",
      });
    } finally {
      setIsExportingResponses(false);
    }
  };

  const activeMarks = dash?.rubric_marks?.length ? dash.rubric_marks : DEFAULT_RUBRIC_MARKS;

  const distData = useMemo(() => {
    if (dash?.distribution?.length) {
      return dash.distribution.map((d) => ({
        name: d.label || d.name,
        key: d.code || d.name,
        value: d.value,
        pct: d.pct,
        color: d.color || "#94a3b8",
      }));
    }
    const totals = dash?.totals;
    if (!totals) return [];
    const total = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
    return activeMarks.map((m) => ({
      name: m.label,
      key: m.code,
      value: totals[m.code] || 0,
      pct: Math.round(((totals[m.code] || 0) / total) * 100),
      color: m.color,
    }));
  }, [dash, activeMarks]);

  const chartByQuestion = useMemo(
    () =>
      (dash?.per_question || []).map((q) => {
        const skillName = String(q.code || "").trim() || `Q${q.number}`;
        const shortLabel = `Q${q.number}`;
        const row: Record<string, string | number> = {
          codigo: skillName,
          shortLabel,
          skillName,
          number: q.number,
        };
        for (const m of activeMarks) {
          row[m.code] = q.counts?.[m.code] ?? (q as Record<string, number>)[m.code] ?? 0;
        }
        return row;
      }),
    [dash, activeMarks]
  );

  const useShortSkillAxis = useMemo(() => {
    const n = chartByQuestion.length;
    if (n === 0) return false;
    if (n > SKILL_AXIS_FULL_LABEL_LIMIT) return true;
    if (skillChartWidth > 0 && skillChartWidth / n < SKILL_AXIS_MIN_PX_PER_TICK) return true;
    return false;
  }, [chartByQuestion.length, skillChartWidth]);

  const skillChartData = useMemo(
    () =>
      chartByQuestion.map((row) => ({
        ...row,
        axisLabel: useShortSkillAxis ? String(row.shortLabel) : String(row.skillName),
      })),
    [chartByQuestion, useShortSkillAxis]
  );

  useLayoutEffect(() => {
    const el = skillChartRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setSkillChartWidth(el.clientWidth || 0);
    update();
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, [dash?.per_question?.length]);

  const radarData = useMemo(
    () =>
      (dash?.per_question || []).map((q) => ({
        skill: q.code || `Q${q.number}`,
        desempenho: q.hit_rate_pct,
      })),
    [dash]
  );

  const lineData = useMemo(
    () =>
      (dash?.students || [])
        .filter((s) => s.present && s.score_percentage != null)
        .map((s, i) => ({
          ordem: i + 1,
          nome: s.name,
          percentual: s.score_percentage as number,
        })),
    [dash]
  );

  const studentSaebCounts = dash?.student_saeb_levels;
  const studentsByLevel = dash?.students_by_saeb_level;
  const saebTotalStudents =
    (studentSaebCounts?.abaixo || 0) +
      (studentSaebCounts?.basico || 0) +
      (studentSaebCounts?.adequado || 0) +
      (studentSaebCounts?.avancado || 0) || 1;

  const multiSchoolScope = useMemo(() => {
    if (selectedSchool !== "all") return false;
    const scopeCount = (dash?.scope?.schools || []).filter((s) => s.id || s.name).length;
    if (scopeCount > 1) return true;
    const fromStudents = new Set(
      (dash?.students || [])
        .map((s) => String(s.school_id || s.school_name || "").trim())
        .filter(Boolean)
    );
    return fromStudents.size > 1;
  }, [dash?.scope?.schools, dash?.students, selectedSchool]);

  useEffect(() => {
    if (!multiSchoolScope && studentSortMode === "ranking_by_school") {
      setStudentSortMode("ranking");
    }
  }, [multiSchoolScope, studentSortMode]);

  const studentsTableItems = useMemo(
    () => buildSubjectiveDashboardTableItems(dash?.students, studentSortMode),
    [dash?.students, studentSortMode]
  );
  const showPositionColumn = studentSortMode === "ranking" || studentSortMode === "ranking_by_school";
  const getStudentsForLevel = (level: SubjectiveSaebLevel) => studentsByLevel?.[level] || [];

  return (
    <div className="container mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
            <ClipboardCheck className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            Análise de Avaliações Subjetivas
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base max-w-2xl">
            Acompanhe desempenho por habilidade e turma. Selecione uma avaliação para explorar os
            resultados.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => void downloadResponsesPdf()}
            disabled={!dash || loadingDash || isExportingResponses || !(dash.students?.length)}
            className="flex items-center gap-2"
          >
            {isExportingResponses ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Exportando...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Exportar respostas
              </>
            )}
          </Button>
          <Button
            onClick={() => void downloadPdf()}
            disabled={!dash || loadingDash || isGeneratingPdf}
            className="flex items-center gap-2"
          >
            {isGeneratingPdf ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Baixando relatório...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Baixar relatório
              </>
            )}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="h-4 w-4" />
            Filtros
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <label className="text-sm font-medium">Estado</label>
              <Select
                value={selectedState}
                onValueChange={(v) => {
                  setSelectedState(v);
                  setSelectedMunicipality("all");
                  resetFromMunicipality();
                }}
                disabled={loadingFilters && states.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {states.map((state) => (
                    <SelectItem key={state.id} value={state.id}>
                      {state.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Município</label>
              <Select
                value={selectedMunicipality}
                onValueChange={(v) => {
                  setSelectedMunicipality(v);
                  resetFromMunicipality();
                }}
                disabled={loadingFilters || selectedState === "all"}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o município" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {municipalities.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Escola</label>
              <Select
                value={selectedSchool}
                onValueChange={(v) => {
                  setSelectedSchool(v);
                  resetFromSchool();
                }}
                disabled={loadingFilters || selectedMunicipality === "all" || schoolLocked}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a escola" />
                </SelectTrigger>
                <SelectContent>
                  {(!schoolLocked || selectedSchool === "all") && (
                    <SelectItem value="all">Todas</SelectItem>
                  )}
                  {schoolsForSelect.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {schoolLocked && (
                <p className="text-xs text-muted-foreground">Escola definida pelo seu perfil.</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Série</label>
              <Select
                value={selectedGrade}
                onValueChange={(v) => {
                  setSelectedGrade(v);
                  setGradeTouched(true);
                  resetFromGrade();
                }}
                disabled={loadingFilters || selectedMunicipality === "all"}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a série" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  {grades.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <InstrumentPickerField
                label="Avaliação"
                value={selectedEvaluation}
                onChange={(v) => {
                  setSelectedEvaluation(v);
                  resetFromEvaluation();
                }}
                items={pickerItems}
                modalItems={modalItems}
                seriesOptions={seriesOptions}
                disabled={loadingFilters || !filtersReady}
                loading={loadingFilters && filtersReady}
                placeholder="Selecione a avaliação"
                modalTitle="Selecionar avaliação"
                emptyMessage="Nenhuma avaliação subjetiva com correção neste recorte."
                contextLines={contextLines}
                contextRequiredMessage="Selecione estado e município antes de buscar."
                onModalOpen={() => setModalSerieFiltro("all")}
                onModalFiltersChange={({ serieFiltro }) => setModalSerieFiltro(serieFiltro)}
              />
              {selectedEvalSubjectName ? (
                <DisciplineTag
                  subjectId={selectedEvalSubjectId}
                  name={selectedEvalSubjectName}
                  className="text-xs"
                />
              ) : null}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Turma</label>
              <Select
                value={selectedClass}
                onValueChange={setSelectedClass}
                disabled={loadingFilters || !selectedEvaluation || loadingDash}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a turma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as turmas</SelectItem>
                  {classes.map((c) => {
                    const value = subjectiveTurmaFilterValue(c);
                    return (
                      <SelectItem key={value} value={value}>
                        {c.nome}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950/30">
            <p className="text-sm text-blue-700 dark:text-blue-400">
              <strong>Hierarquia dos Filtros:</strong> Estado → Município → Escola → Série → Avaliação →
              Turma
            </p>
            <p className="mt-1 text-sm text-blue-700 dark:text-blue-400">
              <strong>Estado</strong>, <strong>Município</strong> e <strong>Avaliação</strong> são
              obrigatórios. Escola, Série e Turma podem ser &quot;Todas&quot;.
            </p>
          </div>
        </CardContent>
      </Card>

      {canLoadDashboard && gradeTouched && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4" />
              Escopo da pesquisa
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Recorte atual dos dados exibidos abaixo.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              <ScopeItem label="Estado" value={scope.estado} />
              <ScopeItem label="Município" value={scope.municipio} />
              <ScopeItem label="Escola" value={scope.escola} />
              <ScopeItem label="Série" value={scope.serie} />
              <ScopeItem label="Disciplina" value={scope.disciplina} />
              <ScopeItem label="Turma" value={scope.turma} />
              <ScopeItem label="Avaliação" value={scope.avaliacao} />
            </div>
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {!canLoadDashboard && !error && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
              <Filter className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="mb-2 text-lg font-medium">Selecione os filtros para continuar</h3>
            <p className="max-w-md text-center text-sm text-muted-foreground">
              Para visualizar os resultados, selecione <strong>Estado</strong>,{" "}
              <strong>Município</strong> e uma <strong>Avaliação</strong> com correção lançada.
            </p>
          </CardContent>
        </Card>
      )}

      {canLoadDashboard && loadingDash ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : null}

      {canLoadDashboard && !loadingDash && kpis ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold leading-tight">
              {dash?.subjective_test?.title || selectedEval?.titulo}
            </h2>
            {(dash?.subjective_test?.subject?.name || selectedEvalSubjectName) ? (
              <DisciplineTag
                subjectId={dash?.subjective_test?.subject?.id || selectedEvalSubjectId}
                name={dash?.subjective_test?.subject?.name || selectedEvalSubjectName || ""}
                className="text-xs"
              />
            ) : null}
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            <KpiCard icon={<Users className="h-5 w-5" />} label="Alunos" value={kpis.total_students} />
            <ParticipationCard
              pct={kpis.participation_pct}
              respondents={kpis.respondents}
              total={kpis.total_students}
            />
            <KpiCard icon={<UserX className="h-5 w-5" />} label="Ausentes" value={kpis.absent} />
            <KpiCard
              icon={<span className="text-xl leading-none">{hitInfo.emoji}</span>}
              label="Índice de acerto"
              value={`${kpis.hit_rate_pct}%`}
              sub={`${hitInfo.label} · ${kpis.total_responses} respostas`}
            />
          </div>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm text-muted-foreground">Níveis de Proficiência</CardTitle>
                  <p className="text-xs text-muted-foreground/80">
                    Passe o mouse sobre o nível para ver quais alunos estão nele
                  </p>
                </div>
                <TrendingUp className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <TooltipProvider delayDuration={150}>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {SAEB_LEVELS.map((level) => {
                    const count = studentSaebCounts?.[level.level] || 0;
                    const pct = Math.round((count / saebTotalStudents) * 100);
                    const levelStudents = getStudentsForLevel(level.level);
                    return (
                      <UiTooltip key={level.level}>
                        <TooltipTrigger asChild>
                          <div
                            className={cn(
                              "cursor-default rounded-xl border p-4 outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring",
                              level.bg
                            )}
                            tabIndex={0}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-3xl leading-none">{level.emoji}</span>
                              <span className={cn("text-2xl font-bold", level.text)}>{count}</span>
                            </div>
                            <p className={cn("mt-2 text-sm font-semibold", level.text)}>{level.label}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {level.range} · {pct}% dos alunos
                            </p>
                            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-background/60">
                              <div className="h-full" style={{ width: `${pct}%`, background: level.color }} />
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent
                          side="bottom"
                          align="start"
                          className="max-h-64 max-w-xs overflow-y-auto border bg-popover p-3 text-popover-foreground shadow-md"
                        >
                          <p className="mb-2 text-xs font-semibold">
                            {level.label} · {count} aluno(s)
                          </p>
                          {levelStudents.length === 0 ? (
                            <p className="text-xs text-muted-foreground">Nenhum aluno neste nível.</p>
                          ) : (
                            <ul className="space-y-1">
                              {levelStudents.map((student) => (
                                <li key={student.id} className="text-xs leading-snug">
                                  <span className="font-medium">{student.name}</span>
                                  <span className="text-muted-foreground">
                                    {" "}
                                    · {student.score_percentage}%
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </TooltipContent>
                      </UiTooltip>
                    );
                  })}
                </div>
              </TooltipProvider>
            </CardContent>
          </Card>
        </>
      ) : null}

      {canLoadDashboard && !loadingDash && dash && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm text-muted-foreground">Distribuição geral</CardTitle>
                    <p className="text-xs text-muted-foreground/80">Quantidade e % por marcação</p>
                  </div>
                  <Activity className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {distData.length > 0 && (kpis?.total_responses || 0) > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={distData} margin={{ top: 24, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                        <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip
                          formatter={(v: number, _n, item) => {
                            const pct = (item?.payload as { pct?: number } | undefined)?.pct ?? 0;
                            const name = (item?.payload as { name?: string } | undefined)?.name || "";
                            return [`${v} (${pct}%)`, name];
                          }}
                          contentStyle={{ borderRadius: 8 }}
                        />
                        <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                          {distData.map((d) => (
                            <Cell key={d.name} fill={d.color} />
                          ))}
                          <LabelList dataKey="value" position="top" fontSize={11} fontWeight="bold" />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Desempenho por habilidade</CardTitle>
                <p className="text-xs text-muted-foreground/80">
                  {useShortSkillAxis
                    ? "Eixo em Qn por falta de espaço — nome completo no tooltip"
                    : "Colunas por marcação com quantidades"}
                </p>
              </CardHeader>
              <CardContent>
                <div ref={skillChartRef} className={cn(useShortSkillAxis ? "h-80" : "h-96")}>
                  {skillChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={skillChartData}
                        margin={{ top: 24, right: 8, left: -18, bottom: useShortSkillAxis ? 28 : 64 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                        <XAxis
                          dataKey="axisLabel"
                          interval={0}
                          tickLine={false}
                          axisLine={false}
                          height={useShortSkillAxis ? 28 : 64}
                          tick={<SkillAxisTick useShortLabels={useShortSkillAxis} />}
                        />
                        <YAxis fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                        <Tooltip
                          contentStyle={{ borderRadius: 8 }}
                          labelFormatter={(_label, payload) => {
                            const row = payload?.[0]?.payload as { skillName?: string; shortLabel?: string } | undefined;
                            return row?.skillName || row?.shortLabel || String(_label || "");
                          }}
                          formatter={(value: number, name: string) => [value, name]}
                        />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                        {activeMarks.map((m) => (
                          <Bar key={m.code} dataKey={m.code} name={m.label} fill={m.color} radius={[4, 4, 0, 0]} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Distribuição das marcações</CardTitle>
                <p className="text-xs text-muted-foreground/80">Pizza por critério da rubrica</p>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {distData.some((d) => d.value > 0) ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={distData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2}>
                          {distData.map((d) => (
                            <Cell key={d.key} fill={d.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v: number, n) => [`${v}`, String(n)]} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Perfil por questão</CardTitle>
                <p className="text-xs text-muted-foreground/80">Radar do índice de acerto</p>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {radarData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData}>
                        <PolarGrid />
                        <PolarAngleAxis dataKey="skill" tick={{ fontSize: 10 }} />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                        <Radar dataKey="desempenho" stroke="#7c3aed" fill="#7c3aed" fillOpacity={0.35} />
                        <Tooltip />
                      </RadarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground">Desempenho por aluno</CardTitle>
                <p className="text-xs text-muted-foreground/80">Linha do percentual nesta avaliação</p>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  {lineData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={lineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" vertical={false} />
                        <XAxis dataKey="ordem" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis domain={[0, 100]} fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip
                          formatter={(v: number) => [`${v}%`, "Índice"]}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.nome || ""}
                        />
                        <Line type="monotone" dataKey="percentual" stroke="#7c3aed" strokeWidth={2} dot={{ r: 3 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">Questões / Habilidades avaliadas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {(dash?.per_question || []).length === 0 && (
                <p className="text-sm text-muted-foreground">Sem dados para exibir.</p>
              )}
              {(dash?.per_question || []).map((q) => {
                const total = q.total || 1;
                const info = saebFromLevel(q.saeb_level, q.saeb_label);
                const questionMarks =
                  q.rubric_marks && q.rubric_marks.length > 0 ? q.rubric_marks : activeMarks;
                return (
                  <div key={q.id} className="rounded-lg border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge className="bg-primary text-primary-foreground">
                            {q.code || `Q${q.number}`}
                          </Badge>
                          <span className="truncate text-sm font-medium">{q.skill_description}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-right">
                        <span className="text-2xl leading-none" title={info.label}>
                          {info.emoji}
                        </span>
                        <div>
                          <span className="text-lg font-bold" style={{ color: info.color }}>
                            {q.hit_rate_pct}%
                          </span>
                          <p className="text-[11px] text-muted-foreground">{info.label}</p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-muted">
                      {questionMarks.map((m) => {
                        const count = q.counts?.[m.code] ?? (q as Record<string, number>)[m.code] ?? 0;
                        const pct = (count / total) * 100;
                        return <div key={m.code} style={{ width: `${pct}%`, background: m.color }} />;
                      })}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                      {questionMarks.map((m) => {
                        const count = q.counts?.[m.code] ?? (q as Record<string, number>)[m.code] ?? 0;
                        return (
                          <Chip
                            key={m.code}
                            color={m.color}
                            label={`${m.label} ${count} (${Math.round((count / total) * 100)}%)`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle className="text-sm text-muted-foreground">Alunos por nível</CardTitle>
                <p className="text-xs text-muted-foreground/80">
                  Tabelinha individual com índice SAEB simplificado da avaliação subjetiva
                </p>
              </div>
              <ToggleGroup
                type="single"
                size="sm"
                variant="outline"
                value={studentSortMode}
                onValueChange={(value) => {
                  if (!value) return;
                  setStudentSortMode(value as SubjectiveStudentSortMode);
                }}
                className="justify-start"
                aria-label="Ordenação da tabela de alunos"
              >
                <ToggleGroupItem value="name" className="px-3 text-xs">
                  Por nome
                </ToggleGroupItem>
                <ToggleGroupItem value="ranking" className="px-3 text-xs">
                  Ranking
                </ToggleGroupItem>
                {multiSchoolScope ? (
                  <ToggleGroupItem value="ranking_by_school" className="px-3 text-xs">
                    Ranking por escola
                  </ToggleGroupItem>
                ) : null}
              </ToggleGroup>
            </CardHeader>
            <CardContent>
              {studentsTableItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem alunos nos filtros selecionados.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[720px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-muted/60">
                        {showPositionColumn ? (
                          <th className="border-b border-border p-3 text-center font-semibold">Posição</th>
                        ) : null}
                        <th className="border-b border-border p-3 text-left font-semibold">Aluno</th>
                        <th className="border-b border-border p-3 text-left font-semibold">Escola</th>
                        <th className="border-b border-border p-3 text-left font-semibold">Turma</th>
                        <th className="border-b border-border p-3 text-center font-semibold">Presença</th>
                        <th className="border-b border-border p-3 text-center font-semibold">Acerto</th>
                        <th className="border-b border-border p-3 text-center font-semibold">Nível</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        let studentIdx = 0;
                        return studentsTableItems.map((item) => {
                          if (item.kind === "group") {
                            return (
                              <tr key={`group-${item.key}`} className="bg-muted/40">
                                <td
                                  colSpan={showPositionColumn ? 7 : 6}
                                  className="border-b border-border px-3 py-2 text-xs font-semibold text-foreground"
                                >
                                  Escola: {item.label}
                                </td>
                              </tr>
                            );
                          }
                          const { student, position } = item;
                          const info = student.saeb_level
                            ? saebFromLevel(student.saeb_level, student.saeb_label)
                            : null;
                          const turmaLabel = student.subclass_name || student.class_name || "—";
                          const idx = studentIdx;
                          studentIdx += 1;
                          return (
                            <tr
                              key={student.id}
                              className={cn(idx % 2 === 1 && "bg-muted/20", !student.present && "opacity-60")}
                            >
                              {showPositionColumn ? (
                                <td className="border-b border-border p-3 text-center font-semibold tabular-nums">
                                  {position != null ? position : "—"}
                                </td>
                              ) : null}
                              <td className="border-b border-border p-3">
                                <div className="font-medium">{student.name}</div>
                              </td>
                              <td className="border-b border-border p-3 text-xs text-muted-foreground">
                                {student.school_name || "—"}
                              </td>
                              <td className="border-b border-border p-3 text-xs text-muted-foreground">
                                {turmaLabel}
                              </td>
                              <td className="border-b border-border p-3 text-center text-xs">
                                {student.present ? "Presente" : "Ausente"}
                              </td>
                              <td className="border-b border-border p-3 text-center font-semibold">
                                {student.score_percentage != null ? `${student.score_percentage}%` : "—"}
                              </td>
                              <td className="border-b border-border p-3 text-center">
                                {info ? (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                      info.bg,
                                      info.text
                                    )}
                                  >
                                    <span>{info.emoji}</span>
                                    {info.label}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Link
              to={`/app/avaliacoes-subjetivas/${selectedEvaluation}/correcao`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Ir para a correção →
            </Link>
          </div>
        </>
      )}
    </div>
  );
};

function KpiCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
}) {
  return (
    <Card className="p-5">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</div>
      <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </Card>
  );
}

function ParticipationCard({
  pct,
  respondents,
  total,
}: {
  pct: number;
  respondents: number;
  total: number;
}) {
  const color = pct >= 60 ? RUBRIC_COLORS.SIM : pct >= 40 ? RUBRIC_COLORS.PARCIAL : RUBRIC_COLORS.NAO;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
          <ClipboardCheck className="h-5 w-5" />
        </div>
      </div>
      <p className="mt-3 text-xs uppercase tracking-wide text-muted-foreground">Taxa de participação</p>
      <p className="mt-1 text-4xl font-extrabold" style={{ color }}>
        {pct}%
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {respondents} de {total} alunos participaram
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </Card>
  );
}

function ScopeItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/40 px-3 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}:</span>{" "}
      <span className="font-medium">{value}</span>
    </div>
  );
}

function Chip({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      Sem dados para exibir.
    </div>
  );
}

export default SubjectiveDashboard;
