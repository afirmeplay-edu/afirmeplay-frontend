import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  Download,
  Filter,
  Loader2,
  RefreshCw,
  Sigma,
  Target,
  Users2,
} from 'lucide-react';
import { AlunosFiltroSelect } from '@/components/filters/AlunosFiltroSelect';
import { RelatorioConsolidadoItensPicker } from '@/components/reports/relatorio-geral/RelatorioConsolidadoItensPicker';
import type { RelatorioConsolidadoItemOption } from '@/components/reports/relatorio-geral/RelatorioConsolidadoItensModal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormMultiSelect } from '@/components/ui/form-multi-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  RESULTADOS_ALUNOS_FILTRO_PADRAO,
  labelResultadosAlunosFiltro,
  type ResultadosAlunosFiltro,
} from '@/constants/resultadosAlunosFiltro';
import { UI_MSG } from '@/constants/uiMessages';
import { useAuth } from '@/context/authContext';
import { useToast } from '@/hooks/use-toast';
import { EvaluationResultsApiService } from '@/services/evaluation/evaluationResultsApi';
import {
  ParticipationReportApiService,
  reportEntityTypeForFlow,
} from '@/services/reports/participationReportApi';
import { generateRelatorioTurmaPdf } from '@/services/reports/relatorioTurmaPdf';
import type {
  ParticipationFilterEntity,
  ParticipationReportFlow,
} from '@/types/participation-report';
import type { RelatorioTurmaEscola, RelatorioTurmaNivelLabel } from '@/types/relatorio-turma';
import {
  buildRelatorioTurmaEscolas,
  mapWithConcurrency,
  type RelatorioTurmaFetchResult,
} from '@/utils/reports/buildRelatorioTurmaSecao';
import { getReportProficiencyTagClass } from '@/utils/report/reportTagStyles';
import { SchoolYearSelect } from '@/components/filters/SchoolYearSelect';
import { useSchoolYear } from '@/hooks/useSchoolYear';
import { formatCycleTitle } from '@/lib/applicationCycle';
import { toUserFacingErrorMessage } from '@/utils/userFacingError';
import {
  cityIdQueryParamForAdmin,
  getRestrictionMessage,
  getUserHierarchyContext,
  validateReportAccess,
  type UserHierarchyContext,
} from '@/utils/userHierarchy';

type FilterOption = ParticipationFilterEntity;

const CONCURRENCY = 3;

type RelatorioTurmaProps = {
  flow?: ParticipationReportFlow;
  hidePageHeading?: boolean;
};

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function getAxiosStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

