import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Download, Loader2, Search } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { FormacaoSelector } from '@/components/formacao-continuada/FormacaoSelector';
import { PresencaParcialModal } from '@/components/formacao-continuada/PresencaParcialModal';
import { labelEncontro } from '@/components/formacao-continuada/formacaoContinuadaFormat';
import { formatDuracao } from '@/types/formacao-continuada';
import { useToast } from '@/hooks/use-toast';
import { downloadListaPresencaFormacaoPdf } from '@/services/reports/listaPresencaFormacaoPdf';
import {
  getErrorMessage,
  limparMarcacao,
  listarChamada,
  listarEncontros,
  marcar,
  marcarEmLote,
  obterListaPresenca,
  type AttendanceSummary,
  type FormacaoEncontro,
  type ItemChamada,
  type StatusChamada,
} from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import { cn } from '@/lib/utils';

type FiltroSituacao = 'all' | StatusChamada;

type LoteConfirm = {
  ids: string[];
  status: 'presente' | 'falta';
} | null;

type ParcialState = {
  item: ItemChamada;
} | null;

function badgeForStatus(status: StatusChamada) {
  switch (status) {
    case 'pendente':
      return (
        <Badge className="bg-amber-500 hover:bg-amber-500 text-white border-transparent">
          Pendente
        </Badge>
      );
    case 'presente':
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white border-transparent">
          Presente
        </Badge>
      );
    case 'parcial':
      return (
        <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white border-transparent">
          Parcial
        </Badge>
      );
    case 'falta':
      return (
        <Badge className="bg-red-600 hover:bg-red-600 text-white border-transparent">Falta</Badge>
      );
  }
}

