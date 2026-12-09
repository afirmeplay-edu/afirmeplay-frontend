import { useCallback, useEffect, useState } from 'react';
import { Loader2, Search, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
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
import { useToast } from '@/hooks/use-toast';
import {
  desvincular,
  getErrorMessage,
  listarProfissionais,
  vincular,
  vincularEmLote,
  type FiltroVinculoApi,
  type Formacao,
  type ProfissionaisCounts,
  type ProfissionalFormacao,
} from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';

type ConfirmState =
  | { type: 'lote'; ids: string[]; titulo: string; totalVisiveis: number }
  | { type: 'desvincular'; profissional: ProfissionalFormacao; attendanceCount: number }
  | null;

const EMPTY_COUNTS: ProfissionaisCounts = { total: 0, linked: 0, unlinked: 0, filtered: 0 };

export default function ProfissionaisPage() {
  const { toast } = useToast();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const [formacoes, setFormacoes] = useState<Formacao[]>([]);
  const [profissionais, setProfissionais] = useState<ProfissionalFormacao[]>([]);
  const [counts, setCounts] = useState<ProfissionaisCounts>(EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [busca, setBusca] = useState('');
  const [debouncedBusca, setDebouncedBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroVinculoApi>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loteBusy, setLoteBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  const formacao = formacoes.find((f) => f.id === formacaoId) ?? null;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedBusca(busca.trim()), 300);
    return () => clearTimeout(timer);
  }, [busca]);

  const carregar = useCallback(async () => {
    if (!formacaoId) {
      setProfissionais([]);
      setCounts(EMPTY_COUNTS);
      return;
    }
    setLoading(true);
    try {
      const res = await listarProfissionais(formacaoId, {
        search: debouncedBusca || undefined,
        status: filtro,
      });
      setProfissionais(res.items);
      setCounts(res.counts);
    } catch (err) {
      toast({
        title: 'Não foi possível carregar os profissionais',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [formacaoId, debouncedBusca, filtro, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const semFormacao = !formacaoId;

  const handleVincular = async (p: ProfissionalFormacao) => {
    if (!formacaoId) return;
    setBusyId(p.id);
    try {
      await vincular(formacaoId, p.id);
      await carregar();
    } catch (err) {
      toast({
        title: 'Não foi possível vincular',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pedirDesvincular = (p: ProfissionalFormacao) => {
    if (p.hasAttendance || p.quantidadeMarcacoesFrequencia > 0) {
      setConfirm({
        type: 'desvincular',
        profissional: p,
        attendanceCount: p.quantidadeMarcacoesFrequencia,
      });
      return;
    }
    void executarDesvincular(p, false);
  };

  const executarDesvincular = async (p: ProfissionalFormacao, confirmed: boolean) => {
    if (!formacaoId) return;
    setBusyId(p.id);
    try {
      const res = await desvincular(formacaoId, p.id, confirmed);
      if (!res.ok) {
        setConfirm({
          type: 'desvincular',
          profissional: p,
          attendanceCount: res.attendanceCount,
        });
        return;
      }
      setConfirm(null);
      await carregar();
    } catch (err) {
      toast({
        title: 'Não foi possível desvincular',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pedirVincularVisiveis = () => {
    if (!formacaoId) return;
    const ids = profissionais.filter((p) => !p.vinculado).map((p) => p.id);
    if (!ids.length) {
      toast({ title: 'Os nomes visíveis já estão vinculados.' });
      return;
    }
    setConfirm({
      type: 'lote',
      ids,
      titulo: formacao?.titulo ?? 'esta formação',
      totalVisiveis: profissionais.length,
    });
  };

  const executarLote = async () => {
    if (!formacaoId || confirm?.type !== 'lote') return;
    setLoteBusy(true);
    try {
      const res = await vincularEmLote(formacaoId, {
        search: debouncedBusca || undefined,
        status: filtro,
      });
      setConfirm(null);
      toast({
        title: 'Profissionais vinculados',
        description: `${res.linked} profissional(is) vinculado(s).`,
      });
      await carregar();
    } catch (err) {
      toast({
        title: 'Não foi possível vincular em lote',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setLoteBusy(false);
    }
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Users className="h-6 w-6" />
          Profissionais
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Vincule ou desvincule profissionais à formação selecionada.
        </p>
      </div>

      <FormacaoSelector onLoaded={setFormacoes} />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Cadastro geral · {counts.total}
          </CardTitle>
          <CardDescription>
            {formacaoId
              ? `${counts.linked} vinculados a esta formação.`
              : 'Selecione uma formação para vincular as pessoas.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Buscar por nome ou referência"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            <Select value={filtro} onValueChange={(v) => setFiltro(v as FiltroVinculoApi)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="linked">Vinculados</SelectItem>
                <SelectItem value="unlinked">Sem vínculo</SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              onClick={pedirVincularVisiveis}
              disabled={semFormacao || loteBusy || loading}
            >
              Vincular todos os visíveis
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 text-muted-foreground py-8 justify-center">
              <Loader2 className="h-5 w-5 animate-spin" />
              Carregando…
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Profissional</TableHead>
                  <TableHead>Nesta formação</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profissionais.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground text-center py-8">
                      Nenhum profissional encontrado com estes filtros.
                    </TableCell>
                  </TableRow>
                ) : (
                  profissionais.map((p) => {
                    const busy = busyId === p.id;
                    return (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="font-medium">{p.nome}</div>
                          <div className="text-sm text-muted-foreground">{p.referencia}</div>
                        </TableCell>
                        <TableCell>
                          {p.vinculado ? (
                            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white border-transparent">
                              Vinculado
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {p.vinculado ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={semFormacao || busy}
                              onClick={() => pedirDesvincular(p)}
                            >
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Desvincular'}
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              disabled={semFormacao || busy}
                              onClick={() => void handleVincular(p)}
                            >
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Vincular'}
                            </Button>
                          )}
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

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.type === 'lote' ? 'Vincular profissionais' : 'Desvincular profissional'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.type === 'lote' ? (
                <>
                  Vincular {confirm.ids.length} profissional(is) a {confirm.titulo}?
                  <span className="block mt-2 text-xs">
                    Inclui todo o resultado do filtro atual ({confirm.totalVisiveis} nomes
                    visíveis).
                  </span>
                </>
              ) : confirm?.type === 'desvincular' ? (
                <>
                  {confirm.profissional.nome} tem {confirm.attendanceCount} marcação(ões) de
                  frequência nesta formação. Ao desvincular, ele sai da chamada e as marcações
                  serão removidas. Deseja continuar?
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={loteBusy || !!busyId}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={loteBusy || !!busyId}
              onClick={(e) => {
                e.preventDefault();
                if (confirm?.type === 'lote') void executarLote();
                if (confirm?.type === 'desvincular') {
                  void executarDesvincular(confirm.profissional, true);
                }
              }}
            >
              {loteBusy || busyId ? 'Aguarde…' : 'Continuar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
