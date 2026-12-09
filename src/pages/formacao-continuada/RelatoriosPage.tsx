import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import {
  Award,
  BarChart3,
  Clock,
  FileSpreadsheet,
  Info,
  Loader2,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormacaoSelector } from '@/components/formacao-continuada/FormacaoSelector';
import {
  calcularFrequenciaColetiva,
  calcularPercentualLancados,
  formatPercentPtBr,
  formatReferenciaProfissional,
} from '@/components/formacao-continuada/formacaoContinuadaFormat';
import { useToast } from '@/hooks/use-toast';
import {
  exportarRelatorioExcel,
  getErrorMessage,
  obterRelatorioEncontros,
  obterRelatorioImpressao,
  obterRelatorioProfissionais,
  type FiltroSituacaoRelatorio,
  type Formacao,
  type RelatorioEncontrosResponse,
  type RelatorioProfissionaisResponse,
  type RelatorioProfissionalItem,
  type SituacaoRelatorio,
} from '@/services/formacaoContinuadaService';
import { downloadRelatorioFormacaoPdf } from '@/services/reports/relatorioFormacaoPdf';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import { formatDataBr, formatDuracao } from '@/types/formacao-continuada';

const SITUATION_OPTIONS: ReadonlyArray<{
  value: SituacaoRelatorio;
  label: string;
}> = [
  { value: 'apto', label: 'Apto' },
  { value: 'abaixo_do_minimo', label: 'Abaixo do mínimo' },
  { value: 'chamada_pendente', label: 'Chamada pendente' },
  { value: 'em_andamento', label: 'Em andamento' },
  { value: 'sem_encontros', label: 'Sem encontros' },
];

function isAbortError(err: unknown): boolean {
  if (axios.isCancel(err)) return true;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'ERR_CANCELED'
  ) {
    return true;
  }
  return false;
}

function situationBadgeClass(situation: SituacaoRelatorio): string {
  if (situation === 'apto') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
  }
  if (situation === 'abaixo_do_minimo') {
    return 'border-red-200 bg-red-50 text-red-800 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300';
  }
  return 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
}