export default function FrequenciaPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const encontroId = useFormacaoContinuadaSelection((s) => s.encontroId);
  const setEncontroId = useFormacaoContinuadaSelection((s) => s.setEncontroId);

  const [encontros, setEncontros] = useState<FormacaoEncontro[]>([]);
  const [chamada, setChamada] = useState<ItemChamada[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [loadingChamada, setLoadingChamada] = useState(false);
  const [busca, setBusca] = useState('');
  const [debouncedBusca, setDebouncedBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroSituacao>('all');
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [loteConfirm, setLoteConfirm] = useState<LoteConfirm>(null);
  const [loteBusy, setLoteBusy] = useState(false);
  const [parcial, setParcial] = useState<ParcialState>(null);
  const [parcialBusy, setParcialBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const encontroAtual = useMemo(
    () => encontros.find((e) => e.id === encontroId) ?? null,
    [encontros, encontroId],
  );

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedBusca(busca.trim()), 300);
    return () => clearTimeout(timer);
  }, [busca]);

  // Query ?encontroId= da navegação "Abrir chamada"
  useEffect(() => {
    const fromQuery = searchParams.get('encontroId');
    if (fromQuery && fromQuery !== encontroId) {
      setEncontroId(fromQuery);
    }
    if (fromQuery) {
      const next = new URLSearchParams(searchParams);
      next.delete('encontroId');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!formacaoId) {
        setEncontros([]);
        setEncontroId(null);
        return;
      }
      setLoadingMeta(true);
      try {
        const list = await listarEncontros(formacaoId);
        if (cancelled) return;
        setEncontros(list);
        if (!list.length) {
          setEncontroId(null);
        } else {
          const currentEncontroId = useFormacaoContinuadaSelection.getState().encontroId;
          const stillValid = currentEncontroId && list.some((e) => e.id === currentEncontroId);
          if (!stillValid) setEncontroId(list[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          toast({
            title: 'Não foi possível carregar os encontros',
            description: getErrorMessage(err),
            variant: 'destructive',
          });
        }
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage à formação
  }, [formacaoId]);

  const carregarChamada = useCallback(
    async (silent = false) => {
      if (!formacaoId || !encontroId) {
        setChamada([]);
        setSummary(null);
        return;
      }
      if (!silent) setLoadingChamada(true);
      try {
        const res = await listarChamada(formacaoId, encontroId, {
          status: filtro,
          search: debouncedBusca || undefined,
        });
        setChamada(res.items);
        setSummary(res.summary);
      } catch (err) {
        toast({
          title: 'Não foi possível carregar a chamada',
          description: getErrorMessage(err),
          variant: 'destructive',
        });
      } finally {
        if (!silent) setLoadingChamada(false);
      }
    },
    [formacaoId, encontroId, filtro, debouncedBusca, toast],
  );

  useEffect(() => {
    void carregarChamada();
  }, [carregarChamada]);

  const indicadores = useMemo(() => {
    if (summary) {
      return {
        comPresenca: summary.presentCount + summary.partialCount,
        pendentes: summary.pendingCount,
        pct: Math.round(summary.participationRatePercent),
        total: summary.linkedCount,
      };
    }
    const comPresenca = chamada.filter(
      (i) => i.status === 'presente' || i.status === 'parcial',
    ).length;
    const pendentes = chamada.filter((i) => i.status === 'pendente').length;
    const total = chamada.length;
    const pct = total ? Math.round((100 * comPresenca) / total) : 0;
    return { comPresenca, pendentes, pct, total };
  }, [summary, chamada]);

  const setBusy = (id: string, on: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const aplicarMarcacao = async (
    item: ItemChamada,
    nextStatus: Exclude<StatusChamada, 'pendente'> | 'limpar',
    minutos?: number,
  ) => {
    if (!formacaoId || !encontroId) return;
    const snapshot = { ...item };
    setBusy(item.profissionalId, true);

    // atualização otimista
    setChamada((prev) =>
      prev.map((row) => {
        if (row.profissionalId !== item.profissionalId) return row;
        if (nextStatus === 'limpar') {
          return { ...row, status: 'pendente', minutos: null };
        }
        if (nextStatus === 'presente') {
          return {
            ...row,
            status: 'presente',
            minutos: encontroAtual?.duracaoMinutos ?? row.expectedMinutes,
          };
        }
        if (nextStatus === 'falta') {
          return { ...row, status: 'falta', minutos: 0 };
        }
        return { ...row, status: 'parcial', minutos: minutos ?? row.minutos };
      }),
    );

    try {
      if (nextStatus === 'limpar') {
        await limparMarcacao(formacaoId, encontroId, item.profissionalId);
      } else {
        await marcar(formacaoId, encontroId, item.profissionalId, nextStatus, minutos);
      }
      await carregarChamada(true);
    } catch (err) {
      setChamada((prev) =>
        prev.map((row) => (row.profissionalId === item.profissionalId ? snapshot : row)),
      );
      toast({
        title: 'Não foi possível salvar a marcação',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setBusy(item.profissionalId, false);
    }
  };

  const pedirLote = (status: 'presente' | 'falta') => {
    const ids = chamada.filter((i) => i.status === 'pendente').map((i) => i.profissionalId);
    if (!ids.length) {
      toast({ title: 'Nenhuma pendência visível.' });
      return;
    }
    setLoteConfirm({ ids, status });
  };

  const executarLote = async () => {
    if (!formacaoId || !encontroId || !loteConfirm) return;
    setLoteBusy(true);
    const { ids, status } = loteConfirm;
    const snapshots = chamada.filter((i) => ids.includes(i.profissionalId));

    setChamada((prev) =>
      prev.map((row) => {
        if (!ids.includes(row.profissionalId)) return row;
        if (status === 'presente') {
          return {
            ...row,
            status: 'presente',
            minutos: encontroAtual?.duracaoMinutos ?? row.expectedMinutes,
          };
        }
        return { ...row, status: 'falta', minutos: 0 };
      }),
    );

    try {
      await marcarEmLote(formacaoId, encontroId, {
        status,
        currentStatus: 'pendente',
        search: debouncedBusca || undefined,
        userIds: ids,
      });
      setLoteConfirm(null);
      await carregarChamada(true);
    } catch (err) {
      setChamada((prev) =>
        prev.map((row) => snapshots.find((s) => s.profissionalId === row.profissionalId) ?? row),
      );
      toast({
        title: 'Não foi possível marcar em lote',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setLoteBusy(false);
    }
  };

  const gerarPdf = async () => {
    if (!formacaoId || !encontroAtual) return;
    setPdfBusy(true);
    try {
      const sheet = await obterListaPresenca(formacaoId, encontroAtual.id);
      const filename = await downloadListaPresencaFormacaoPdf(sheet);
      toast({ title: 'Lista gerada', description: filename });
    } catch (err) {
      toast({
        title: 'Não foi possível gerar a lista',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const semEncontro = !loadingMeta && !!formacaoId && encontros.length === 0;
  const semVinculados =
    !loadingChamada &&
    !!encontroAtual &&
    !loadingMeta &&
    (summary ? summary.linkedCount === 0 : chamada.length === 0 && filtro === 'all' && !debouncedBusca) &&
    encontros.length > 0;

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6" />
            Frequência por encontro
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Cada marcação é salva automaticamente. Use Parcial para informar os minutos cumpridos.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={!encontroAtual || indicadores.total === 0 || pdfBusy}
          onClick={() => void gerarPdf()}
        >
          {pdfBusy ? (
            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-1.5" />
          )}
          Lista para assinatura
        </Button>
      </div>

      <FormacaoSelector />

      {loadingMeta ? (
        <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando…
        </div>
      ) : semEncontro ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Cadastre ao menos um encontro
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <div className="space-y-2 max-w-xl">
                <Label>Encontro</Label>
                <Select
                  value={encontroId ?? undefined}
                  onValueChange={(v) => setEncontroId(v)}
                  disabled={!encontros.length}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o encontro" />
                  </SelectTrigger>
                  <SelectContent>
                    {encontros.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {labelEncontro(e.data, e.tematica, e.duracaoMinutos)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {encontroAtual && indicadores.total > 0 ? (
                <div className="flex flex-wrap gap-2 pt-3">
                  <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white border-transparent">
                    {indicadores.comPresenca} com presença
                  </Badge>
                  <Badge className="bg-amber-500 hover:bg-amber-500 text-white border-transparent">
                    {indicadores.pendentes} pendentes
                  </Badge>
                  <Badge variant="secondary">{indicadores.pct}% de participação</Badge>
                </div>
              ) : null}
            </CardHeader>
          </Card>

          {semVinculados ? (
            <Card>
              <CardContent className="py-10 text-center space-y-3">
                <p className="text-muted-foreground">Vincule os profissionais desta formação</p>
                <Button asChild variant="outline">
                  <Link to="/app/formacao-continuada/profissionais">Abrir Profissionais</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Chamada</CardTitle>
                <CardDescription>
                  A marcação em lote inclui somente as pendências visíveis. Uma falta vale zero
                  minuto.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      className="pl-9"
                      placeholder="Buscar profissional"
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                    />
                  </div>
                  <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroSituacao)}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todas as situações</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="presente">Presente</SelectItem>
                      <SelectItem value="parcial">Parcial</SelectItem>
                      <SelectItem value="falta">Falta</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loteBusy || loadingChamada}
                    onClick={() => pedirLote('presente')}
                  >
                    Pendentes visíveis como Presente
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={loteBusy || loadingChamada}
                    onClick={() => pedirLote('falta')}
                  >
                    Pendentes visíveis como Falta
                  </Button>
                </div>

                {loadingChamada ? (
                  <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Carregando…
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Profissional</TableHead>
                        <TableHead>Registro</TableHead>
                        <TableHead>Marcar</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {chamada.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={3}
                            className="text-muted-foreground text-center py-8"
                          >
                            Nenhum profissional encontrado com estes filtros.
                          </TableCell>
                        </TableRow>
                      ) : (
                        chamada.map((item) => {
                          const busy = busyIds.has(item.profissionalId);
                          return (
                            <TableRow
                              key={item.profissionalId}
                              className={cn(busy && 'opacity-70')}
                            >
                              <TableCell>
                                <div className="font-medium">{item.nome}</div>
                                <div className="text-sm text-muted-foreground">
                                  {item.referencia}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col gap-1 items-start">
                                  {badgeForStatus(item.status)}
                                  {item.minutos !== null ? (
                                    <span className="text-xs text-muted-foreground">
                                      {formatDuracao(item.minutos)}
                                    </span>
                                  ) : null}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-wrap gap-1.5">
                                  {(
                                    [
                                      ['presente', 'Presente'],
                                      ['falta', 'Falta'],
                                      ['parcial', 'Parcial'],
                                      ['limpar', 'Limpar'],
                                    ] as const
                                  ).map(([key, label]) => {
                                    const active = key !== 'limpar' && item.status === key;
                                    return (
                                      <Button
                                        key={key}
                                        type="button"
                                        size="sm"
                                        variant={active ? 'default' : 'outline'}
                                        disabled={busy}
                                        onClick={() => {
                                          if (key === 'parcial') {
                                            setParcial({ item });
                                            return;
                                          }
                                          void aplicarMarcacao(item, key);
                                        }}
                                      >
                                        {label}
                                      </Button>
                                    );
                                  })}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}

      <PresencaParcialModal
        open={!!parcial}
        onOpenChange={(open) => !open && setParcial(null)}
        nome={parcial?.item.nome ?? ''}
        duracaoMinutos={encontroAtual?.duracaoMinutos ?? 1}
        minutosIniciais={parcial?.item.minutos}
        saving={parcialBusy}
        onConfirm={(minutos) => {
          if (!parcial) return;
          setParcialBusy(true);
          void aplicarMarcacao(parcial.item, 'parcial', minutos).finally(() => {
            setParcialBusy(false);
            setParcial(null);
          });
        }}
      />

      <AlertDialog open={!!loteConfirm} onOpenChange={(open) => !open && setLoteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marcação em lote</AlertDialogTitle>
            <AlertDialogDescription>
              {loteConfirm
                ? `Marcar ${loteConfirm.ids.length} ${
                    loteConfirm.ids.length === 1 ? 'pendência' : 'pendências'
                  } como ${
                    loteConfirm.status === 'presente' ? 'presença integral' : 'falta'
                  }?`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loteBusy}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={loteBusy}
              onClick={(e) => {
                e.preventDefault();
                void executarLote();
              }}
            >
              {loteBusy ? 'Aguarde…' : 'Continuar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