function DestaqueCard({
  icon: Icon,
  title,
  value,
  subtitle,
  badge,
}: {
  icon: typeof BookOpen;
  title: string;
  value: string;
  subtitle: string;
  badge?: RelatorioTurmaNivelLabel | null;
}) {
  return (
    <Card className="shadow-sm">
      <CardContent className="flex items-start gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {title}
          </p>
          <p className="mt-0.5 text-2xl font-bold tabular-nums leading-tight">{value}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          {badge ? (
            <span className={`mt-2 ${getReportProficiencyTagClass(badge)}`}>{badge}</span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function EscolaBloco({ escola }: { escola: RelatorioTurmaEscola }) {
  return (
    <section className="break-before-page space-y-4 print:break-before-page">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Building2 className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold uppercase tracking-tight text-foreground sm:text-lg">
            {escola.escolaNome}
          </h2>
          <p className="text-sm text-muted-foreground">
            {escola.totalTurmas} {escola.totalTurmas === 1 ? 'turma' : 'turmas'}
            {escola.municipioNome ? ` · ${escola.municipioNome}` : ''}
          </p>
        </div>
      </div>

      {escola.error ? (
        <div className="flex items-start gap-2 rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{escola.error}</span>
        </div>
      ) : (
        <>
          {escola.avisos && escola.avisos.length > 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {escola.avisos.map((aviso) => (
                <p key={aviso}>{aviso}</p>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <DestaqueCard
              icon={BookOpen}
              title="Média geral LP"
              value={formatNumber(escola.mediaLP)}
              subtitle="Língua Portuguesa"
            />
            <DestaqueCard
              icon={Calculator}
              title="Média geral MAT"
              value={formatNumber(escola.mediaMAT)}
              subtitle="Matemática"
            />
            <DestaqueCard
              icon={Sigma}
              title="Média geral"
              value={formatNumber(escola.mediaGeral)}
              subtitle="Todas Disciplinas"
            />
            <DestaqueCard
              icon={Target}
              title="Proficiência média"
              value={formatNumber(escola.mediaProficiencia, 0)}
              subtitle="Nível da escola"
              badge={escola.nivelProficiencia}
            />
          </div>

          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow className="bg-primary hover:bg-primary">
                  <TableHead className="whitespace-nowrap text-primary-foreground">Série</TableHead>
                  <TableHead className="whitespace-nowrap text-primary-foreground">Turma</TableHead>
                  <TableHead className="whitespace-nowrap text-right text-primary-foreground">
                    Nota Média LP
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-right text-primary-foreground">
                    Nota Média MAT
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-right text-primary-foreground">
                    Nota Média Geral
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-right text-primary-foreground">
                    Proficiência Média
                  </TableHead>
                  <TableHead className="whitespace-nowrap text-primary-foreground">
                    Nível de Proficiência
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {escola.turmas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                      Nenhuma turma neste recorte.
                    </TableCell>
                  </TableRow>
                ) : (
                  escola.turmas.map((t, idx) => (
                    <TableRow key={`${t.serie}::${t.turma}::${idx}`}>
                      <TableCell className="whitespace-nowrap font-medium">{t.serie}</TableCell>
                      <TableCell className="whitespace-nowrap">{t.turma}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(t.notaLP)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(t.notaMAT)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(t.notaGeral)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNumber(t.proficiencia, 0)}
                      </TableCell>
                      <TableCell>
                        {t.nivel ? (
                          <span className={getReportProficiencyTagClass(t.nivel)}>{t.nivel}</span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </section>
  );
}

export default function RelatorioTurma({
  flow = 'digital',
  hidePageHeading = false,
}: RelatorioTurmaProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [schoolYear] = useSchoolYear();

  const isCartao = flow === 'cartao';
  const instrumentLabel = isCartao ? 'Cartões resposta' : 'Avaliações';
  const instrumentSingular = isCartao ? 'cartão-resposta' : 'avaliação';
  const instrumentPluralLower = isCartao ? 'cartões-resposta' : 'avaliações';
  const reportEntityType = reportEntityTypeForFlow(flow);
  const filtrosEntity = useMemo(
    () => (reportEntityType ? { report_entity_type: reportEntityType } : {}),
    [reportEntityType]
  );

  const normalizedRole = (user?.role ?? '').toLowerCase();
  const roleRequiresSpecificSchool = ['diretor', 'coordenador', 'professor'].includes(normalizedRole);

  const [userHierarchyContext, setUserHierarchyContext] = useState<UserHierarchyContext | null>(null);
  const [isLoadingHierarchy, setIsLoadingHierarchy] = useState(true);

  const [estados, setEstados] = useState<FilterOption[]>([]);
  const [municipios, setMunicipios] = useState<FilterOption[]>([]);
  const [avaliacoesOpcoes, setAvaliacoesOpcoes] = useState<RelatorioConsolidadoItemOption[]>([]);
  const [escolas, setEscolas] = useState<FilterOption[]>([]);

  const [selectedEstado, setSelectedEstado] = useState('all');
  const [selectedMunicipio, setSelectedMunicipio] = useState('all');
  const [selectedAvaliacoes, setSelectedAvaliacoes] = useState<string[]>([]);
  const [selectedEscolas, setSelectedEscolas] = useState<string[]>([]);
  const [selectedAlunos, setSelectedAlunos] = useState<ResultadosAlunosFiltro>(
    RESULTADOS_ALUNOS_FILTRO_PADRAO
  );

  const [loadingEstados, setLoadingEstados] = useState(false);
  const [loadingMunicipios, setLoadingMunicipios] = useState(false);
  const [loadingAvaliacoes, setLoadingAvaliacoes] = useState(false);
  const [loadingEscolas, setLoadingEscolas] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);

  const [paginas, setPaginas] = useState<RelatorioTurmaEscola[] | null>(null);

  const adminCityIdQuery = useMemo(
    () =>
      cityIdQueryParamForAdmin(
        user?.role,
        selectedMunicipio === 'all' ? undefined : selectedMunicipio
      ),
    [user?.role, selectedMunicipio]
  );

  const canGenerate =
    selectedEstado !== 'all' &&
    selectedMunicipio !== 'all' &&
    selectedAvaliacoes.length > 0;

  const escolaOptions = useMemo(
    () => escolas.map((e) => ({ id: e.id, name: e.nome })),
    [escolas]
  );

  const pdfFilterLabels = useMemo(() => {
    const estadoNome = estados.find((s) => s.id === selectedEstado)?.nome || selectedEstado;
    const municipioNome =
      municipios.find((m) => m.id === selectedMunicipio)?.nome || selectedMunicipio;
    const avaliacoesLabel = selectedAvaliacoes
      .map((id) => avaliacoesOpcoes.find((a) => a.id === id)?.titulo || id)
      .join(', ');
    const escolasLabel =
      selectedEscolas.length === 0
        ? 'Todas'
        : selectedEscolas.map((id) => escolas.find((e) => e.id === id)?.nome || id).join(', ');

    return {
      estado: estadoNome,
      municipio: municipioNome,
      avaliacoes: avaliacoesLabel || '—',
      avaliacoesLabel: instrumentLabel,
      escolas: escolasLabel,
      alunos: labelResultadosAlunosFiltro(selectedAlunos),
      origem: isCartao ? 'Cartão-resposta' : 'Avaliação online',
    };
  }, [
    estados,
    municipios,
    avaliacoesOpcoes,
    escolas,
    selectedEstado,
    selectedMunicipio,
    selectedAvaliacoes,
    selectedEscolas,
    selectedAlunos,
    instrumentLabel,
    isCartao,
    schoolYear,
  ]);

  useEffect(() => {
    if (user && !['admin', 'professor', 'diretor', 'coordenador', 'tecadm'].includes(user.role)) {
      toast({
        title: 'Acesso negado',
        description: 'Você não tem permissão para acessar esta página.',
        variant: 'destructive',
      });
      navigate('/app');
    }
  }, [user, navigate, toast]);

  useEffect(() => {
    const loadHierarchy = async () => {
      if (!user?.id || !user?.role) {
        setIsLoadingHierarchy(false);
        return;
      }
      try {
        setIsLoadingHierarchy(true);
        const context = await getUserHierarchyContext(user.id, user.role);
        setUserHierarchyContext(context);

        if (context.municipality) {
          setSelectedMunicipio(context.municipality.id);
          try {
            const opcoes = await ParticipationReportApiService.getOpcoesFiltros({
              ...filtrosEntity,
            });
            const matched = opcoes.estados.find(
              (s) =>
                s.id === context.municipality!.state ||
                s.nome.toLowerCase() === context.municipality!.state?.toLowerCase()
            );
            if (matched) setSelectedEstado(matched.id);
          } catch {
            // silenciar
          }
        }
        if (context.school) {
          setSelectedEscolas([context.school.id]);
        }
      } catch {
        toast({
          title: 'Aviso',
          description:
            'Não foi possível carregar suas permissões. Algumas funcionalidades podem estar limitadas.',
          variant: 'destructive',
        });
      } finally {
        setIsLoadingHierarchy(false);
      }
    };
    void loadHierarchy();
  }, [user?.id, user?.role, toast, filtrosEntity]);

  useEffect(() => {
    let cancelled = false;
    setLoadingEstados(true);
    ParticipationReportApiService.getOpcoesFiltros({ ...filtrosEntity })
      .then((data) => {
        if (!cancelled) setEstados(data.estados ?? []);
      })
      .catch(() => {
        if (!cancelled) setEstados([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEstados(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filtrosEntity, schoolYear]);

  useEffect(() => {
    if (selectedEstado === 'all') {
      setMunicipios([]);
      return;
    }
    let cancelled = false;
    setLoadingMunicipios(true);
    ParticipationReportApiService.getOpcoesFiltros({
      ...filtrosEntity,
      estado: selectedEstado,
    })
      .then((data) => {
        if (!cancelled) setMunicipios(data.municipios ?? []);
      })
      .catch(() => {
        if (!cancelled) setMunicipios([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMunicipios(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedEstado, filtrosEntity, schoolYear]);

  useEffect(() => {
    if (selectedEstado === 'all' || selectedMunicipio === 'all') {
      setAvaliacoesOpcoes([]);
      return;
    }
    let cancelled = false;
    setLoadingAvaliacoes(true);
    ParticipationReportApiService.getOpcoesFiltros({
      ...filtrosEntity,
      estado: selectedEstado,
      municipio: selectedMunicipio,
    })
      .then((data) => {
        if (cancelled) return;
        setAvaliacoesOpcoes(
          (data.avaliacoes ?? []).map((a) => ({
            id: a.id,
            titulo: formatCycleTitle(a.titulo, schoolYear),
            disciplinas: a.disciplinas,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setAvaliacoesOpcoes([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingAvaliacoes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedEstado, selectedMunicipio, filtrosEntity, schoolYear]);

  useEffect(() => {
    if (
      selectedEstado === 'all' ||
      selectedMunicipio === 'all' ||
      selectedAvaliacoes.length === 0
    ) {
      setEscolas([]);
      return;
    }
    let cancelled = false;
    setLoadingEscolas(true);
    ParticipationReportApiService.getOpcoesFiltros({
      ...filtrosEntity,
      estado: selectedEstado,
      municipio: selectedMunicipio,
      avaliacoes: selectedAvaliacoes,
    })
      .then((data) => {
        if (cancelled) return;
        const nextEscolas = data.escolas ?? [];
        setEscolas(nextEscolas);
        const schoolId = userHierarchyContext?.school?.id;
        if (roleRequiresSpecificSchool && schoolId) {
          setSelectedEscolas([schoolId]);
        } else {
          setSelectedEscolas((prev) => prev.filter((id) => nextEscolas.some((e) => e.id === id)));
        }
      })
      .catch(() => {
        if (!cancelled) setEscolas([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEscolas(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedEstado,
    selectedMunicipio,
    selectedAvaliacoes,
    roleRequiresSpecificSchool,
    userHierarchyContext?.school?.id,
    filtrosEntity,
    schoolYear,
  ]);

  const handleEstadoChange = useCallback(
    (value: string) => {
      setSelectedEstado(value);
      setSelectedMunicipio('all');
      setSelectedAvaliacoes([]);
      setSelectedEscolas(
        roleRequiresSpecificSchool && userHierarchyContext?.school?.id
          ? [userHierarchyContext.school.id]
          : []
      );
      setPaginas(null);
    },
    [roleRequiresSpecificSchool, userHierarchyContext?.school?.id]
  );

  const handleMunicipioChange = useCallback(
    (value: string) => {
      setSelectedMunicipio(value);
      setSelectedAvaliacoes([]);
      setSelectedEscolas(
        roleRequiresSpecificSchool && userHierarchyContext?.school?.id
          ? [userHierarchyContext.school.id]
          : []
      );
      setPaginas(null);
    },
    [roleRequiresSpecificSchool, userHierarchyContext?.school?.id]
  );

  const handleAvaliacoesChange = useCallback((ids: string[]) => {
    setSelectedAvaliacoes(ids);
    setPaginas(null);
  }, []);

  const handleEscolasChange = useCallback(
    (ids: string[]) => {
      if (roleRequiresSpecificSchool && userHierarchyContext?.school?.id) {
        setSelectedEscolas([userHierarchyContext.school.id]);
      } else {
        setSelectedEscolas(ids);
      }
      setPaginas(null);
    },
    [roleRequiresSpecificSchool, userHierarchyContext?.school?.id]
  );

  const handleGenerate = async () => {
    if (!canGenerate) return;

    if (userHierarchyContext && user?.role) {
      const validation = validateReportAccess(
        user.role,
        {
          state: selectedEstado,
          municipality: selectedMunicipio,
          school:
            selectedEscolas.length === 1
              ? selectedEscolas[0]
              : roleRequiresSpecificSchool
                ? userHierarchyContext.school?.id
                : undefined,
        },
        userHierarchyContext
      );
      if (!validation.isValid) {
        toast({
          title: 'Acesso negado',
          description: validation.reason || 'Você não tem permissão para gerar este relatório.',
          variant: 'destructive',
        });
        return;
      }
    }

    const escolasAlvo =
      selectedEscolas.length > 0
        ? escolas.filter((e) => selectedEscolas.includes(e.id))
        : escolas;

    if (escolasAlvo.length === 0) {
      toast({
        title: 'Selecione escolas',
        description: 'Nenhuma escola disponível para os filtros atuais.',
        variant: 'destructive',
      });
      return;
    }

    const municipioNome =
      municipios.find((m) => m.id === selectedMunicipio)?.nome || selectedMunicipio;

    type Par = {
      avaliacaoId: string;
      avaliacaoTitulo: string;
      escolaId: string;
      escolaNome: string;
    };

    const pares: Par[] = [];
    for (const avaliacaoId of selectedAvaliacoes) {
      const avaliacaoTitulo =
        avaliacoesOpcoes.find((a) => a.id === avaliacaoId)?.titulo || avaliacaoId;
      for (const escola of escolasAlvo) {
        pares.push({
          avaliacaoId,
          avaliacaoTitulo,
          escolaId: escola.id,
          escolaNome: escola.nome,
        });
      }
    }

    try {
      setGenerating(true);
      setProgressLabel(`0 / ${pares.length}`);
      let done = 0;

      const results = await mapWithConcurrency(pares, CONCURRENCY, async (par) => {
        try {
          const payload = await EvaluationResultsApiService.getRelatorioCompleto(par.avaliacaoId, {
            schoolId: par.escolaId,
            cityId: selectedMunicipio !== 'all' ? selectedMunicipio : undefined,
            adminCityIdQuery: adminCityIdQuery || undefined,
            alunos: selectedAlunos,
            reportEntityType,
            // Poll mais curto: escola sem turmas fica em not_found para sempre no backend.
            maxPollAttempts: 30,
            pollIntervalMs: 2000,
            maxConsecutiveNotFound: 8, // ~16s se nunca sair de not_found
          });
          const ok: RelatorioTurmaFetchResult = {
            ok: true,
            payload,
            escolaId: par.escolaId,
            escolaNome: par.escolaNome,
            municipioNome,
            avaliacaoId: par.avaliacaoId,
            avaliacaoTitulo: par.avaliacaoTitulo,
          };
          return ok;
        } catch (error) {
          const status = getAxiosStatus(error);
          const raw = toUserFacingErrorMessage(
            error,
            'Não foi possível carregar os dados desta combinação.'
          );
          const message =
            status === 404 || /not_found persistente|não encontrado no cache/i.test(raw)
              ? isCartao
                ? 'Cartão-resposta não aplicado nesta escola (ou sem turmas no recorte).'
                : 'Avaliação não aplicada nesta escola (ou sem turmas no recorte).'
              : /timeout|celery|não ficou pronto/i.test(raw)
                ? 'Relatório ainda não disponível no cache. Suba o worker Celery no backend e gere novamente (o endpoint /reports/dados-json depende dele).'
                : raw;
          const err: RelatorioTurmaFetchResult = {
            ok: false,
            escolaId: par.escolaId,
            escolaNome: par.escolaNome,
            municipioNome,
            avaliacaoId: par.avaliacaoId,
            avaliacaoTitulo: par.avaliacaoTitulo,
            error: message,
          };
          return err;
        } finally {
          done += 1;
          setProgressLabel(`${done} / ${pares.length}`);
        }
      });

      const ordered = buildRelatorioTurmaEscolas(results);
      setPaginas(ordered);

      const withData = ordered.filter((s) => !s.error && s.turmas.length > 0);
      if (withData.length === 0) {
        toast({
          title: 'Relatório gerado',
          description: UI_MSG.NO_DATA_FOR_FILTER,
        });
      }
    } catch (error) {
      toast({
        title: 'Erro ao gerar relatório',
        description: toUserFacingErrorMessage(
          error,
          'Não foi possível gerar o relatório. Tente novamente.'
        ),
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
      setProgressLabel(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!paginas?.length) return;

    if (userHierarchyContext && user?.role) {
      const validation = validateReportAccess(
        user.role,
        {
          state: selectedEstado,
          municipality: selectedMunicipio,
          school:
            selectedEscolas.length === 1
              ? selectedEscolas[0]
              : roleRequiresSpecificSchool
                ? userHierarchyContext.school?.id
                : undefined,
        },
        userHierarchyContext
      );
      if (!validation.isValid) {
        toast({
          title: 'Acesso negado',
          description: validation.reason || 'Você não tem permissão para exportar este relatório.',
          variant: 'destructive',
        });
        return;
      }
    }

    try {
      setGeneratingPdf(true);
      await generateRelatorioTurmaPdf({
        escolas: paginas,
        labels: pdfFilterLabels,
        cityId: selectedMunicipio !== 'all' ? selectedMunicipio : null,
      });
      toast({
        title: 'Relatório baixado',
        description: 'O PDF do Relatório por turma foi salvo no seu dispositivo.',
      });
    } catch (error) {
      console.error(error);
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o PDF. Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const isLoadingFilters =
    isLoadingHierarchy ||
    loadingEstados ||
    loadingMunicipios ||
    loadingAvaliacoes ||
    loadingEscolas;

  return (
    <div className="space-y-6">
      {!hidePageHeading && (
        <header className="space-y-1.5">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight sm:gap-3 sm:text-3xl">
            <Users2 className="h-7 w-7 shrink-0 text-primary sm:h-8 sm:w-8" />
            Relatório por turma
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Médias e proficiência por turma, agrupadas por escola
            {isCartao ? ' (cartão-resposta)' : ''}. Itens separados de 1º e 2º ano (LP/MAT) são
            reunidos na mesma linha.
          </p>
          {user?.role && (
            <p className="text-sm text-blue-600 dark:text-blue-400">
              {getRestrictionMessage(user.role)}
            </p>
          )}
        </header>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="h-4 w-4" />
            Filtros
          </CardTitle>
          <CardDescription>
            Estado, município e ao menos um {instrumentSingular} são obrigatórios. Sem escolas
            selecionadas, o relatório usa todas as escolas do recorte.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <SchoolYearSelect />
            <div className="space-y-2">
              <label className="text-sm font-medium">Estado</label>
              <Select
                value={selectedEstado}
                onValueChange={handleEstadoChange}
                disabled={loadingEstados}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Selecione…</SelectItem>
                  {estados.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Município</label>
              <Select
                value={selectedMunicipio}
                onValueChange={handleMunicipioChange}
                disabled={selectedEstado === 'all' || loadingMunicipios}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o município" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Selecione…</SelectItem>
                  {municipios.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <AlunosFiltroSelect
                value={selectedAlunos}
                onChange={(v) => {
                  setSelectedAlunos(v);
                  setPaginas(null);
                }}
              />
            </div>
          </div>

          <RelatorioConsolidadoItensPicker
            label={instrumentLabel}
            items={avaliacoesOpcoes}
            selected={selectedAvaliacoes}
            onChange={handleAvaliacoesChange}
            disabled={selectedMunicipio === 'all'}
            loading={loadingAvaliacoes}
            placeholder={
              selectedMunicipio === 'all'
                ? 'Selecione o município primeiro'
                : `Selecione um ou mais ${instrumentPluralLower}`
            }
            modalTitle={`Selecionar ${instrumentPluralLower}`}
            entityLabel={instrumentPluralLower}
            emptyMessage={`Nenhum ${instrumentSingular} encontrado para os filtros.`}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Escola(s)</label>
              <FormMultiSelect
                options={escolaOptions}
                selected={selectedEscolas}
                onChange={handleEscolasChange}
                placeholder={
                  selectedAvaliacoes.length === 0
                    ? `Selecione ao menos um ${instrumentSingular}`
                    : loadingEscolas
                      ? 'Carregando…'
                      : selectedEscolas.length === 0
                        ? 'Todas as escolas'
                        : `${selectedEscolas.length} selecionada(s)`
                }
                className={
                  selectedAvaliacoes.length === 0 ||
                  loadingEscolas ||
                  roleRequiresSpecificSchool
                    ? 'pointer-events-none opacity-60'
                    : undefined
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button onClick={handleGenerate} disabled={!canGenerate || generating || isLoadingFilters}>
              {generating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Gerando{progressLabel ? ` (${progressLabel})` : '…'}
                </>
              ) : (
                <>
                  <BarChart3 className="mr-2 h-4 w-4" />
                  Gerar relatório
                </>
              )}
            </Button>
            {paginas && (
              <>
                <Button variant="outline" onClick={() => setPaginas(null)} disabled={generating}>
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Limpar
                </Button>
                <Button
                  variant="outline"
                  onClick={handleDownloadPdf}
                  disabled={generatingPdf || generating}
                >
                  {generatingPdf ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Gerando PDF…
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-4 w-4" />
                      Baixar PDF
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {paginas && (
        <div className="space-y-10">
          {paginas.map((escola) => (
            <EscolaBloco key={escola.key} escola={escola} />
          ))}
        </div>
      )}
    </div>
  );
}
