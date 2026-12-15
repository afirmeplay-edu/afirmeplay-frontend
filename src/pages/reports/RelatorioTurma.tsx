import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Download,
  Filter,
  Loader2,
  RefreshCw,
  Users2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
import { ParticipationReportApiService } from '@/services/reports/participationReportApi';
import { generateRelatorioTurmaPdf } from '@/services/reports/relatorioTurmaPdf';
import type { ParticipationFilterEntity } from '@/types/participation-report';
import type { RelatorioTurmaSecao } from '@/types/relatorio-turma';
import {
  buildRelatorioTurmaSecao,
  buildRelatorioTurmaSecaoErro,
  mapWithConcurrency,
} from '@/utils/reports/buildRelatorioTurmaSecao';
import { toUserFacingErrorMessage } from '@/utils/userFacingError';
import {
  cityIdQueryParamForAdmin,
  getRestrictionMessage,
  getUserHierarchyContext,
  validateReportAccess,
  type UserHierarchyContext,
} from '@/utils/userHierarchy';

type FilterOption = ParticipationFilterEntity;

const CHART_NOTA = '#33658A';
const CHART_PROF = '#758E4F';
const CONCURRENCY = 3;

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function getAxiosStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

function SecaoHeader({ secao }: { secao: RelatorioTurmaSecao }) {
  return (
    <div className="rounded-md border bg-muted/40 px-3 py-2.5 sm:px-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <h2 className="text-sm font-semibold text-foreground sm:text-base">{secao.escolaNome}</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">{secao.municipioNome}</p>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
        Avaliação: <span className="font-medium text-foreground">{secao.avaliacaoTitulo}</span>
      </p>
    </div>
  );
}

