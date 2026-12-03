import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  BarChart3,
  Users,
  Filter,
  Loader2,
  School,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Eye,
  Download,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { FormResultsFiltersApiService } from '@/services/formResultsFiltersApi';
import { FormFiltersApiService } from '@/services/formFiltersApi';
import { FormMultiSelect } from '@/components/ui/form-multi-select';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  buildSocioeconomicFormLabel,
  truncateLabel,
} from '@/utils/socioeconomicFormLabel';
import {
  loadCityBrandingPdfAssets,
  paintLetterheadBackground,
  urlToPngAsset,
} from '@/utils/pdfCityBranding';

interface State {
  id: string;
  name: string;
  uf: string;
}

interface Municipality {
  id: string;
  name: string;
  state: string;
}

interface School {
  id: string;
  name: string;
}

interface Grade {
  id: string;
  name: string;
}

interface Class {
  id: string;
  name: string;
}

interface FormOption {
  id: string;
  name: string;
  customName?: string;
  selectedGrades?: string[];
  selectedClasses?: string[];
  gradeNames?: string[];
  schoolsCount?: number;
  responsesCompleted?: number;
  createdAt?: string;
}

interface Student {
  alunoId: string;
  alunoNome: string;
  userId: string;
  dataNascimento?: string | null;
  escolaId: string;
  escolaNome: string;
  gradeId: string;
  gradeName: string;
  classId?: string;
  className?: string;
  resposta?: string;
  formId?: string;
}

