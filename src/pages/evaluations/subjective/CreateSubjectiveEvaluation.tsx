import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import { ArrowLeft, ClipboardCheck, Loader2, Plus, Trash2, Check } from "lucide-react";
import { isSpecialEducationStage } from "@/lib/subturma";
import {
  subjectiveTestApi,
  type SubjectiveTestPayload,
  type SubjectiveTestSubturmaRef,
  type SubjectiveTestType,
} from "@/services/evaluation/subjectiveTestApi";
import { SubjectiveRubricGroupsEditor } from "@/components/evaluations/subjective/SubjectiveRubricGroupsEditor";
import {
  createDefaultRubricGroup,
  type SubjectiveRubricGroup,
} from "@/lib/subjectiveRubric";
import { cn } from "@/lib/utils";

const CREATE_STEPS = [
  { id: "dados", title: "Dados gerais", hint: "Título, disciplina e data" },
  { id: "marcas", title: "Grupos de critérios", hint: "Marcações por grupo" },
  { id: "questoes", title: "Questões e habilidades", hint: "Estrutura da prova" },
  { id: "turma", title: "Turma avaliada", hint: "Série regular, turmas e ADAP" },
] as const;

interface Option {
  id: string;
  name: string;
}

interface SchoolOption {
  id: string;
  name: string;
}

interface ClassSubturmaOption {
  id: string;
  class_id: string;
  name: string;
  display_name?: string;
  support_level?: number;
  students_count?: number;
  schoolId?: string;
  grade_id?: string;
}

interface ClassOption {
  id: string;
  name: string;
  school?: { id: string; name: string };
  grade?: { id: string; name: string };
  students_count?: number;
  subturmas?: ClassSubturmaOption[];
}

function readCount(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function mapClassSubturmas(raw: unknown, classId: string, schoolId?: string): ClassSubturmaOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const obj = item as Record<string, unknown>;
    const id = obj.id != null ? String(obj.id).trim() : "";
    if (!id) return [];
    const parentId = obj.class_id != null ? String(obj.class_id).trim() : classId;
    const displayName = obj.display_name != null ? String(obj.display_name) : undefined;
    return [
      {
        id,
        class_id: parentId || classId,
        name: String(obj.name ?? displayName ?? "ADAP"),
        display_name: displayName,
        support_level: typeof obj.support_level === "number" ? obj.support_level : undefined,
        students_count: readCount(obj.students_count),
        schoolId,
      },
    ];
  });
}

function mapClassOption(raw: unknown): ClassOption | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const id = obj.id != null ? String(obj.id).trim() : "";
  if (!id) return null;
  const schoolRaw = obj.school;
  const gradeRaw = obj.grade;
  const school =
    schoolRaw && typeof schoolRaw === "object"
      ? {
          id: String((schoolRaw as { id?: unknown }).id ?? ""),
          name: String((schoolRaw as { name?: unknown }).name ?? ""),
        }
      : undefined;
  const grade =
    gradeRaw && typeof gradeRaw === "object"
      ? {
          id: String((gradeRaw as { id?: unknown }).id ?? ""),
          name: String((gradeRaw as { name?: unknown }).name ?? ""),
        }
      : undefined;
  return {
    id,
    name: String(obj.name ?? obj.nome ?? "Turma"),
    school: school?.id ? school : undefined,
    grade: grade?.id ? grade : undefined,
    students_count: readCount(obj.students_count),
    subturmas: mapClassSubturmas(obj.subturmas, id, school?.id || undefined),
  };
}

function subturmaFromDetail(raw: SubjectiveTestSubturmaRef): ClassSubturmaOption | null {
  const id = raw.id?.trim();
  const classId = (raw.class_id || raw.class?.id || "").trim();
  if (!id || !classId) return null;
  return {
    id,
    class_id: classId,
    name: raw.name || raw.display_name || "ADAP",
    display_name: raw.display_name,
    support_level: raw.support_level,
    students_count: raw.students_count,
    schoolId: raw.school?.id || raw.class?.school?.id,
  };
}

interface QuestionDraft {
  number: number;
  code: string;
  skill_description: string;
  rubric_group_key: string;
}