function CompactChart({
  title,
  data,
  color,
  valueKey,
}: {
  title: string;
  data: Array<{ turma: string; value: number }>;
  color: string;
  valueKey: string;
}) {
  if (data.length === 0) {
    return (
      <div className="rounded-md border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
        Sem dados de {title.toLowerCase()}
      </div>
    );
  }

  const height = Math.min(280, Math.max(120, data.length * 22));

  return (
    <div className="rounded-md border p-2">
      <p className="mb-1 px-1 text-xs font-medium text-muted-foreground">{title}</p>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 10 }} />
            <YAxis
              type="category"
              dataKey="turma"
              width={78}
              tick={{ fontSize: 10 }}
              interval={0}
            />
            <Tooltip
              formatter={(value: number) => [formatNumber(value, value >= 100 ? 0 : 1), valueKey]}
            />
            <Bar dataKey="value" fill={color} radius={[0, 3, 3, 0]} barSize={12} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function RelatorioTurma() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();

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

  const [secoes, setSecoes] = useState<RelatorioTurmaSecao[] | null>(null);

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
      escolas: escolasLabel,
      alunos: labelResultadosAlunosFiltro(selectedAlunos),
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
            const opcoes = await ParticipationReportApiService.getOpcoesFiltros({});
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
  }, [user?.id, user?.role, toast]);

  useEffect(() => {
    let cancelled = false;
    setLoadingEstados(true);
    ParticipationReportApiService.getOpcoesFiltros({})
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
  }, []);

  useEffect(() => {
    if (selectedEstado === 'all') {
      setMunicipios([]);
      return;
    }
    let cancelled = false;
    setLoadingMunicipios(true);
    ParticipationReportApiService.getOpcoesFiltros({ estado: selectedEstado })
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
  }, [selectedEstado]);

  useEffect(() => {
    if (selectedEstado === 'all' || selectedMunicipio === 'all') {
      setAvaliacoesOpcoes([]);
      return;
    }
    let cancelled = false;
    setLoadingAvaliacoes(true);
    ParticipationReportApiService.getOpcoesFiltros({
      estado: selectedEstado,
      municipio: selectedMunicipio,
    })
      .then((data) => {
        if (cancelled) return;
        setAvaliacoesOpcoes(
          (data.avaliacoes ?? []).map((a) => ({
            id: a.id,
            titulo: a.titulo,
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
  }, [selectedEstado, selectedMunicipio]);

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
      setSecoes(null);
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
      setSecoes(null);
    },
    [roleRequiresSpecificSchool, userHierarchyContext?.school?.id]
  );

  const handleAvaliacoesChange = useCallback((ids: string[]) => {
    setSelectedAvaliacoes(ids);
    setSecoes(null);
  }, []);

  const handleEscolasChange = useCallback(
    (ids: string[]) => {
      if (roleRequiresSpecificSchool && userHierarchyContext?.school?.id) {
        setSelectedEscolas([userHierarchyContext.school.id]);
      } else {
        setSelectedEscolas(ids);
      }
      setSecoes(null);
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
            // Evita esperar 10 min por combinação quando o worker não está no ar
            maxPollAttempts: 36,
            pollIntervalMs: 5000,
          });
          return buildRelatorioTurmaSecao({
            payload,
            escolaId: par.escolaId,
            escolaNome: par.escolaNome,
            municipioNome,
            avaliacaoId: par.avaliacaoId,
            avaliacaoTitulo: par.avaliacaoTitulo,
          });
        } catch (error) {
          const status = getAxiosStatus(error);
          const raw = toUserFacingErrorMessage(
            error,
            'Não foi possível carregar os dados desta combinação.'
          );
          const message =
            status === 404
              ? 'Avaliação não aplicada nesta escola (ou sem turmas no recorte).'
              : /timeout|celery|não ficou pronto|não encontrado/i.test(raw)
                ? 'Relatório ainda não disponível no cache. Suba o worker Celery no backend e gere novamente (o endpoint /reports/dados-json depende dele).'
                : raw;
          return buildRelatorioTurmaSecaoErro({
            escolaId: par.escolaId,
            escolaNome: par.escolaNome,
            municipioNome,
            avaliacaoId: par.avaliacaoId,
            avaliacaoTitulo: par.avaliacaoTitulo,
            error: message,
          });
        } finally {
          done += 1;
          setProgressLabel(`${done} / ${pares.length}`);
        }
      });

      const ordered = [...results].sort((a, b) => {
        const m = a.municipioNome.localeCompare(b.municipioNome, 'pt-BR');
        if (m !== 0) return m;
        const e = a.escolaNome.localeCompare(b.escolaNome, 'pt-BR');
        if (e !== 0) return e;
        return a.avaliacaoTitulo.localeCompare(b.avaliacaoTitulo, 'pt-BR');
      });

      setSecoes(ordered);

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
    if (!secoes?.length) return;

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
        secoes,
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
      <header className="space-y-1.5">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight sm:gap-3 sm:text-3xl">
          <Users2 className="h-7 w-7 shrink-0 text-primary sm:h-8 sm:w-8" />
          Relatório por turma
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Notas, proficiência, participação e níveis por turma, com várias escolas e avaliações no
          mesmo relatório.
        </p>
        {user?.role && (
          <p className="text-sm text-blue-600 dark:text-blue-400">
            {getRestrictionMessage(user.role)}
          </p>
        )}
      </header>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Filter className="h-4 w-4" />
            Filtros
          </CardTitle>
          <CardDescription>
            Estado, município e ao menos uma avaliação são obrigatórios. Sem escolas selecionadas,
            o relatório usa todas as escolas do recorte.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                  setSecoes(null);
                }}
              />
            </div>
          </div>

          <RelatorioConsolidadoItensPicker
            label="Avaliações"
            items={avaliacoesOpcoes}
            selected={selectedAvaliacoes}
            onChange={handleAvaliacoesChange}
            disabled={selectedMunicipio === 'all'}
            loading={loadingAvaliacoes}
            placeholder={
              selectedMunicipio === 'all'
                ? 'Selecione o município primeiro'
                : 'Selecione uma ou mais avaliações'
            }
            modalTitle="Selecionar avaliações"
            entityLabel="avaliações"
            emptyMessage="Nenhuma avaliação encontrada para os filtros."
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
                    ? 'Selecione ao menos uma avaliação'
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
            {secoes && (
              <>
                <Button variant="outline" onClick={() => setSecoes(null)} disabled={generating}>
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

      {secoes && (
        <div className="space-y-8">
          {secoes.map((secao) => {
            const chartNota = secao.turmas
              .filter((t) => t.nota != null)
              .map((t) => ({ turma: t.turma, value: t.nota as number }));
            const chartProf = secao.turmas
              .filter((t) => t.proficiencia != null)
              .map((t) => ({ turma: t.turma, value: t.proficiencia as number }));

            return (
              <section key={secao.key} className="space-y-3">
                <SecaoHeader secao={secao} />

                {secao.error ? (
                  <div className="flex items-start gap-2 rounded-md border border-dashed px-3 py-4 text-sm text-muted-foreground">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{secao.error}</span>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <Card className="shadow-none">
                        <CardHeader className="space-y-0 p-3 pb-1">
                          <CardDescription className="text-xs">Nota geral</CardDescription>
                          <CardTitle className="text-xl tabular-nums">
                            {formatNumber(secao.mediaNotaGeral)}
                          </CardTitle>
                        </CardHeader>
                      </Card>
                      <Card className="shadow-none">
                        <CardHeader className="space-y-0 p-3 pb-1">
                          <CardDescription className="text-xs">Proficiência geral</CardDescription>
                          <CardTitle className="text-xl tabular-nums">
                            {formatNumber(secao.mediaProficienciaGeral, 0)}
                          </CardTitle>
                        </CardHeader>
                      </Card>
                      <Card className="shadow-none">
                        <CardHeader className="space-y-0 p-3 pb-1">
                          <CardDescription className="text-xs">Participação</CardDescription>
                          <CardTitle className="text-xl tabular-nums">
                            {secao.participacao
                              ? formatPercent(secao.participacao.percentual)
                              : '—'}
                          </CardTitle>
                        </CardHeader>
                        {secao.participacao && (
                          <CardContent className="px-3 pb-3 pt-0 text-xs text-muted-foreground">
                            {secao.participacao.avaliados} de {secao.participacao.matriculados}{' '}
                            avaliados
                          </CardContent>
                        )}
                      </Card>
                    </div>

                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      <CompactChart
                        title="Nota geral por turma"
                        data={chartNota}
                        color={CHART_NOTA}
                        valueKey="Nota"
                      />
                      <CompactChart
                        title="Proficiência geral por turma"
                        data={chartProf}
                        color={CHART_PROF}
                        valueKey="Proficiência"
                      />
                    </div>

                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="whitespace-nowrap">Turma</TableHead>
                            <TableHead className="text-right">Mat.</TableHead>
                            <TableHead className="text-right">Aval.</TableHead>
                            <TableHead className="text-right">%</TableHead>
                            <TableHead className="text-right">Nota</TableHead>
                            <TableHead className="text-right">Prof.</TableHead>
                            <TableHead className="text-right">A.Bás.</TableHead>
                            <TableHead className="text-right">Bás.</TableHead>
                            <TableHead className="text-right">Adeq.</TableHead>
                            <TableHead className="text-right">Avan.</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {secao.turmas.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={10} className="py-6 text-center text-muted-foreground">
                                Nenhuma turma neste recorte.
                              </TableCell>
                            </TableRow>
                          ) : (
                            secao.turmas.map((t) => (
                              <TableRow key={t.turma}>
                                <TableCell className="font-medium whitespace-nowrap">
                                  {t.turma}
                                  {t.shift ? (
                                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                                      ({t.shift})
                                    </span>
                                  ) : null}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {t.matriculados}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {t.avaliados}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {formatPercent(t.percentual)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {formatNumber(t.nota)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {formatNumber(t.proficiencia, 0)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {t.abaixo_do_basico}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">{t.basico}</TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {t.adequado}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {t.avancado}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>

                    {secao.disciplinasExtra.length > 0 && secao.turmas.length > 0 ? (
                      <div className="overflow-x-auto rounded-md border">
                        <p className="border-b bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground">
                          Disciplinas por turma (nota / proficiência)
                        </p>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Turma</TableHead>
                              {secao.disciplinasExtra.map((d) => (
                                <TableHead key={d} className="text-right whitespace-nowrap">
                                  {d}
                                </TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {secao.turmas.map((t) => (
                              <TableRow key={`disc-${t.turma}`}>
                                <TableCell className="font-medium whitespace-nowrap">
                                  {t.turma}
                                </TableCell>
                                {secao.disciplinasExtra.map((d) => {
                                  const cell = secao.porDisciplina[d]?.[t.turma];
                                  return (
                                    <TableCell
                                      key={`${t.turma}-${d}`}
                                      className="text-right tabular-nums text-xs"
                                    >
                                      {cell
                                        ? `${formatNumber(cell.nota)} / ${formatNumber(cell.proficiencia, 0)}`
                                        : '—'}
                                    </TableCell>
                                  );
                                })}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    ) : null}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