export default function RelatoriosPage() {
  const { toast } = useToast();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);

  const [formacoesCount, setFormacoesCount] = useState<number | null>(null);
  const [unfilteredReport, setUnfilteredReport] =
    useState<RelatorioProfissionaisResponse | null>(null);
  const [filteredItems, setFilteredItems] = useState<RelatorioProfissionalItem[]>([]);
  const [meetingsReport, setMeetingsReport] =
    useState<RelatorioEncontrosResponse | null>(null);

  const [loadingBase, setLoadingBase] = useState(false);
  const [loadingFilter, setLoadingFilter] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const [situation, setSituation] = useState<FiltroSituacaoRelatorio>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const baseReqSeqRef = useRef(0);
  const filterReqSeqRef = useRef(0);
  const prevFormacaoIdRef = useRef<string | null>(null);

  const handleFormacoesLoaded = useCallback((list: Formacao[]) => {
    setFormacoesCount(list.length);
  }, []);

  // Debounce da busca (~300ms)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Ao trocar de formação: limpar busca/filtro e carregar dados base (sem filtro) + encontros
  useEffect(() => {
    if (prevFormacaoIdRef.current !== formacaoId) {
      prevFormacaoIdRef.current = formacaoId;
      setSituation('all');
      setSearchInput('');
      setDebouncedSearch('');
    }

    if (!formacaoId) {
      setUnfilteredReport(null);
      setFilteredItems([]);
      setMeetingsReport(null);
      setLoadingBase(false);
      setLoadingFilter(false);
      return;
    }

    const controller = new AbortController();
    const seq = ++baseReqSeqRef.current;
    // Invalida qualquer filtro anterior em andamento
    filterReqSeqRef.current += 1;

    setLoadingBase(true);
    setLoadingFilter(false);

    (async () => {
      try {
        const [profData, meetData] = await Promise.all([
          obterRelatorioProfissionais(
            formacaoId,
            { situation: 'all' },
            controller.signal,
          ),
          obterRelatorioEncontros(formacaoId, controller.signal),
        ]);
        if (controller.signal.aborted || baseReqSeqRef.current !== seq) return;
        setUnfilteredReport(profData);
        setFilteredItems(Array.isArray(profData.items) ? profData.items : []);
        setMeetingsReport(meetData);
      } catch (err) {
        if (isAbortError(err) || baseReqSeqRef.current !== seq) return;
        setUnfilteredReport(null);
        setFilteredItems([]);
        setMeetingsReport(null);
        toast({
          title: 'Não foi possível carregar o relatório',
          description: getErrorMessage(err),
          variant: 'destructive',
        });
      } finally {
        if (baseReqSeqRef.current === seq) {
          setLoadingBase(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [formacaoId, toast]);

  // Filtro por situação e busca (atualiza apenas a tabela "Por profissional")
  useEffect(() => {
    if (!formacaoId) return;

    // Sem filtro ativo: usa diretamente a lista já carregada sem filtro
    if (situation === 'all' && !debouncedSearch) {
      filterReqSeqRef.current += 1;
      setLoadingFilter(false);
      if (unfilteredReport && unfilteredReport.formation.id === formacaoId) {
        setFilteredItems(
          Array.isArray(unfilteredReport.items) ? unfilteredReport.items : [],
        );
      }
      return;
    }

    const controller = new AbortController();
    const seq = ++filterReqSeqRef.current;
    setLoadingFilter(true);

    (async () => {
      try {
        const data = await obterRelatorioProfissionais(
          formacaoId,
          { situation, search: debouncedSearch },
          controller.signal,
        );
        if (controller.signal.aborted || filterReqSeqRef.current !== seq) return;
        setFilteredItems(Array.isArray(data.items) ? data.items : []);
      } catch (err) {
        if (isAbortError(err) || filterReqSeqRef.current !== seq) return;
        toast({
          title: 'Não foi possível filtrar os profissionais',
          description: getErrorMessage(err),
          variant: 'destructive',
        });
      } finally {
        if (filterReqSeqRef.current === seq) {
          setLoadingFilter(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [formacaoId, situation, debouncedSearch, unfilteredReport, toast]);

  const frequenciaColetiva = useMemo(() => {
    if (!unfilteredReport) return null;
    return calcularFrequenciaColetiva(unfilteredReport.items);
  }, [unfilteredReport]);

  const totalInscritos = unfilteredReport?.summary.total ?? 0;
  const bySituation = unfilteredReport?.summary.bySituation;
  const minAttendancePercent =
    unfilteredReport?.minAttendancePercent ??
    unfilteredReport?.formation.minAttendancePercent ??
    75;
  const cargaPrevista =
    unfilteredReport?.formation.totalWorkloadFormatted ||
    formatDuracao(unfilteredReport?.formation.totalWorkloadMinutes ?? 0);

  const actionsDisabled =
    !formacaoId || loadingBase || !unfilteredReport || totalInscritos === 0;

  const handlePrintPdf = async () => {
    if (!formacaoId || actionsDisabled || printingPdf) return;
    setPrintingPdf(true);
    try {
      const printData = await obterRelatorioImpressao(formacaoId);
      await downloadRelatorioFormacaoPdf(printData);
    } catch (err) {
      toast({
        title: 'Não foi possível gerar o PDF do relatório',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setPrintingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!formacaoId || actionsDisabled || exportingExcel) return;
    setExportingExcel(true);
    try {
      await exportarRelatorioExcel(formacaoId, {
        situation,
        search: searchInput.trim(),
        tituloFormacao: unfilteredReport?.formation.title,
      });
    } catch (err) {
      toast({
        title: 'Não foi possível exportar o Excel',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const hasActiveFilter = situation !== 'all' || Boolean(debouncedSearch);
  const meetings = meetingsReport?.items ?? [];

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Relatório de participação
          </h1>
          <p className="text-sm text-muted-foreground">
            {unfilteredReport?.formation.title ||
              'Acompanhe a frequência por profissional e por encontro, imprima ou exporte em Excel.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={handlePrintPdf}
            disabled={actionsDisabled || printingPdf}
          >
            {printingPdf ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Printer className="mr-2 h-4 w-4" />
            )}
            {printingPdf ? 'Gerando PDF…' : 'Imprimir / PDF'}
          </Button>
          <Button
            onClick={handleExportExcel}
            disabled={actionsDisabled || exportingExcel}
          >
            {exportingExcel ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="mr-2 h-4 w-4" />
            )}
            {exportingExcel ? 'Exportando…' : 'Exportar Excel'}
          </Button>
        </div>
      </div>

      {/* Seletor de formação */}
      <FormacaoSelector onLoaded={handleFormacoesLoaded} />

      {/* Sem formações cadastradas */}
      {formacoesCount === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nenhuma formação cadastrada</CardTitle>
            <CardDescription>
              Cadastre uma formação continuada para visualizar os relatórios de participação.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link to="/app/formacao-continuada/formacoes">Ir para Formações</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Nenhuma formação selecionada */}
      {formacoesCount !== 0 && !formacaoId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Selecione uma formação</CardTitle>
            <CardDescription>
              Escolha uma formação acima para consultar os indicadores e tabelas de frequência.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {/* Conteúdo principal */}
      {formacaoId && (
        <>
          {/* 4 Cards de métricas */}
          {loadingBase ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardHeader className="pb-2">
                    <Skeleton className="h-4 w-28" />
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <Skeleton className="h-7 w-20" />
                    <Skeleton className="h-3 w-36" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Inscritos
                  </CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{totalInscritos}</div>
                  <p className="text-xs text-muted-foreground">Nesta formação</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Carga prevista
                  </CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{cargaPrevista}</div>
                  <p className="text-xs text-muted-foreground">Por profissional</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Frequência
                  </CardTitle>
                  <BarChart3 className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {formatPercentPtBr(frequenciaColetiva)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Sobre a carga total da turma
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Aptos
                  </CardTitle>
                  <Award className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{bySituation?.apto ?? 0}</div>
                  <p className="text-xs text-muted-foreground">
                    Mínimo de {formatPercentPtBr(minAttendancePercent)}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Nota explicativa */}
          <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              A frequência considera os minutos cumpridos em relação a todos os previstos.
              Enquanto houver pendências, o percentual é provisório. A coluna “Lançados”
              considera apenas os encontros com marcação individual. A aptidão usa o valor
              sem arredondamento.
            </p>
          </div>

          {/* Card: Por profissional */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Por profissional</CardTitle>
              <CardDescription>
                A impressão inclui a turma inteira; o Excel aplica o filtro atual na aba
                Por Profissional.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Filtros */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar por nome ou e-mail"
                    className="pl-9"
                    disabled={loadingBase}
                  />
                </div>
                <Select
                  value={situation}
                  onValueChange={(v) => setSituation(v as FiltroSituacaoRelatorio)}
                  disabled={loadingBase}
                >
                  <SelectTrigger className="w-full sm:w-[260px]">
                    <SelectValue placeholder="Todas as situações" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      Todas as situações ({totalInscritos})
                    </SelectItem>
                    {SITUATION_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label} ({bySituation?.[opt.value] ?? 0})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Tabela por profissional */}
              {loadingBase ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : totalInscritos === 0 ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhum profissional vinculado a esta formação.{' '}
                  <Link
                    to="/app/formacao-continuada/profissionais"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    Vincular profissionais
                  </Link>
                </div>
              ) : filteredItems.length === 0 && !loadingFilter ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {hasActiveFilter
                    ? 'Nenhum profissional encontrado para os filtros informados.'
                    : 'Nenhum profissional disponível para exibição.'}
                </div>
              ) : (
                <div className="relative overflow-x-auto rounded-md border">
                  {loadingFilter && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    </div>
                  )}
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Profissional</TableHead>
                        <TableHead className="whitespace-nowrap">Cumprido</TableHead>
                        <TableHead className="whitespace-nowrap">Lançados</TableHead>
                        <TableHead className="min-w-[150px] whitespace-nowrap">
                          Frequência
                        </TableHead>
                        <TableHead className="whitespace-nowrap text-center">
                          Pendências
                        </TableHead>
                        <TableHead className="whitespace-nowrap">Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItems.map((item) => {
                        const refText = formatReferenciaProfissional(
                          item.roleLabel,
                          item.schoolNames,
                          item.email,
                        );
                        const lancadosPct = calcularPercentualLancados(
                          item.completedMinutes,
                          item.launchedMinutes,
                        );
                        const progressWidth =
                          item.attendancePercent !== null &&
                          item.attendancePercent !== undefined &&
                          Number.isFinite(item.attendancePercent)
                            ? Math.max(0, Math.min(100, item.attendancePercent))
                            : 0;

                        return (
                          <TableRow key={item.userId}>
                            <TableCell>
                              <div className="font-medium">{item.name}</div>
                              {refText && (
                                <div className="text-xs text-muted-foreground">
                                  {refText}
                                </div>
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {item.completedWorkloadFormatted ||
                                formatDuracao(item.completedMinutes)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {formatPercentPtBr(lancadosPct)}
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div className="font-semibold">
                                  {formatPercentPtBr(item.attendancePercent)}
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full bg-primary transition-all"
                                    style={{ width: `${progressWidth}%` }}
                                  />
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="text-center">
                              {item.pendingCount}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              <Badge
                                variant="outline"
                                className={situationBadgeClass(item.situation)}
                              >
                                {item.situationLabel || item.situation}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card: Por encontro */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Por encontro</CardTitle>
              <CardDescription>
                Participação é a proporção de inscritos com presença integral ou parcial.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingBase ? (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : meetings.length === 0 ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  Nenhum encontro cadastrado para esta formação.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Encontro</TableHead>
                        <TableHead className="whitespace-nowrap">Data</TableHead>
                        <TableHead className="whitespace-nowrap text-center">
                          Com presença
                        </TableHead>
                        <TableHead className="whitespace-nowrap text-center">
                          Pendências
                        </TableHead>
                        <TableHead className="whitespace-nowrap text-right">
                          Participação
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {meetings.map((m) => (
                        <TableRow key={m.meetingId}>
                          <TableCell className="font-medium">{m.topic}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {m.meetingDateFormatted || formatDataBr(m.meetingDate)}
                          </TableCell>
                          <TableCell className="text-center">
                            {m.participatedCount}
                          </TableCell>
                          <TableCell className="text-center">
                            {m.pendingCount}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right font-medium">
                            {formatPercentPtBr(m.participationRatePercent)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