const CreateSubjectiveEvaluation = () => {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [testType, setTestType] = useState<SubjectiveTestType>("AVALIACAO");
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [subjectId, setSubjectId] = useState("");
  const [course, setCourse] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [state, setState] = useState("");
  const [municipality, setMunicipality] = useState("");
  const [selectedSchools, setSelectedSchools] = useState<SchoolOption[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<ClassOption[]>([]);
  const [selectedSubturmas, setSelectedSubturmas] = useState<ClassSubturmaOption[]>([]);

  const [courses, setCourses] = useState<Option[]>([]);
  const [grades, setGrades] = useState<Option[]>([]);
  const [states, setStates] = useState<Option[]>([]);
  const [municipalities, setMunicipalities] = useState<Option[]>([]);
  const [subjects, setSubjects] = useState<Option[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>([]);
  const [availableAdap, setAvailableAdap] = useState<ClassSubturmaOption[]>([]);
  const [schoolsLoading, setSchoolsLoading] = useState(false);
  const [gradesLoading, setGradesLoading] = useState(false);
  const [classesLoading, setClassesLoading] = useState(false);

  const [numQuestions, setNumQuestions] = useState(10);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [groups, setGroups] = useState<SubjectiveRubricGroup[]>(() => [createDefaultRubricGroup(0)]);
  const [step, setStep] = useState(0);
  const specialEducation = isSpecialEducationStage(course);

  useEffect(() => {
    const valid = new Set(groups.map((g) => g.temp_key));
    setQuestions((prev) => {
      // Mantém vazio ("selecionar grupo"); só limpa chave órfã se o grupo foi removido.
      if (!prev.some((q) => q.rubric_group_key && !valid.has(q.rubric_group_key))) return prev;
      return prev.map((q) =>
        !q.rubric_group_key || valid.has(q.rubric_group_key) ? q : { ...q, rubric_group_key: "" }
      );
    });
  }, [groups]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [coursesRes, subjectsRes, statesRes] = await Promise.all([
          api.get("/education_stages"),
          api.get("/subjects"),
          api.get("/city/states"),
        ]);
        if (!active) return;
        setCourses(coursesRes.data || []);
        setSubjects(subjectsRes.data || []);
        setStates(statesRes.data || []);
      } catch (err) {
        console.error(err);
        toast({ title: "Erro", description: "Não foi possível carregar os dados básicos.", variant: "destructive" });
      } finally {
        if (active) setLoadingBootstrap(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    if (!course) {
      setGrades([]);
      return;
    }
    if (specialEducation) {
      if (!municipality && selectedSchools.length === 0) {
        setGrades([]);
        return;
      }
      let active = true;
      setGradesLoading(true);
      const requests =
        selectedSchools.length > 0
          ? selectedSchools.map((school) =>
              subjectiveTestApi.getAvailableSeries({
                educationStageId: course,
                municipalityId: municipality || undefined,
                schoolId: school.id,
              })
            )
          : [
              subjectiveTestApi.getAvailableSeries({
                educationStageId: course,
                municipalityId: municipality || undefined,
              }),
            ];
      Promise.all(requests)
        .then((lists) => {
          if (!active) return;
          const unique = Array.from(new Map(lists.flat().map((grade) => [grade.id, grade])).values()).sort((a, b) =>
            a.name.localeCompare(b.name, "pt-BR")
          );
          setGrades(unique);
          setGradeId((current) => (unique.some((grade) => grade.id === current) ? current : ""));
        })
        .catch(() => {
          if (!active) return;
          setGrades([]);
        })
        .finally(() => {
          if (active) setGradesLoading(false);
        });
      return () => {
        active = false;
      };
    }
    let active = true;
    setGradesLoading(true);
    api
      .get(`/grades/education-stage/${course}`)
      .then((res) => {
        if (active) setGrades(res.data || []);
      })
      .catch(() => {
        if (active) setGrades([]);
      })
      .finally(() => {
        if (active) setGradesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [course, specialEducation, municipality, selectedSchools]);

  useEffect(() => {
    if (!state) {
      setMunicipalities([]);
      return;
    }
    api
      .get(`/city/municipalities/state/${state}`)
      .then((res) => setMunicipalities(res.data || []))
      .catch(() => setMunicipalities([]));
  }, [state]);

  useEffect(() => {
    if (!municipality) {
      setSchools([]);
      return;
    }
    let active = true;
    setSchoolsLoading(true);
    const fetchSchools = async () => {
      try {
        let schoolsData: SchoolOption[] = [];

        if (gradeId) {
          // Mesmo contrato do CreateEvaluationModal: GET /school/by-grade retorna { schools: [...] }
          const byGrade = await api.get(`/school/by-grade/${gradeId}`);
          schoolsData = byGrade.data?.schools || [];

          if (schoolsData.length > 0) {
            const byCity = await api.get(`/school/city/${municipality}`);
            const cityIds = new Set((byCity.data || []).map((s: SchoolOption) => s.id));
            schoolsData = schoolsData.filter((s) => cityIds.has(s.id));
          }
        } else {
          const res = await api.get(`/school/city/${municipality}`);
          schoolsData = res.data || [];
        }

        if (active) setSchools(schoolsData);
      } catch (err) {
        console.error("Erro ao carregar escolas:", err);
        if (active) setSchools([]);
      } finally {
        if (active) setSchoolsLoading(false);
      }
    };
    fetchSchools();
    return () => {
      active = false;
    };
  }, [municipality, gradeId]);

  useEffect(() => {
    if (specialEducation) {
      if (selectedSchools.length === 0 || !gradeId) {
        setAvailableClasses([]);
        setAvailableAdap([]);
        return;
      }
      let active = true;
      setClassesLoading(true);
      Promise.all(
        selectedSchools.map((school) =>
          subjectiveTestApi.getAvailableTurmas({
            educationStageId: course,
            gradeId,
            schoolId: school.id,
          })
        )
      )
        .then((lists) => {
          if (!active) return;
          const rows = lists.flatMap((list, index) =>
            list.map((row) => ({
              id: row.subturma_id || row.id,
              class_id: row.class_id,
              name: row.name,
              support_level: row.support_level,
              students_count: row.students_count,
              schoolId: selectedSchools[index]?.id,
              grade_id: row.grade_id,
            }))
          );
          const unique = Array.from(new Map(rows.map((row) => [row.id, row])).values()).sort((a, b) =>
            a.name.localeCompare(b.name, "pt-BR")
          );
          setAvailableAdap(unique);
          setAvailableClasses([]);
          const ids = new Set(unique.map((row) => row.id));
          setSelectedSubturmas((prev) => prev.filter((row) => ids.has(row.id)));
          setSelectedClasses([]);
        })
        .catch(() => {
          if (!active) return;
          setAvailableAdap([]);
          setAvailableClasses([]);
        })
        .finally(() => {
          if (active) setClassesLoading(false);
        });
      return () => {
        active = false;
      };
    }

    if (selectedSchools.length === 0) {
      setAvailableClasses([]);
      setAvailableAdap([]);
      return;
    }
    let active = true;
    setClassesLoading(true);
    Promise.all(selectedSchools.map((s) => api.get(`/classes/school/${s.id}`)))
      .then((responses) => {
        if (!active) return;
        const all = responses.flatMap((r) => {
          const data = r.data;
          const list = Array.isArray(data) ? data : Array.isArray(data?.classes) ? data.classes : [];
          return list.map(mapClassOption).filter((c): c is ClassOption => c != null);
        });
        const filtered = gradeId ? all.filter((c) => c.grade?.id === gradeId) : all;
        const unique = Array.from(new Map(filtered.map((c) => [c.id, c])).values());
        setAvailableClasses(unique);
        setAvailableAdap([]);
        const classIds = new Set(unique.map((c) => c.id));
        setSelectedClasses((prev) => prev.filter((c) => classIds.has(c.id)));
        if (course) setSelectedSubturmas([]);
      })
      .catch(() => {
        if (active) setAvailableClasses([]);
      })
      .finally(() => {
        if (active) setClassesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSchools, gradeId, course, specialEducation]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoadingDetail(true);
    subjectiveTestApi
      .getById(id)
      .then(async (detail) => {
        if (!active) return;
        setTitle(detail.title || "");
        setDescription(detail.description || "");
        setTestType(detail.test_type === "SIMULADO" ? "SIMULADO" : "AVALIACAO");
        setApplicationDate(detail.application_date || new Date().toISOString().slice(0, 10));
        setSubjectId(detail.subject?.id || "");
        setGradeId(detail.grade?.id || "");
        if (detail.municipalities?.[0]?.id) {
          // Estado não vem no detalhe; município sim — usuário pode reajustar se necessário
          setMunicipality(detail.municipalities[0].id);
        }
        setSelectedSchools((detail.schools || []).map((s) => ({ id: s.id, name: s.name })));
        setSelectedClasses(
          (detail.classes || []).map((c) => ({
            id: c.id,
            name: c.name,
            school: c.school,
            students_count: c.students_count,
          }))
        );
        setSelectedSubturmas(
          (detail.subturmas || []).map(subturmaFromDetail).filter((s): s is ClassSubturmaOption => s != null)
        );
        const loadedGroups: SubjectiveRubricGroup[] =
          detail.rubric_groups && detail.rubric_groups.length > 0
            ? detail.rubric_groups.map((g, i) => ({
                id: g.id,
                temp_key: g.id || g.temp_key || `g${i + 1}`,
                name: g.name || `Grupo ${i + 1}`,
                sort_order: g.sort_order ?? i,
                marks: (g.marks || []).map((m) => ({ ...m })),
              }))
            : detail.rubric_marks && detail.rubric_marks.length > 0
              ? [
                  {
                    ...createDefaultRubricGroup(0),
                    marks: detail.rubric_marks.map((m) => ({ ...m })),
                  },
                ]
              : [createDefaultRubricGroup(0)];
        setGroups(loadedGroups);
        const fallbackKey = loadedGroups[0]?.temp_key || "";
        const qs = (detail.questions || [])
          .slice()
          .sort((a, b) => a.number - b.number)
          .map((q) => {
            const groupKey =
              loadedGroups.find((g) => g.id && g.id === q.rubric_group_id)?.temp_key || fallbackKey;
            return {
              number: q.number,
              code: q.code,
              skill_description: q.skill_description || "",
              rubric_group_key: groupKey,
            };
          });
        setQuestions(qs);
        setNumQuestions(qs.length || 10);

        // Tentar descobrir o curso a partir da série
        if (detail.grade?.id) {
          try {
            const stages = await api.get("/education_stages");
            for (const stage of stages.data || []) {
              const gradesRes = await api.get(`/grades/education-stage/${stage.id}`);
              if ((gradesRes.data || []).some((g: Option) => g.id === detail.grade?.id)) {
                if (active) setCourse(stage.id);
                break;
              }
            }
          } catch {
            /* ignore */
          }
        }
      })
      .catch((err) => {
        console.error(err);
        toast({ title: "Erro", description: "Não foi possível carregar a avaliação.", variant: "destructive" });
        navigate("/app/avaliacoes-subjetivas");
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [id, navigate, toast]);

  const generateQuestions = () => {
    const n = Math.max(1, Math.min(60, numQuestions));
    setQuestions(
      Array.from({ length: n }, (_, i) => ({
        number: i + 1,
        code: `Q${String(i + 1).padStart(2, "0")}`,
        skill_description: questions[i]?.skill_description || "",
        // Sem pré-seleção: usuário escolhe "Selecionar grupo" → grupo desejado
        rubric_group_key: questions[i]?.rubric_group_key || "",
      }))
    );
  };

  const updateQuestion = (index: number, patch: Partial<QuestionDraft>) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const removeQuestion = (index: number) => {
    setQuestions((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((q, i) => ({ ...q, number: i + 1, code: q.code || `Q${String(i + 1).padStart(2, "0")}` }))
    );
  };

  const addQuestion = () => {
    const next = questions.length + 1;
    setQuestions((prev) => [
      ...prev,
      {
        number: next,
        code: `Q${String(next).padStart(2, "0")}`,
        skill_description: "",
        rubric_group_key: "",
      },
    ]);
  };

  const toggleSchool = (school: SchoolOption, checked: boolean) => {
    setSelectedSchools((prev) => {
      if (checked) return prev.some((s) => s.id === school.id) ? prev : [...prev, school];
      return prev.filter((s) => s.id !== school.id);
    });
    if (!checked) {
      const removedClassIds = new Set(
        availableClasses.filter((c) => c.school?.id === school.id).map((c) => c.id)
      );
      setSelectedClasses((prev) => prev.filter((c) => c.school?.id !== school.id));
      setSelectedSubturmas((prev) =>
        prev.filter((s) => s.schoolId !== school.id && !removedClassIds.has(s.class_id))
      );
    }
  };

  const toggleSubturma = (subturma: ClassSubturmaOption, checked: boolean) => {
    setSelectedSubturmas((prev) => {
      if (checked) return prev.some((s) => s.id === subturma.id) ? prev : [...prev, subturma];
      return prev.filter((s) => s.id !== subturma.id);
    });
  };

  const toggleClass = (cls: ClassOption, checked: boolean) => {
    setSelectedClasses((prev) => {
      if (checked) return prev.some((c) => c.id === cls.id) ? prev : [...prev, cls];
      return prev.filter((c) => c.id !== cls.id);
    });
  };

  const selectAllSchools = () => setSelectedSchools([...schools]);
  const selectAllVisible = () => {
    if (specialEducation) {
      setSelectedClasses([]);
      setSelectedSubturmas(availableAdap);
      return;
    }
    setSelectedSubturmas([]);
    setSelectedClasses(availableClasses);
  };
  const clearClasses = () => {
    setSelectedClasses([]);
    setSelectedSubturmas([]);
  };
  const selectedScopeCount = specialEducation ? selectedSubturmas.length : selectedClasses.length;
  const visibleCount = specialEducation ? availableAdap.length : availableClasses.length;

  const classesBySchool = useMemo(() => {
    const map = new Map<string, ClassOption[]>();
    for (const c of availableClasses) {
      const key = c.school?.id || "unknown";
      const arr = map.get(key) || [];
      arr.push(c);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [availableClasses]);

  const adapBySchool = useMemo(() => {
    const map = new Map<string, ClassSubturmaOption[]>();
    for (const row of availableAdap) {
      const key = row.schoolId || "unknown";
      const arr = map.get(key) || [];
      arr.push(row);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [availableAdap]);

  const validateStep = (index: number): boolean => {
    if (index === 0) {
      if (!title.trim()) {
        toast({ title: "Título obrigatório", variant: "destructive" });
        return false;
      }
      if (!subjectId) {
        toast({ title: "Selecione a disciplina", variant: "destructive" });
        return false;
      }
      if (!applicationDate) {
        toast({ title: "Informe a data de aplicação", variant: "destructive" });
        return false;
      }
      return true;
    }
    if (index === 1) {
      if (groups.length < 1) {
        toast({ title: "Informe ao menos um grupo de critérios", variant: "destructive" });
        return false;
      }
      for (const group of groups) {
        if (!group.name.trim()) {
          toast({ title: "Preencha o nome de todos os grupos", variant: "destructive" });
          return false;
        }
        if (group.marks.length < 2) {
          toast({ title: `Grupo "${group.name}": informe ao menos duas marcações`, variant: "destructive" });
          return false;
        }
        if (group.marks.some((m) => !m.label.trim())) {
          toast({ title: `Grupo "${group.name}": preencha o rótulo de todas as marcações`, variant: "destructive" });
          return false;
        }
        const codes = group.marks.map((m) => (m.code || "").trim().toUpperCase()).filter(Boolean);
        if (new Set(codes).size !== codes.length) {
          toast({ title: `Grupo "${group.name}": siglas não podem se repetir`, variant: "destructive" });
          return false;
        }
        if (group.marks.some((m) => m.weight < 0 || m.weight > 1)) {
          toast({ title: `Grupo "${group.name}": peso deve estar entre 0 e 1`, variant: "destructive" });
          return false;
        }
      }
      return true;
    }
    if (index === 2) {
      if (questions.length === 0) {
        toast({ title: "Gere ao menos uma questão", variant: "destructive" });
        return false;
      }
      if (questions.some((q) => !q.skill_description.trim())) {
        toast({ title: "Preencha a habilidade de todas as questões", variant: "destructive" });
        return false;
      }
      const validKeys = new Set(groups.map((g) => g.temp_key));
      if (questions.some((q) => !validKeys.has(q.rubric_group_key))) {
        toast({ title: "Selecione o grupo de critérios de cada questão", variant: "destructive" });
        return false;
      }
      return true;
    }
    if (index === 3) {
      if (!gradeId) {
        toast({ title: "Selecione a série", variant: "destructive" });
        return false;
      }
      if (selectedClasses.length === 0 && selectedSubturmas.length === 0) {
        toast({ title: "Selecione ao menos uma turma ou uma subturma ADAP", variant: "destructive" });
        return false;
      }
      return true;
    }
    return true;
  };

  const goNext = () => {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(CREATE_STEPS.length - 1, s + 1));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      toast({ title: "Título obrigatório", variant: "destructive" });
      return;
    }
    if (!subjectId) {
      toast({ title: "Selecione a disciplina", variant: "destructive" });
      return;
    }
    if (!gradeId) {
      toast({ title: "Selecione a série", variant: "destructive" });
      return;
    }
    if (!applicationDate) {
      toast({ title: "Informe a data de aplicação", variant: "destructive" });
      return;
    }
    if (selectedClasses.length === 0 && selectedSubturmas.length === 0) {
      toast({ title: "Selecione ao menos uma turma ou uma subturma ADAP", variant: "destructive" });
      return;
    }
    if (questions.length === 0) {
      toast({ title: "Gere ao menos uma questão", variant: "destructive" });
      return;
    }
    if (questions.some((q) => !q.skill_description.trim())) {
      toast({ title: "Preencha a habilidade de todas as questões", variant: "destructive" });
      return;
    }
    if (!validateStep(1) || !validateStep(2)) return;

    const payload: SubjectiveTestPayload = {
      title: title.trim(),
      description: description.trim(),
      test_type: testType,
      subject_id: subjectId,
      grade_id: gradeId,
      application_date: applicationDate,
      municipalities: municipality && municipality !== "all" ? [municipality] : [],
      schools: selectedSchools.map((s) => s.id),
      classes: specialEducation ? [] : selectedClasses.map((c) => c.id),
      subturmas: course && !specialEducation ? [] : selectedSubturmas.map((s) => s.id),
      questions: questions.map((q, i) => ({
        number: i + 1,
        code: q.code.trim() || `Q${String(i + 1).padStart(2, "0")}`,
        skill_description: q.skill_description.trim(),
        rubric_group_key: q.rubric_group_key,
      })),
      rubric_groups: groups.map((g, i) => ({
        id: g.id,
        temp_key: g.temp_key,
        name: g.name.trim() || `Grupo ${i + 1}`,
        sort_order: i,
        marks: g.marks.map((m, mi) => ({
          code: (m.code || "").trim().toUpperCase() || `M${mi + 1}`,
          label: m.label.trim(),
          color: m.color,
          weight: Number.isFinite(m.weight) ? m.weight : 0,
          sort_order: mi,
        })),
      })),
    };

    setSaving(true);
    try {
      if (isEdit && id) {
        await subjectiveTestApi.update(id, payload);
        toast({ title: "Avaliação atualizada" });
        navigate(`/app/avaliacoes-subjetivas/${id}`);
      } else {
        const created = await subjectiveTestApi.create(payload);
        toast({ title: "Avaliação subjetiva criada" });
        navigate(`/app/avaliacoes-subjetivas/${created.id}`);
      }
    } catch (err: any) {
      console.error(err);
      toast({
        title: "Erro ao salvar",
        description: err?.response?.data?.error || err?.response?.data?.message || "Não foi possível salvar a avaliação subjetiva.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loadingBootstrap || loadingDetail) {
    return (
      <div className="container mx-auto max-w-5xl space-y-4 px-4 py-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate("/app/avaliacoes-subjetivas")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
            <ClipboardCheck className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            {isEdit ? "Editar avaliação subjetiva" : "Nova avaliação subjetiva"}
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Preencha em passos: dados, grupos de critérios, questões e turmas.
          </p>
        </div>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {CREATE_STEPS.map((item, index) => {
          const done = index < step;
          const current = index === step;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  if (index <= step || CREATE_STEPS.slice(0, index).every((_, i) => validateStep(i))) {
                    setStep(index);
                  }
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left transition-all",
                  current && "border-primary bg-primary/5 shadow-sm",
                  done && !current && "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/20",
                  !current && !done && "border-border bg-card"
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                    current && "bg-primary text-primary-foreground",
                    done && !current && "bg-emerald-500 text-white",
                    !current && !done && "bg-muted text-muted-foreground"
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold">{item.title}</span>
                  <span className="block text-[11px] text-muted-foreground">{item.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {step === 0 && (
      <Card className="overflow-hidden border-primary/20 shadow-sm">
        <CardHeader className="bg-gradient-to-r from-primary/10 to-transparent">
          <CardTitle className="text-base">Dados gerais</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Título *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Diagnóstica 1º bimestre" />
          </div>
          <div className="space-y-2">
            <Label>Disciplina *</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione a disciplina" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tipo *</Label>
            <Select value={testType} onValueChange={(v) => setTestType(v as SubjectiveTestType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="AVALIACAO">Avaliação</SelectItem>
                <SelectItem value="SIMULADO">Simulado</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Data de aplicação *</Label>
            <Input type="date" value={applicationDate} onChange={(e) => setApplicationDate(e.target.value)} />
            <p className="text-xs text-muted-foreground">Somente para consulta — não dispara aplicação automática.</p>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Descrição</Label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </CardContent>
      </Card>
      )}

      {step === 1 && (
      <Card className="overflow-hidden border-primary/20 shadow-sm">
        <CardHeader className="bg-gradient-to-r from-amber-100/80 to-transparent dark:from-amber-950/40">
          <CardTitle className="text-base">Grupos de critérios</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <SubjectiveRubricGroupsEditor groups={groups} onChange={setGroups} />
        </CardContent>
      </Card>
      )}

      {step === 2 && (
      <Card className="overflow-hidden border-primary/20 shadow-sm">
        <CardHeader className="bg-gradient-to-r from-sky-100/80 to-transparent dark:from-sky-950/40">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <CardTitle className="text-base">Questões e habilidades</CardTitle>
            <div className="flex items-end gap-2">
              <div>
                <Label className="text-xs">Nº de questões</Label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  value={numQuestions}
                  onChange={(e) => setNumQuestions(Number(e.target.value) || 1)}
                  className="w-24"
                />
              </div>
              <Button type="button" variant="outline" onClick={generateQuestions}>
                Gerar Q1..Q{numQuestions}
              </Button>
              <Button type="button" variant="outline" onClick={addQuestion}>
                <Plus className="mr-1 h-4 w-4" />
                Questão
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {questions.length === 0 ? (
            <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
              Defina o número de questões e clique em <b>Gerar</b>.
            </p>
          ) : (
            <div className="space-y-2">
              {questions.map((q, i) => (
                <div key={i} className="grid gap-2 rounded-md border p-2 md:grid-cols-[70px_100px_1fr_minmax(160px,220px)_auto]">
                  <Badge variant="outline" className="justify-center self-center">
                    #{q.number}
                  </Badge>
                  <Input
                    value={q.code}
                    onChange={(e) => updateQuestion(i, { code: e.target.value })}
                    placeholder="Q01"
                  />
                  <Input
                    value={q.skill_description}
                    onChange={(e) => updateQuestion(i, { skill_description: e.target.value })}
                    placeholder="Digite o nome da habilidade"
                  />
                  <Select
                    value={q.rubric_group_key || undefined}
                    onValueChange={(v) => updateQuestion(i, { rubric_group_key: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecionar grupo" />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((g, gi) => (
                        <SelectItem key={g.temp_key || g.id || `g-${gi}`} value={g.temp_key || g.id || `g-${gi}`}>
                          {g.name || "Grupo"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="ghost" size="icon" onClick={() => removeQuestion(i)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {step === 3 && (
      <Card className="overflow-hidden border-primary/20 shadow-sm">
        <CardHeader className="bg-gradient-to-r from-violet-100/80 to-transparent dark:from-violet-950/40">
          <CardTitle className="text-base">Turma avaliada</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Curso *</Label>
              <Select
                value={course}
                onValueChange={(v) => {
                  setCourse(v);
                  setGradeId("");
                  setGrades([]);
                  setSelectedClasses([]);
                  setSelectedSubturmas([]);
                  setAvailableClasses([]);
                  setAvailableAdap([]);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o curso" />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Série *</Label>
              <Select
                value={gradeId}
                onValueChange={setGradeId}
                disabled={!course || (specialEducation && !municipality && selectedSchools.length === 0)}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      gradesLoading
                        ? "Carregando séries…"
                        : specialEducation && !municipality
                          ? "Selecione o município"
                          : "Selecione a série"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {grades.map((g) => (
                    <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {specialEducation && (
                <p className="text-xs text-muted-foreground">
                  Série regular com ADAP, por exemplo 5º Ano. As linhas 5º Ano A ADAP aparecem depois de escolher a série e as escolas.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Estado</Label>
              <Select value={state} onValueChange={(v) => { setState(v); setMunicipality(""); setSelectedSchools([]); setSelectedClasses([]); setSelectedSubturmas([]); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  {states.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Município</Label>
              <Select
                value={municipality}
                onValueChange={(v) => { setMunicipality(v); setSelectedSchools([]); setSelectedClasses([]); setSelectedSubturmas([]); }}
                disabled={!state}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o município" />
                </SelectTrigger>
                <SelectContent>
                  {municipalities.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Escolas ({selectedSchools.length})</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={selectAllSchools}
                disabled={schools.length === 0 || schoolsLoading}
              >
                Selecionar todas as escolas ({schools.length})
              </Button>
            </div>
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
              {schoolsLoading && <p className="text-xs text-muted-foreground">Carregando escolas…</p>}
              {!schoolsLoading && schools.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {!municipality
                    ? "Selecione o município para listar escolas."
                    : !specialEducation && !gradeId
                      ? "Selecione a série para listar escolas."
                      : "Nenhuma escola encontrada para os filtros selecionados."}
                </p>
              )}
              {schools.map((school) => {
                const checked = selectedSchools.some((s) => s.id === school.id);
                return (
                  <label key={school.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={checked} onCheckedChange={(v) => toggleSchool(school, v === true)} />
                    {school.name}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>{specialEducation ? "Subturmas ADAP" : "Turmas"} ({selectedScopeCount} selecionadas)</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={selectAllVisible}
                  disabled={visibleCount === 0}
                >
                  Selecionar todas ({visibleCount})
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={clearClasses}>
                  Limpar
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {specialEducation
                ? "A série é a regular, por exemplo 5º Ano. Cada linha é a subturma, como 5º Ano A ADAP 3."
                : "Turmas regulares da série selecionada."}
            </p>
            <div className="max-h-72 space-y-3 overflow-y-auto rounded-md border p-3">
              {classesLoading && <p className="text-xs text-muted-foreground">Carregando turmas…</p>}
              {!classesLoading && visibleCount === 0 && (
                <p className="text-xs text-muted-foreground">
                  {specialEducation
                    ? !gradeId
                      ? "Selecione a série regular para listar as subturmas ADAP."
                      : selectedSchools.length === 0
                        ? "Selecione escolas para listar as subturmas ADAP."
                        : "Nenhuma subturma ADAP nesta série."
                    : "Selecione escolas para listar turmas."}
                </p>
              )}
              {specialEducation
                ? adapBySchool.map(([schoolId, rows]) => (
                    <div key={schoolId}>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                        {selectedSchools.find((s) => s.id === schoolId)?.name || "Escola"}
                      </p>
                      <div className="space-y-2">
                        {rows.map((row) => {
                          const on = selectedSubturmas.some((item) => item.id === row.id);
                          return (
                            <label
                              key={row.id}
                              className={`flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${
                                on ? "border-primary bg-primary/10" : "bg-card"
                              }`}
                            >
                              <Checkbox checked={on} onCheckedChange={(v) => toggleSubturma(row, v === true)} />
                              <span className="font-medium">{row.name}</span>
                              {typeof row.students_count === "number" && (
                                <span className="text-xs text-muted-foreground">({row.students_count})</span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))
                : classesBySchool.map(([schoolId, classes]) => (
                    <div key={schoolId}>
                      <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                        {selectedSchools.find((s) => s.id === schoolId)?.name || "Escola"}
                      </p>
                      <div className="space-y-2">
                        {classes.map((cls) => {
                          const on = selectedClasses.some((c) => c.id === cls.id);
                          return (
                            <label
                              key={cls.id}
                              className={`flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-sm ${
                                on ? "border-primary bg-primary/10" : "bg-card"
                              }`}
                            >
                              <Checkbox checked={on} onCheckedChange={(v) => toggleClass(cls, v === true)} />
                              <span className="font-medium">{cls.name}</span>
                              {typeof cls.students_count === "number" && (
                                <span className="text-xs text-muted-foreground">({cls.students_count})</span>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      <div className="flex flex-wrap justify-between gap-2 pb-8">
        <Button variant="outline" onClick={() => navigate("/app/avaliacoes-subjetivas")}>
          Cancelar
        </Button>
        <div className="flex gap-2">
          {step > 0 && (
            <Button variant="outline" onClick={() => setStep((s) => s - 1)}>
              Voltar
            </Button>
          )}
          {step < CREATE_STEPS.length - 1 ? (
            <Button onClick={goNext}>Próximo</Button>
          ) : (
            <Button onClick={handleSubmit} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Salvar alterações" : "Criar avaliação"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateSubjectiveEvaluation;