interface QuestaoResposta {
  questionId: string;
  subQuestionId?: string;
  textoPergunta: string;
  textoSubpergunta?: string;
  totalRespostasQuestao: number;
  porcentagemSobreTotal: number;
  contagem: Record<string, number>;
  alunos: {
    data: Student[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
}

interface RespostasReportData {
  formId: string;
  formTitle: string;
  totalRespostas: number;
  totalAlunos?: number;
  totalRespostasBrutas?: number;
  filtros?: Record<string, any>;
  questoes: QuestaoResposta[];
  geradoEm?: string;
}

interface UserFormSubResponse {
  subQuestionId: string;
  textoSubpergunta: string;
  resposta: string | null;
}

interface UserFormQuestionResponse {
  questionId: string;
  textoPergunta: string;
  tipo: string;
  options?: string[];
  resposta?: string | null;
  subRespostas?: UserFormSubResponse[];
}

interface UserFormResponse {
  formId: string;
  formTitle: string;
  userId: string;
  userName: string;
  serie?: string | null;
  status: string;
  startedAt?: string | null;
  completedAt?: string | null;
  questions: UserFormQuestionResponse[];
}

const FormRespostasReport = () => {
  const { toast } = useToast();

  const [selectedState, setSelectedState] = useState<string>('all');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('all');
  const [selectedForm, setSelectedForm] = useState<string>('');
  const [selectedSchools, setSelectedSchools] = useState<string[]>([]);
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);

  const [states, setStates] = useState<State[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [forms, setForms] = useState<FormOption[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);

  const [isLoadingFilters, setIsLoadingFilters] = useState(false);
  const [reportData, setReportData] = useState<RespostasReportData | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [filterDebounce, setFilterDebounce] = useState<NodeJS.Timeout | null>(null);

  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [selectedQuestaoIndex, setSelectedQuestaoIndex] = useState<number | null>(null);
  const [selectedOpcao, setSelectedOpcao] = useState<string>('');
  const [currentStudentPage, setCurrentStudentPage] = useState(1);
  const [isLoadingStudents, setIsLoadingStudents] = useState(false);
  const [downloadingUserId, setDownloadingUserId] = useState<string | null>(null);
  const [isGeneratingResultsPdf, setIsGeneratingResultsPdf] = useState(false);
  const [modalStudents, setModalStudents] = useState<Student[]>([]);
  const [modalStudentsPagination, setModalStudentsPagination] = useState<{
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  } | null>(null);
  const [studentsError, setStudentsError] = useState<string | null>(null);
  const studentsAbortRef = React.useRef<AbortController | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        setIsLoadingFilters(true);
        const options = await FormResultsFiltersApiService.getFilterOptions({});
        if (options.estados.length > 0) {
          setStates(options.estados.map((e) => ({ id: e.id, name: e.name, uf: e.uf ?? e.id })));
        }
      } catch (error) {
        console.error('Erro ao carregar filtros:', error);
        toast({ title: 'Erro ao carregar filtros', description: 'Tente novamente.', variant: 'destructive' });
      } finally {
        setIsLoadingFilters(false);
      }
    };
    load();
  }, [toast]);

  useEffect(() => {
    if (selectedState !== 'all') {
      setIsLoadingFilters(true);
      setSelectedMunicipality('all');
      setSelectedForm('');
      setSelectedSchools([]);
      setSelectedGrades([]);
      setSelectedClasses([]);
      FormResultsFiltersApiService.getFilterOptions({ estado: selectedState })
        .then((options) => {
          setMunicipalities(options.municipios.map((m) => ({ id: m.id, name: m.name, state: selectedState })));
          setForms([]);
          setSchools([]);
        })
        .catch(() => {
          setMunicipalities([]);
          setForms([]);
        })
        .finally(() => setIsLoadingFilters(false));
    } else {
      setMunicipalities([]);
      setForms([]);
      setSelectedMunicipality('all');
      setSelectedForm('');
      setSelectedSchools([]);
      setSelectedGrades([]);
      setSelectedClasses([]);
    }
  }, [selectedState]);

  useEffect(() => {
    if (selectedState !== 'all' && selectedMunicipality !== 'all') {
      setIsLoadingFilters(true);
      setSelectedForm('');
      setSelectedSchools([]);
      setSelectedGrades([]);
      setSelectedClasses([]);
      FormResultsFiltersApiService.getFilterOptions({
        estado: selectedState,
        municipio: selectedMunicipality,
      })
        .then((options) => {
          setForms(options.formularios ?? []);
          setSchools([]);
        })
        .catch(() => {
          setForms([]);
          setSchools([]);
        })
        .finally(() => setIsLoadingFilters(false));
    } else {
      setForms([]);
      setSelectedForm('');
      setSchools([]);
    }
  }, [selectedState, selectedMunicipality]);

  useEffect(() => {
    const loadSchools = async () => {
      if (selectedState === 'all' || selectedMunicipality === 'all' || !selectedForm) {
        setSchools([]);
        setSelectedSchools([]);
        return;
      }
      setIsLoadingFilters(true);
      setSelectedSchools([]);
      setSelectedGrades([]);
      setSelectedClasses([]);
      try {
        if (selectedForm === 'all') {
          const schoolsData = await FormFiltersApiService.getFormFilterSchools({
            estado: selectedState,
            municipio: selectedMunicipality,
          });
          const uniqueSchools = Array.from(
            new Map(schoolsData.map((s) => [s.id, { id: s.id, name: s.nome || s.name || '' }])).values()
          ).sort((a, b) => a.name.localeCompare(b.name));
          setSchools(uniqueSchools);
        } else {
          const options = await FormResultsFiltersApiService.getFilterOptions({
            estado: selectedState,
            municipio: selectedMunicipality,
            customName: forms.find((form) => form.id === selectedForm)?.customName,
            formulario: selectedForm,
          });
          const sorted = [...(options.escolas ?? [])].sort((a, b) => a.name.localeCompare(b.name));
          setSchools(sorted);
        }
      } catch {
        setSchools([]);
      } finally {
        setIsLoadingFilters(false);
      }
    };
    void loadSchools();
  }, [selectedState, selectedMunicipality, selectedForm, forms]);

  useEffect(() => {
    const selected = forms.find((form) => form.id === selectedForm);
    if (!selected) return;
    setSelectedGrades(selected.selectedGrades ?? []);
    setSelectedClasses(selected.selectedClasses ?? []);
  }, [forms, selectedForm]);

  useEffect(() => {
    const loadGrades = async () => {
      if (
        selectedState === 'all' ||
        selectedMunicipality === 'all' ||
        !selectedForm ||
        selectedSchools.length === 0
      ) {
        setGrades([]);
        return;
      }
      setIsLoadingFilters(true);
      const allGradesById = new Map<string, { id: string; name: string }>();
      const allGradesByName = new Map<string, string>();
      try {
        for (const schoolId of selectedSchools) {
          if (selectedForm === 'all') {
            const gradesData = await FormFiltersApiService.getFormFilterGrades({
              estado: selectedState,
              municipio: selectedMunicipality,
              escola: schoolId,
            });
            gradesData.forEach((grade) => {
              const gradeName = (grade.nome || grade.name || '').trim();
              const normalizedName = gradeName.toLowerCase();
              if (!allGradesById.has(grade.id) && !allGradesByName.has(normalizedName)) {
                allGradesById.set(grade.id, { id: grade.id, name: gradeName });
                allGradesByName.set(normalizedName, grade.id);
              }
            });
          } else {
            const options = await FormResultsFiltersApiService.getFilterOptions({
              estado: selectedState,
              municipio: selectedMunicipality,
              customName: forms.find((form) => form.id === selectedForm)?.customName,
              formulario: selectedForm,
              escola: schoolId,
            });
            (options.series ?? []).forEach((grade: { id: string; name: string }) => {
              const name = (grade.name ?? '').trim();
              const normalizedName = name.toLowerCase();
              if (!allGradesById.has(grade.id) && !allGradesByName.has(normalizedName)) {
                allGradesById.set(grade.id, { id: grade.id, name });
                allGradesByName.set(normalizedName, grade.id);
              }
            });
          }
        }
        setGrades(Array.from(allGradesById.values()).sort((a, b) => a.name.localeCompare(b.name)));
      } catch {
        setGrades([]);
      } finally {
        setIsLoadingFilters(false);
      }
    };
    void loadGrades();
  }, [selectedState, selectedMunicipality, selectedForm, selectedSchools, forms]);

  useEffect(() => {
    const loadClasses = async () => {
      if (
        selectedState === 'all' ||
        selectedMunicipality === 'all' ||
        !selectedForm ||
        selectedSchools.length === 0 ||
        selectedGrades.length === 0
      ) {
        setClasses([]);
        return;
      }
      setIsLoadingFilters(true);
      const allClassesById = new Map<string, { id: string; name: string }>();
      const allClassesByName = new Map<string, string>();
      try {
        for (const schoolId of selectedSchools) {
          for (const gradeId of selectedGrades) {
            if (selectedForm === 'all') {
              const classesData = await FormFiltersApiService.getFormFilterClasses({
                estado: selectedState,
                municipio: selectedMunicipality,
                escola: schoolId,
                serie: gradeId,
              });
              classesData.forEach((classItem) => {
                const className = (classItem.nome || classItem.name || '').trim();
                const normalizedName = className.toLowerCase();
                if (!allClassesById.has(classItem.id) && !allClassesByName.has(normalizedName)) {
                  allClassesById.set(classItem.id, { id: classItem.id, name: className });
                  allClassesByName.set(normalizedName, classItem.id);
                }
              });
            } else {
              const options = await FormResultsFiltersApiService.getFilterOptions({
                estado: selectedState,
                municipio: selectedMunicipality,
                customName: forms.find((form) => form.id === selectedForm)?.customName,
                formulario: selectedForm,
                escola: schoolId,
                serie: gradeId,
              });
              (options.turmas ?? []).forEach((t: { id: string; name: string }) => {
                const name = (t.name ?? '').trim();
                const normalizedName = name.toLowerCase();
                if (!allClassesById.has(t.id) && !allClassesByName.has(normalizedName)) {
                  allClassesById.set(t.id, { id: t.id, name });
                  allClassesByName.set(normalizedName, t.id);
                }
              });
            }
          }
        }
        setClasses(Array.from(allClassesById.values()).sort((a, b) => a.name.localeCompare(b.name)));
      } catch {
        setClasses([]);
      } finally {
        setIsLoadingFilters(false);
      }
    };
    void loadClasses();
  }, [selectedState, selectedMunicipality, selectedForm, selectedSchools, selectedGrades, forms]);

  const startPollingRespostas = useCallback(
    (basePath: string, requestConfig: { params: Record<string, string | number>; meta?: { cityId: string } }) => {
      const url = `${basePath}/respostas`;
      const interval = setInterval(async () => {
        try {
          const response = await api.get(url, requestConfig);
          if (response.status === 200) {
            clearInterval(interval);
            setIsPolling(false);
            setReportData(response.data);
            toast({ title: 'Relatório processado', description: 'Os resultados foram carregados.' });
          }
        } catch (err) {
          console.error('Erro no polling:', err);
          clearInterval(interval);
          setIsPolling(false);
        }
      }, 2500);
    },
    [toast]
  );

  const fetchReport = useCallback(async () => {
    if (
      selectedState === 'all' ||
      selectedMunicipality === 'all' ||
      !selectedForm ||
      selectedSchools.length === 0
    ) {
      return;
    }

    setIsLoadingReport(true);
    setReportData(null);

    const params: Record<string, string | number> = {
      state: selectedState,
      municipio: selectedMunicipality,
      page: 1,
      limit: 20,
    };
    if (selectedSchools.length > 0) params.escola = selectedSchools.join(',');
    if (selectedGrades.length > 0) params.serie = selectedGrades.join(',');
    if (selectedClasses.length > 0) params.turma = selectedClasses.join(',');

    const isAggregated = selectedForm === 'all';
    const basePath = isAggregated
      ? `/forms/aggregated/results`
      : `/forms/${selectedForm}/results`;
    const requestConfig =
      selectedMunicipality !== 'all'
        ? { params, meta: { cityId: selectedMunicipality } }
        : { params };

    try {
      const response = await api.get(`${basePath}/respostas`, requestConfig);
      if (response.status === 200) {
        setReportData(response.data);
      } else if (response.status === 202 && !isAggregated) {
        setIsPolling(true);
        startPollingRespostas(basePath, requestConfig);
      }
    } catch (error: any) {
      if (error.response?.status === 202 && !isAggregated) {
        setIsPolling(true);
        startPollingRespostas(basePath, requestConfig);
      } else {
        toast({
          title: 'Erro ao carregar relatório',
          description: error.response?.data?.message ?? 'Não foi possível carregar os resultados.',
          variant: 'destructive',
        });
      }
    } finally {
      setIsLoadingReport(false);
    }
  }, [
    selectedState,
    selectedMunicipality,
    selectedForm,
    selectedSchools,
    selectedGrades,
    selectedClasses,
    toast,
    startPollingRespostas,
  ]);

  useEffect(() => {
    if (filterDebounce) clearTimeout(filterDebounce);
    const hasMinimum =
      selectedState !== 'all' &&
      selectedMunicipality !== 'all' &&
      selectedForm !== '' &&
      selectedSchools.length > 0;
    if (hasMinimum) {
      const t = setTimeout(() => fetchReport(), 500);
      setFilterDebounce(t);
    } else {
      setReportData(null);
    }
    return () => {
      if (filterDebounce) clearTimeout(filterDebounce);
    };
  }, [
    selectedState,
    selectedMunicipality,
    selectedForm,
    selectedSchools,
    selectedGrades,
    selectedClasses,
    fetchReport,
  ]);

  const loadStudentsPage = useCallback(
    async (page: number, questaoIndex?: number, opcao?: string) => {
      const qIdx = questaoIndex ?? selectedQuestaoIndex;
      const opt = opcao ?? selectedOpcao;
      if (qIdx == null || !reportData?.questoes?.[qIdx] || !selectedForm || !opt) {
        return;
      }
      const questaoAtual = reportData.questoes[qIdx];
      const answerKey = questaoAtual.subQuestionId || questaoAtual.questionId;
      if (!answerKey) return;

      if (studentsAbortRef.current) {
        studentsAbortRef.current.abort();
      }
      const controller = new AbortController();
      studentsAbortRef.current = controller;

      setIsLoadingStudents(true);
      setStudentsError(null);
      const params: Record<string, string | number> = {
        state: selectedState,
        municipio: selectedMunicipality,
        answerKey,
        opcao: opt,
        page,
        limit: 20,
      };
      if (selectedSchools.length > 0) params.escola = selectedSchools.join(',');
      if (selectedGrades.length > 0) params.serie = selectedGrades.join(',');
      if (selectedClasses.length > 0) params.turma = selectedClasses.join(',');
      const url =
        selectedForm === 'all'
          ? `/forms/aggregated/results/respostas/alunos`
          : `/forms/${selectedForm}/results/respostas/alunos`;
      const requestConfig =
        selectedMunicipality !== 'all'
          ? { params, meta: { cityId: selectedMunicipality }, signal: controller.signal }
          : { params, signal: controller.signal };
      try {
        const response = await api.get(url, requestConfig);
        if (controller.signal.aborted) return;
        if (response.status === 200) {
          setModalStudents(response.data?.alunos?.data ?? []);
          setModalStudentsPagination(response.data?.alunos?.pagination ?? null);
          setCurrentStudentPage(page);
        }
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
          return;
        }
        setStudentsError('Não foi possível carregar os alunos.');
        setModalStudents([]);
        setModalStudentsPagination(null);
      } finally {
        if (!controller.signal.aborted) setIsLoadingStudents(false);
      }
    },
    [
      selectedQuestaoIndex,
      selectedOpcao,
      reportData,
      selectedForm,
      selectedState,
      selectedMunicipality,
      selectedSchools,
      selectedGrades,
      selectedClasses,
    ]
  );

  const openStudentModal = (questaoIndex: number, opcao: string) => {
    setSelectedQuestaoIndex(questaoIndex);
    setSelectedOpcao(opcao);
    setCurrentStudentPage(1);
    setModalStudents([]);
    setModalStudentsPagination(null);
    setStudentsError(null);
    setStudentModalOpen(true);
    void loadStudentsPage(1, questaoIndex, opcao);
  };

  const questao = selectedQuestaoIndex != null && reportData?.questoes?.[selectedQuestaoIndex]
    ? reportData.questoes[selectedQuestaoIndex]
    : null;
  const studentsFiltered = modalStudents;
  const pagination = modalStudentsPagination;

  const handleDownloadStudentPdf = useCallback(
    async (student: Student) => {
      if (!student.userId) {
        toast({
          title: 'Usuário não identificado',
          description: 'Não foi possível localizar o usuário deste aluno.',
          variant: 'destructive',
        });
        return;
      }

      const formId =
        (student.formId && student.formId !== 'all' ? student.formId : null) ||
        (reportData?.formId && reportData.formId !== 'all' ? reportData.formId : null) ||
        (selectedForm !== 'all' ? selectedForm : null);
      if (!formId) {
        toast({
          title: 'Formulário não identificado',
          description: 'Não foi possível identificar o questionário desta resposta.',
          variant: 'destructive',
        });
        return;
      }

      try {
        setDownloadingUserId(student.userId);

        const requestConfig =
          selectedMunicipality !== 'all'
            ? { meta: { cityId: selectedMunicipality } }
            : {};

        const response = await api.get<UserFormResponse>(
          `/forms/${formId}/responses/user/${student.userId}`,
          requestConfig
        );
        const data = response.data;

        const jsPDFModule = await import('jspdf');
        const jsPDF = (jsPDFModule as any).default || jsPDFModule;
        const autoTableModule = await import('jspdf-autotable');
        const autoTable = (autoTableModule as any).default || autoTableModule;

        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const margin = 15;
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        const branding =
          selectedMunicipality !== 'all'
            ? await loadCityBrandingPdfAssets(selectedMunicipality)
            : { letterhead: null, logo: null };

        if (branding.letterhead) {
          paintLetterheadBackground(doc, branding.letterhead, pageWidth, pageHeight);
        }
        const hasLetterhead = Boolean(branding.letterhead);
        const icoAsset = await urlToPngAsset('/AFIRME-PLAY-ico.png');
        const logoAsset = branding.logo ?? (await urlToPngAsset('/LOGO-1.png'));
        const centerX = pageWidth / 2;
        const primaryRgb: [number, number, number] = [124, 58, 237];
        const textDark: [number, number, number] = [31, 41, 55];
        const textMuted: [number, number, number] = [107, 114, 128];

        const municipioName =
          municipalities.find((m) => m.id === selectedMunicipality)?.name ||
          selectedMunicipality ||
          '';
        const escolaName = student.escolaNome;
        const serieName = data.serie ?? student.gradeName ?? '';
        const turmaName = student.className || '';
        const formTitle = data.formTitle || reportData?.formTitle || '';
        const alunoName = data.userName || student.alunoNome;

        const drawCover = () => {
          const BAND_H = 58;
          if (!hasLetterhead) {
            doc.setFillColor(255, 255, 255);
            doc.rect(0, 0, pageWidth, pageHeight, 'F');
            doc.setFillColor(...primaryRgb);
            doc.rect(0, 0, pageWidth, BAND_H, 'F');
          }

          let logoBottom = 0;
          if (logoAsset?.dataUrl && logoAsset.iw > 0 && logoAsset.ih > 0) {
            const desiredLogoWidth = 38;
            const desiredLogoHeight = (logoAsset.ih * desiredLogoWidth) / logoAsset.iw;
            const logoY = hasLetterhead ? 18 : 7;
            doc.addImage(
              logoAsset.dataUrl,
              'PNG',
              centerX - desiredLogoWidth / 2,
              logoY,
              desiredLogoWidth,
              desiredLogoHeight
            );
            logoBottom = logoY + desiredLogoHeight;
          } else {
            doc.setFontSize(18);
            doc.setTextColor(...(hasLetterhead ? primaryRgb : ([255, 255, 255] as [number, number, number])));
            doc.setFont('helvetica', 'bold');
            doc.text('AFIRME PLAY', centerX, hasLetterhead ? 30 : 22, { align: 'center' });
            logoBottom = hasLetterhead ? 36 : 28;
          }

          const titleY = hasLetterhead ? logoBottom + 10 : Math.max(logoBottom + 5, BAND_H - 17);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(17);
          doc.setTextColor(...(hasLetterhead ? primaryRgb : ([255, 255, 255] as [number, number, number])));
          doc.text('FORMULÁRIO — RESPOSTAS (ALUNO)', centerX, titleY, { align: 'center' });
          doc.setFontSize(11);
          doc.setTextColor(...(hasLetterhead ? textDark : ([255, 255, 255] as [number, number, number])));
          doc.text('QUESTIONÁRIO SOCIOECONÔMICO', centerX, titleY + 8, { align: 'center' });

          let coverY = hasLetterhead ? titleY + 14 : BAND_H + 13;
          if (municipioName) {
            doc.setFontSize(14);
            doc.setTextColor(...primaryRgb);
            doc.setFont('helvetica', 'bold');
            doc.text(municipioName.toUpperCase(), centerX, coverY, { align: 'center' });
            coverY += 8;
          }
          doc.setFontSize(11);
          doc.setTextColor(...textMuted);
          doc.setFont('helvetica', 'normal');
          doc.text('SECRETARIA MUNICIPAL DE EDUCAÇÃO', centerX, coverY, { align: 'center' });
          coverY += 14;

          const cardWidth = pageWidth - 80;
          const cardX = (pageWidth - cardWidth) / 2;
          const cardHeight = 96;
          const ACCENT_W = 4;
          doc.setFillColor(250, 250, 250);
          doc.rect(cardX, coverY, cardWidth, cardHeight, 'F');
          doc.setFillColor(...primaryRgb);
          doc.rect(cardX, coverY, ACCENT_W, cardHeight, 'F');
          doc.setDrawColor(229, 231, 235);
          doc.setLineWidth(0.4);
          doc.rect(cardX, coverY, cardWidth, cardHeight, 'S');

          let cardY = coverY + 12;
          const cardContentCenterX = cardX + ACCENT_W + (cardWidth - ACCENT_W) / 2;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13);
          doc.setTextColor(...primaryRgb);
          doc.text('INFORMAÇÕES DO RELATÓRIO', cardContentCenterX, cardY, { align: 'center' });
          cardY += 6;
          doc.setDrawColor(229, 231, 235);
          doc.setLineWidth(0.3);
          doc.line(cardX + ACCENT_W + 4, cardY, cardX + cardWidth - 4, cardY);
          cardY += 8;

          const rows: Array<{ label: string; value: string }> = [
            { label: 'MUNICÍPIO:', value: municipioName || 'N/A' },
            { label: 'ESCOLA:', value: escolaName || 'N/A' },
            { label: 'SÉRIE:', value: serieName || 'N/A' },
            { label: 'FORMULÁRIO:', value: formTitle || 'N/A' },
            { label: 'ALUNO:', value: alunoName || 'N/A' },
          ];
          if (turmaName) rows.splice(3, 0, { label: 'TURMA:', value: turmaName });

          const leftColX = cardX + ACCENT_W + 15;
          const labelWidth = 50;
          const valueMaxWidth = cardWidth - labelWidth - 30;
          doc.setFontSize(9);
          for (const row of rows) {
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...primaryRgb);
            doc.text(row.label, leftColX, cardY);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(...textDark);
            const lines = doc.splitTextToSize(row.value, valueMaxWidth);
            doc.text(lines, leftColX + labelWidth, cardY);
            cardY += Math.max(7, lines.length * 5);
          }
        };

        const drawInternalHeader = (title: string): number => {
          const BAND_H = 20;
          doc.setFillColor(...primaryRgb);
          doc.rect(0, 0, pageWidth, BAND_H, 'F');
          if (icoAsset?.dataUrl && icoAsset.iw > 0 && icoAsset.ih > 0) {
            const icoH = 14;
            const icoW = (icoAsset.iw * icoH) / icoAsset.ih;
            doc.addImage(icoAsset.dataUrl, 'PNG', margin, (BAND_H - icoH) / 2, icoW, icoH);
          } else {
            doc.setFontSize(8);
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.text('AFIRME PLAY', margin, BAND_H / 2 + 2);
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(11);
          doc.setTextColor(255, 255, 255);
          doc.text(title, pageWidth - margin, BAND_H / 2 + 2, { align: 'right' });
          return BAND_H + 10;
        };

        drawCover();
        doc.addPage();
        let y = drawInternalHeader('FORMULÁRIO — RESPOSTAS (ALUNO)');

        const ensureSpace = (heightNeeded: number) => {
          if (y + heightNeeded > pageHeight - margin) {
            doc.addPage();
            y = drawInternalHeader('FORMULÁRIO — RESPOSTAS (ALUNO)');
          }
        };

        data.questions.forEach((question, index) => {
          ensureSpace(25);

          const perguntaTexto = `${index + 1}. ${question.textoPergunta}`;
          doc.setFontSize(11);
          doc.setFont('helvetica', 'bold');
          doc.text(perguntaTexto, margin, y);
          y += 6;

          const hasSub = question.subRespostas && question.subRespostas.length > 0;

          if (hasSub) {
            const options = question.options ?? [];
            const subRespostas = question.subRespostas ?? [];
            const head = [['Item', ...options]];
            const body = subRespostas.map((sub) => {
              const row: string[] = [sub.textoSubpergunta];
              options.forEach(() => row.push(''));
              return row;
            });

            const startY = y;
            autoTable(doc as any, {
              startY,
              head,
              body,
              theme: 'grid',
              margin: { left: margin, right: margin },
              styles: {
                fontSize: 9,
                cellPadding: 2,
                halign: 'center',
                valign: 'middle',
              },
              headStyles: {
                fillColor: primaryRgb,
                textColor: [255, 255, 255],
                fontStyle: 'bold',
              },
              columnStyles: {
                0: { halign: 'left' },
              },
              didDrawCell: (cellData: any) => {
                if (cellData.section !== 'body') return;
                const colIndex = cellData.column?.index ?? 0;
                const rowIndex = cellData.row?.index ?? 0;
                if (colIndex < 1 || rowIndex >= subRespostas.length) return;
                const option = options[colIndex - 1];
                const selected = subRespostas[rowIndex]?.resposta === option;
                const cx = cellData.cell.x + cellData.cell.width / 2;
                const cy = cellData.cell.y + cellData.cell.height / 2;
                const r = 2;
                if (selected) {
                  doc.setFillColor(...primaryRgb);
                  doc.circle(cx, cy, r, 'F');
                } else {
                  doc.setDrawColor(...textMuted);
                  doc.setLineWidth(0.3);
                  doc.circle(cx, cy, r, 'S');
                }
              },
            } as any);

            const finalY =
              (doc as any).lastAutoTable?.finalY ??
              (doc as any).previousAutoTable?.finalY ??
              startY + 20;
            y = finalY + 8;
          } else {
            const respostaTexto = question.resposta ?? 'Não respondeu';
            const boxHeight = 12;
            ensureSpace(boxHeight + 6);

            doc.setDrawColor(...primaryRgb);
            doc.setFillColor(243, 232, 255);

            const boxWidth = pageWidth - margin * 2;
            if ((doc as any).roundedRect) {
              (doc as any).roundedRect(margin, y, boxWidth, boxHeight, 3, 3, 'FD');
            } else {
              doc.rect(margin, y, boxWidth, boxHeight, 'FD');
            }

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.setTextColor(...textDark);
            doc.text(respostaTexto || 'Não respondeu', margin + 4, y + 7);

            y += boxHeight + 8;
          }
        });

        const safeAluno = alunoName.replace(/[\\/:*?"<>|]/g, '_');
        const safeForm = (formTitle || 'questionario').replace(/[\\/:*?"<>|]/g, '_');
        const fileName = `Questionario_socioeconomico_${safeAluno}_${safeForm}.pdf`;

        doc.save(fileName);

        toast({
          title: 'PDF gerado',
          description: 'O PDF com as respostas do aluno foi criado com sucesso.',
        });
      } catch (error) {
        console.error('Erro ao gerar PDF do aluno:', error);
        toast({
          title: 'Erro ao gerar PDF',
          description: 'Não foi possível gerar o PDF das respostas do aluno.',
          variant: 'destructive',
        });
      } finally {
        setDownloadingUserId(null);
      }
    },
    [
      municipalities,
      reportData,
      selectedForm,
      selectedMunicipality,
      toast,
    ]
  );

  const handleDownloadResultsPdf = useCallback(async () => {
    if (!reportData?.questoes?.length) return;

    try {
      setIsGeneratingResultsPdf(true);

      const jsPDFModule = await import('jspdf');
      const jsPDF = (jsPDFModule as any).default || jsPDFModule;
      const autoTableModule = await import('jspdf-autotable');
      const autoTable = (autoTableModule as any).default || autoTableModule;

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const margin = 15;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const centerX = pageWidth / 2;

      const branding =
        selectedMunicipality !== 'all'
          ? await loadCityBrandingPdfAssets(selectedMunicipality)
          : { letterhead: null, logo: null };

      if (branding.letterhead) {
        paintLetterheadBackground(doc, branding.letterhead, pageWidth, pageHeight);
      }
      const hasLetterhead = Boolean(branding.letterhead);
      const icoAsset = await urlToPngAsset('/AFIRME-PLAY-ico.png');
      const logoAsset = branding.logo ?? (await urlToPngAsset('/LOGO-1.png'));
      const primaryRgb: [number, number, number] = [124, 58, 237];
      const textDark: [number, number, number] = [31, 41, 55];
      const textMuted: [number, number, number] = [107, 114, 128];

      const municipioName =
        municipalities.find((m) => m.id === selectedMunicipality)?.name || selectedMunicipality || '';
      const escolaNames =
        selectedSchools.length === 0
          ? '—'
          : selectedSchools
              .map((id) => schools.find((s) => s.id === id)?.name)
              .filter(Boolean)
              .join(', ') || '—';
      const formTitle = reportData.formTitle || '';
      const serieNames =
        selectedGrades.length === 0
          ? '—'
          : selectedGrades
              .map((id) => grades.find((g) => g.id === id)?.name)
              .filter(Boolean)
              .join(', ') || '—';
      const turmaNames =
        selectedClasses.length === 0
          ? '—'
          : selectedClasses
              .map((id) => classes.find((c) => c.id === id)?.name)
              .filter(Boolean)
              .join(', ') || '—';

      const drawCover = () => {
        const BAND_H = 58;
        if (!hasLetterhead) {
          doc.setFillColor(255, 255, 255);
          doc.rect(0, 0, pageWidth, pageHeight, 'F');
          doc.setFillColor(...primaryRgb);
          doc.rect(0, 0, pageWidth, BAND_H, 'F');
        }

        let logoBottom = 0;
        if (logoAsset?.dataUrl && logoAsset.iw > 0 && logoAsset.ih > 0) {
          const desiredLogoWidth = 38;
          const desiredLogoHeight = (logoAsset.ih * desiredLogoWidth) / logoAsset.iw;
          const logoY = hasLetterhead ? 18 : 7;
          doc.addImage(
            logoAsset.dataUrl,
            'PNG',
            centerX - desiredLogoWidth / 2,
            logoY,
            desiredLogoWidth,
            desiredLogoHeight
          );
          logoBottom = logoY + desiredLogoHeight;
        } else {
          doc.setFontSize(18);
          doc.setTextColor(...(hasLetterhead ? primaryRgb : ([255, 255, 255] as [number, number, number])));
          doc.setFont('helvetica', 'bold');
          doc.text('AFIRME PLAY', centerX, hasLetterhead ? 30 : 22, { align: 'center' });
          logoBottom = hasLetterhead ? 36 : 28;
        }

        const titleY = hasLetterhead ? logoBottom + 10 : Math.max(logoBottom + 5, BAND_H - 17);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(17);
        doc.setTextColor(...(hasLetterhead ? primaryRgb : ([255, 255, 255] as [number, number, number])));
        doc.text('FORMULÁRIO — RESULTADOS', centerX, titleY, { align: 'center' });
        doc.setFontSize(11);
        doc.setTextColor(...(hasLetterhead ? textDark : ([255, 255, 255] as [number, number, number])));
        doc.text('QUESTIONÁRIO SOCIOECONÔMICO', centerX, titleY + 8, { align: 'center' });

        let coverY = hasLetterhead ? titleY + 14 : BAND_H + 13;
        if (municipioName) {
          doc.setFontSize(14);
          doc.setTextColor(...primaryRgb);
          doc.setFont('helvetica', 'bold');
          doc.text(municipioName.toUpperCase(), centerX, coverY, { align: 'center' });
          coverY += 8;
        }
        doc.setFontSize(11);
        doc.setTextColor(...textMuted);
        doc.setFont('helvetica', 'normal');
        doc.text('SECRETARIA MUNICIPAL DE EDUCAÇÃO', centerX, coverY, { align: 'center' });
        coverY += 14;

        const cardWidth = pageWidth - 80;
        const cardX = (pageWidth - cardWidth) / 2;
        const cardHeight = 98;
        const ACCENT_W = 4;
        doc.setFillColor(250, 250, 250);
        doc.rect(cardX, coverY, cardWidth, cardHeight, 'F');
        doc.setFillColor(...primaryRgb);
        doc.rect(cardX, coverY, ACCENT_W, cardHeight, 'F');
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.4);
        doc.rect(cardX, coverY, cardWidth, cardHeight, 'S');

        let cardY = coverY + 12;
        const cardContentCenterX = cardX + ACCENT_W + (cardWidth - ACCENT_W) / 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(...primaryRgb);
        doc.text('INFORMAÇÕES DO RELATÓRIO', cardContentCenterX, cardY, { align: 'center' });
        cardY += 6;
        doc.setDrawColor(229, 231, 235);
        doc.setLineWidth(0.3);
        doc.line(cardX + ACCENT_W + 4, cardY, cardX + cardWidth - 4, cardY);
        cardY += 8;

        const rows: Array<{ label: string; value: string }> = [
          { label: 'MUNICÍPIO:', value: municipioName || 'N/A' },
          { label: 'ESCOLA(S):', value: escolaNames || '—' },
          { label: 'FORMULÁRIO:', value: formTitle || 'N/A' },
          { label: 'SÉRIE(S):', value: serieNames || '—' },
          { label: 'TURMA(S):', value: turmaNames || '—' },
          { label: 'TOTAL RESPOSTAS:', value: String(reportData.totalRespostas ?? 0) },
        ];
        const leftColX = cardX + ACCENT_W + 15;
        const labelWidth = 54;
        const valueMaxWidth = cardWidth - labelWidth - 30;
        doc.setFontSize(9);
        for (const row of rows) {
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(...primaryRgb);
          doc.text(row.label, leftColX, cardY);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(...textDark);
          const lines = doc.splitTextToSize(row.value, valueMaxWidth);
          doc.text(lines, leftColX + labelWidth, cardY);
          cardY += Math.max(7, lines.length * 5);
        }
      };

      const drawInternalHeader = (title: string): number => {
        const BAND_H = 20;
        doc.setFillColor(...primaryRgb);
        doc.rect(0, 0, pageWidth, BAND_H, 'F');
        if (icoAsset?.dataUrl && icoAsset.iw > 0 && icoAsset.ih > 0) {
          const icoH = 14;
          const icoW = (icoAsset.iw * icoH) / icoAsset.ih;
          doc.addImage(icoAsset.dataUrl, 'PNG', margin, (BAND_H - icoH) / 2, icoW, icoH);
        } else {
          doc.setFontSize(8);
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.text('AFIRME PLAY', margin, BAND_H / 2 + 2);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(255, 255, 255);
        doc.text(title, pageWidth - margin, BAND_H / 2 + 2, { align: 'right' });
        return BAND_H + 10;
      };

      drawCover();
      doc.addPage();
      let y = drawInternalHeader('FORMULÁRIO — RESULTADOS');

      // Páginas seguintes: uma seção por questão (mesmo estilo da tela)
      const ensureSpace = (heightNeeded: number) => {
        if (y + heightNeeded > pageHeight - margin) {
          doc.addPage();
          y = drawInternalHeader('FORMULÁRIO — RESULTADOS');
        }
      };

      reportData.questoes.forEach((q) => {
        ensureSpace(30);

        const titulo = q.textoSubpergunta
          ? `${q.textoPergunta} — ${q.textoSubpergunta}`
          : q.textoPergunta;
        const totalQuestao = q.totalRespostasQuestao ?? 0;
        const pctTotal = (q.porcentagemSobreTotal ?? 0).toFixed(1);
        const contagem = q.contagem && typeof q.contagem === 'object' ? q.contagem : {};

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(titulo, margin, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...textDark);
        doc.text(
          `Total de respostas na pergunta: ${totalQuestao} (${pctTotal}% do total)`,
          margin,
          y
        );
        y += 6;

        const head = [['Opção', 'Frequência Absoluta (N° de alunos)', 'Percentual Relativo (%)']];
        const body = Object.entries(contagem).map(([opcao, count]) => {
          const pct =
            totalQuestao > 0 ? ((Number(count) / totalQuestao) * 100).toFixed(1) : '0.0';
          return [opcao, String(count), `${pct}%`];
        });

        const startY = y;
        autoTable(doc as any, {
          startY,
          head,
          body,
          theme: 'grid',
          margin: { left: margin, right: margin },
          styles: {
            fontSize: 9,
            cellPadding: 2,
            valign: 'middle',
          },
          headStyles: {
            fillColor: primaryRgb,
            textColor: [255, 255, 255],
            fontStyle: 'bold',
          },
          columnStyles: {
            0: { cellWidth: 'auto' },
            1: { halign: 'center' },
            2: { halign: 'center' },
          },
        } as any);

        const finalY =
          (doc as any).lastAutoTable?.finalY ??
          (doc as any).previousAutoTable?.finalY ??
          startY + 15;
        y = finalY + 10;
      });

      const safeTitle = (formTitle || 'resultados').replace(/[\\/:*?"<>|]/g, '_');
      const dateStr = new Date().toISOString().split('T')[0];
      doc.save(`Resultados_questionario_${safeTitle}_${dateStr}.pdf`);

      toast({
        title: 'PDF gerado',
        description: 'O relatório de resultados foi exportado com sucesso.',
      });
    } catch (error) {
      console.error('Erro ao gerar PDF dos resultados:', error);
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível exportar o relatório em PDF.',
        variant: 'destructive',
      });
    } finally {
      setIsGeneratingResultsPdf(false);
    }
  }, [
    reportData,
    municipalities,
    schools,
    grades,
    classes,
    selectedMunicipality,
    selectedSchools,
    selectedGrades,
    selectedClasses,
    toast,
  ]);

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
          <BarChart3 className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
          Resultados Socioeconomicos
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base">
          Respostas por pergunta do questionário socioeconômico
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filtros
          </CardTitle>
          <CardDescription>Selecione os filtros para gerar o relatório de respostas</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Estado *</label>
              <Select value={selectedState} onValueChange={setSelectedState} disabled={isLoadingFilters}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {states.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Município *</label>
              <Select
                value={selectedMunicipality}
                onValueChange={setSelectedMunicipality}
                disabled={isLoadingFilters || selectedState === 'all'}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      isLoadingFilters
                        ? 'Carregando...'
                        : municipalities.length === 0
                          ? 'Nenhum disponível'
                          : 'Selecione o município'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {municipalities.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Formulário *</label>
              <Select
                value={selectedForm}
                onValueChange={setSelectedForm}
                disabled={isLoadingFilters || selectedState === 'all' || selectedMunicipality === 'all'}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      isLoadingFilters
                        ? 'Carregando...'
                        : forms.length === 0 && selectedMunicipality !== 'all'
                          ? 'Nenhum formulário'
                          : 'Selecione o formulário'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos (agregado)</SelectItem>
                  {forms.map((f) => {
                    const full = buildSocioeconomicFormLabel(f);
                    const short = truncateLabel(full);
                    return (
                      <SelectItem key={f.id} value={f.id} textValue={full}>
                        <TooltipProvider delayDuration={300}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="block max-w-[min(40rem,70vw)] truncate">{short}</span>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-md break-words">{full}</TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Escola(s) *</label>
              <FormMultiSelect
                options={schools.map((s) => ({ id: s.id, name: s.name }))}
                selected={selectedSchools}
                onChange={setSelectedSchools}
                placeholder={
                  selectedSchools.length === 0 ? 'Selecione escolas' : `${selectedSchools.length} selecionada(s)`
                }
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Série(s)</label>
              <FormMultiSelect
                options={grades.map((g) => ({ id: g.id, name: g.name }))}
                selected={selectedGrades}
                onChange={setSelectedGrades}
                placeholder={
                  selectedGrades.length === 0 ? 'Todas' : `${selectedGrades.length} selecionada(s)`
                }
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Turma(s)</label>
              <FormMultiSelect
                options={classes.map((c) => ({ id: c.id, name: c.name }))}
                selected={selectedClasses}
                onChange={setSelectedClasses}
                placeholder={
                  selectedClasses.length === 0 ? 'Todas' : `${selectedClasses.length} selecionada(s)`
                }
              />
            </div>
          </div>
          {(isLoadingReport || isPolling) && (
            <div className="mt-4 p-3 bg-primary/10 rounded-lg border border-primary/20">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <p className="text-sm text-primary">
                  {isPolling ? 'Processando relatório...' : 'Carregando dados...'}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {reportData && reportData.questoes && reportData.questoes.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              {reportData.totalRespostas != null && (
                <div className="space-y-1 text-muted-foreground">
                  <p>
                    {selectedForm === 'all' && reportData.totalRespostasBrutas != null ? (
                      <>
                        Total: <strong>{reportData.totalAlunos ?? reportData.totalRespostas}</strong> aluno
                        {(reportData.totalAlunos ?? reportData.totalRespostas) !== 1 ? 's' : ''}
                        {' '}({reportData.totalRespostasBrutas} respostas)
                      </>
                    ) : (
                      <>
                        Total de respostas: <strong>{reportData.totalRespostas}</strong>
                      </>
                    )}
                    {` — ${
                      selectedForm === 'all'
                        ? 'Todos (agregado)'
                        : (forms.find((f) => f.id === selectedForm)?.customName
                          || forms.find((f) => f.id === selectedForm)?.name
                          || reportData.formTitle
                          || '')
                    }`}
                  </p>
                  <p className="text-xs">
                    Escola: <strong>{
                      (reportData.filtros?.escolaNome
                        || (Array.isArray(reportData.filtros?.escolaNomes)
                          ? reportData.filtros.escolaNomes.filter(Boolean).join(', ')
                          : null)
                        || (selectedSchools.length
                          ? schools.filter((s) => selectedSchools.includes(s.id)).map((s) => s.name).join(', ')
                          : null)
                        || 'Todas')
                    }</strong>
                    {' · '}
                    Série: <strong>{
                      reportData.filtros?.serieName
                        || (selectedGrades.length
                          ? grades.filter((g) => selectedGrades.includes(g.id)).map((g) => g.name).join(', ')
                          : 'Todas')
                    }</strong>
                    {' · '}
                    Turma: <strong>{
                      reportData.filtros?.turmaName
                        || (selectedClasses.length
                          ? classes.filter((c) => selectedClasses.includes(c.id)).map((c) => c.name).join(', ')
                          : 'Todas')
                    }</strong>
                  </p>
                </div>
              )}
            </div>
            <Button
              onClick={handleDownloadResultsPdf}
              disabled={isGeneratingResultsPdf}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {isGeneratingResultsPdf ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Gerando PDF...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Exportar resultados em PDF
                </>
              )}
            </Button>
          </div>
          <div className="space-y-6">
            {reportData.questoes.map((q, idx) => {
              const totalQuestao = q.totalRespostasQuestao ?? 0;
              const contagem = q.contagem && typeof q.contagem === 'object' ? q.contagem : {};
              const titulo = q.textoSubpergunta
                ? `${q.textoPergunta} — ${q.textoSubpergunta}`
                : q.textoPergunta;
              return (
                <Card key={q.questionId + (q.subQuestionId ?? '')}>
                  <CardHeader>
                    <CardTitle className="text-base">{titulo}</CardTitle>
                    <CardDescription>
                      Total de respostas na pergunta: {totalQuestao} ({q.porcentagemSobreTotal?.toFixed(1) ?? 0}% do total)
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-primary text-primary-foreground hover:bg-primary/90">
                          <TableHead className="text-primary-foreground font-medium">Opção</TableHead>
                          <TableHead className="text-primary-foreground font-medium">
                            Frequência Absoluta (N° de alunos)
                          </TableHead>
                          <TableHead className="text-primary-foreground font-medium">
                            Percentual Relativo (%)
                          </TableHead>
                          <TableHead className="text-primary-foreground font-medium w-[120px]">
                            Detalhes
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {Object.entries(contagem).map(([opcao, count]) => {
                          const pct =
                            totalQuestao > 0 ? ((Number(count) / totalQuestao) * 100).toFixed(1) : '0.0';
                          return (
                            <TableRow key={opcao}>
                              <TableCell className="font-medium">{opcao}</TableCell>
                              <TableCell>{count}</TableCell>
                              <TableCell>{pct}%</TableCell>
                              <TableCell>
                                <Button
                                  size="sm"
                                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                                  onClick={() => openStudentModal(idx, opcao)}
                                >
                                  <Eye className="h-4 w-4 mr-1" />
                                  Respostas
                                </Button>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {reportData && (!reportData.questoes || reportData.questoes.length === 0) && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Nenhuma pergunta encontrada para os filtros selecionados.
          </CardContent>
        </Card>
      )}

      <Dialog open={studentModalOpen} onOpenChange={setStudentModalOpen}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Respostas: {selectedOpcao}
            </DialogTitle>
            <DialogDescription>
              Alunos que responderam &quot;{selectedOpcao}&quot;
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto">
            {isLoadingStudents ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : studentsError ? (
              <div className="text-center py-8 space-y-3">
                <p className="text-muted-foreground">{studentsError}</p>
                <Button
                  variant="outline"
                  onClick={() => void loadStudentsPage(currentStudentPage)}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : studentsFiltered.length > 0 ? (
              <div className="space-y-3">
                {studentsFiltered.map((student) => (
                  <Card key={student.alunoId} className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h4 className="font-semibold">{student.alunoNome}</h4>
                        <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <School className="h-4 w-4" />
                            <span>{student.escolaNome}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <GraduationCap className="h-4 w-4" />
                            <span>
                              {student.gradeName}
                              {student.className ? ` — ${student.className}` : ''}
                            </span>
                          </div>
                          {student.resposta != null && (
                            <div className="mt-2 p-2 bg-muted rounded text-xs">
                              <strong>Resposta:</strong> {student.resposta}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="ml-4">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadStudentPdf(student)}
                          disabled={downloadingUserId === student.userId}
                        >
                          {downloadingUserId === student.userId ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                              Gerando PDF...
                            </>
                          ) : (
                            <>
                              <Download className="h-4 w-4 mr-1" />
                              Baixar PDF
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                Nenhum aluno encontrado para esta opção.
              </div>
            )}
          </div>
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t">
              <div className="text-sm text-muted-foreground">
                Página {pagination.page} de {pagination.totalPages} ({pagination.total} no total)
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadStudentsPage(currentStudentPage - 1)}
                  disabled={currentStudentPage <= 1 || isLoadingStudents}
                >
                  <ChevronLeft className="h-4 w-4" />
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => loadStudentsPage(currentStudentPage + 1)}
                  disabled={currentStudentPage >= pagination.totalPages || isLoadingStudents}
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FormRespostasReport;
