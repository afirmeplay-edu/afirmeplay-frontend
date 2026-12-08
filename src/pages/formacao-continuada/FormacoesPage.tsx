import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ClipboardCheck,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import {
  formatDataBr,
  formatDuracao,
  formatPercentualBr,
  formatPeriodoEncontros,
} from '@/components/formacao-continuada/formacaoContinuadaFormat';
import { useToast } from '@/hooks/use-toast';
import {
  criarEncontro,
  criarFormacao,
  editarEncontro,
  editarFormacao,
  excluirEncontro,
  getErrorMessage,
  listarChamada,
  listarEncontros,
  listarFormacoes,
  listarProfissionais,
  type EncontroFormacao,
  type FormacaoContinuada,
} from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';

const DEFAULT_INSTITUICAO = 'Secretaria Municipal de Educação';
const DEFAULT_PUBLICO = 'Profissionais da educação';

type FormacaoFormState = {
  titulo: string;
  instituicao: string;
  municipio: string;
  frequenciaMinima: string;
  formador: string;
  publico: string;
};

type EncontroFormState = {
  data: string;
  tematica: string;
  horas: string;
  minutos: string;
};

const emptyFormacaoForm = (): FormacaoFormState => ({
  titulo: '',
  instituicao: DEFAULT_INSTITUICAO,
  municipio: '',
  frequenciaMinima: '75',
  formador: '',
  publico: DEFAULT_PUBLICO,
});

const emptyEncontroForm = (): EncontroFormState => ({
  data: '',
  tematica: '',
  horas: '4',
  minutos: '0',
});

function minutosFromHorasMinutos(horas: string, minutos: string): number {
  const h = Number(horas);
  const m = Number(minutos);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return Math.round(h) * 60 + Math.round(m);
}

export default function FormacoesPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const setFormacaoId = useFormacaoContinuadaSelection((s) => s.setFormacaoId);
  const setEncontroId = useFormacaoContinuadaSelection((s) => s.setEncontroId);

  const [selectorReloadKey, setSelectorReloadKey] = useState(0);
  const [formacoesCount, setFormacoesCount] = useState(0);
  const [formacao, setFormacao] = useState<FormacaoContinuada | null>(null);
  const [encontros, setEncontros] = useState<EncontroFormacao[]>([]);
  const [inscritos, setInscritos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [formacaoDialogOpen, setFormacaoDialogOpen] = useState(false);
  const [editingFormacao, setEditingFormacao] = useState(false);
  const [formacaoForm, setFormacaoForm] = useState<FormacaoFormState>(emptyFormacaoForm);
  const [formacaoFormError, setFormacaoFormError] = useState('');

  const [encontroDialogOpen, setEncontroDialogOpen] = useState(false);
  const [editingEncontro, setEditingEncontro] = useState<EncontroFormacao | null>(null);
  const [encontroForm, setEncontroForm] = useState<EncontroFormState>(emptyEncontroForm);
  const [encontroFormError, setEncontroFormError] = useState('');

  const [encontroToDelete, setEncontroToDelete] = useState<EncontroFormacao | null>(null);

  const carregar = useCallback(async () => {
    setLoading(true);
    try {
      const todas = await listarFormacoes();
      setFormacoesCount(todas.length);

      if (!todas.length) {
        setFormacao(null);
        setEncontros([]);
        setInscritos(0);
        setFormacaoId(null);
        return;
      }

      let selectedId = formacaoId;
      if (!selectedId || !todas.some((f) => f.id === selectedId)) {
        selectedId = todas[0].id;
        setFormacaoId(selectedId);
      }

      const atual = todas.find((f) => f.id === selectedId) ?? null;
      setFormacao(atual);

      if (!atual) {
        setEncontros([]);
        setInscritos(0);
        return;
      }

      const [listaEncontros, profissionais] = await Promise.all([
        listarEncontros(atual.id),
        listarProfissionais(atual.id),
      ]);
      setEncontros(listaEncontros);
      setInscritos(profissionais.filter((p) => p.vinculado).length);
    } catch (err) {
      toast({
        title: 'Não foi possível carregar as formações',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [formacaoId, setFormacaoId, toast]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const minutosPrevistos = useMemo(
    () => encontros.reduce((acc, e) => acc + e.duracaoMinutos, 0),
    [encontros],
  );

  const periodo = useMemo(
    () => formatPeriodoEncontros(encontros.map((e) => e.data)),
    [encontros],
  );

  const abrirNovaFormacao = () => {
    setEditingFormacao(false);
    setFormacaoForm(emptyFormacaoForm());
    setFormacaoFormError('');
    setFormacaoDialogOpen(true);
  };

  const abrirEditarFormacao = () => {
    if (!formacao) return;
    setEditingFormacao(true);
    setFormacaoForm({
      titulo: formacao.titulo,
      instituicao: formacao.instituicao || DEFAULT_INSTITUICAO,
      municipio: formacao.municipio,
      frequenciaMinima: String(formacao.frequenciaMinima),
      formador: formacao.formador,
      publico: formacao.publico || DEFAULT_PUBLICO,
    });
    setFormacaoFormError('');
    setFormacaoDialogOpen(true);
  };

  const salvarFormacao = async () => {
    const titulo = formacaoForm.titulo.trim();
    const instituicao = formacaoForm.instituicao.trim();
    const frequenciaMinima = Number(formacaoForm.frequenciaMinima.replace(',', '.'));

    if (!titulo) {
      setFormacaoFormError('Informe o título da formação.');
      return;
    }
    if (titulo.length > 180) {
      setFormacaoFormError('O título pode ter no máximo 180 caracteres.');
      return;
    }
    if (!instituicao) {
      setFormacaoFormError('Informe a instituição responsável.');
      return;
    }
    if (instituicao.length > 160) {
      setFormacaoFormError('A instituição pode ter no máximo 160 caracteres.');
      return;
    }
    if (!Number.isFinite(frequenciaMinima) || frequenciaMinima < 0 || frequenciaMinima > 100) {
      setFormacaoFormError('A frequência mínima deve estar entre 0 e 100.');
      return;
    }

    const input = {
      titulo,
      instituicao,
      municipio: formacaoForm.municipio.trim(),
      formador: formacaoForm.formador.trim(),
      publico: formacaoForm.publico.trim() || DEFAULT_PUBLICO,
      frequenciaMinima: Math.round(frequenciaMinima * 100) / 100,
    };

    setSaving(true);
    try {
      if (editingFormacao && formacao) {
        await editarFormacao(formacao.id, input);
        toast({ title: 'Formação atualizada' });
        setFormacaoDialogOpen(false);
        setSelectorReloadKey((k) => k + 1);
        await carregar();
      } else {
        const created = await criarFormacao(input);
        toast({ title: 'Formação criada' });
        setFormacaoDialogOpen(false);
        setSelectorReloadKey((k) => k + 1);
        // Atualiza a seleção; o useEffect de carregar recarrega com o novo id.
        setFormacaoId(created.id);
      }
    } catch (err) {
      toast({
        title: 'Não foi possível salvar a formação',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const abrirNovoEncontro = () => {
    if (!formacao) return;
    setEditingEncontro(null);
    setEncontroForm({
      ...emptyEncontroForm(),
      tematica: encontros.length === 0 ? formacao.titulo : '',
      data: new Date().toISOString().slice(0, 10),
    });
    setEncontroFormError('');
    setEncontroDialogOpen(true);
  };

  const abrirEditarEncontro = (encontro: EncontroFormacao) => {
    setEditingEncontro(encontro);
    setEncontroForm({
      data: encontro.data,
      tematica: encontro.tematica,
      horas: String(Math.floor(encontro.duracaoMinutos / 60)),
      minutos: String(encontro.duracaoMinutos % 60),
    });
    setEncontroFormError('');
    setEncontroDialogOpen(true);
  };

  const salvarEncontro = async () => {
    if (!formacao) return;
    const data = encontroForm.data.trim();
    const tematica = encontroForm.tematica.trim();
    const horasNum = Number(encontroForm.horas);
    const minutosNum = Number(encontroForm.minutos);
    const duracaoMinutos = minutosFromHorasMinutos(encontroForm.horas, encontroForm.minutos);

    if (!data) {
      setEncontroFormError('Informe a data.');
      return;
    }
    if (!tematica) {
      setEncontroFormError('Informe a temática.');
      return;
    }
    if (
      !Number.isInteger(horasNum) ||
      horasNum < 0 ||
      horasNum > 24 ||
      !Number.isInteger(minutosNum) ||
      minutosNum < 0 ||
      minutosNum > 59
    ) {
      setEncontroFormError('Informe horas (0 a 24) e minutos (0 a 59) válidos.');
      return;
    }
    if (!Number.isFinite(duracaoMinutos) || duracaoMinutos < 1 || duracaoMinutos > 24 * 60) {
      setEncontroFormError('A duração total deve ser entre 1 minuto e 24 horas.');
      return;
    }
    if (horasNum === 24 && minutosNum > 0) {
      setEncontroFormError('A duração máxima é 24 horas.');
      return;
    }

    setSaving(true);
    try {
      if (editingEncontro) {
        await editarEncontro(editingEncontro.id, { data, tematica, duracaoMinutos });
        toast({ title: 'Encontro atualizado' });
      } else {
        await criarEncontro(formacao.id, { data, tematica, duracaoMinutos });
        toast({ title: 'Encontro adicionado' });
      }
      setEncontroDialogOpen(false);
      await carregar();
    } catch (err) {
      toast({
        title: 'Não foi possível salvar o encontro',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const pedirExcluirEncontro = async (encontro: EncontroFormacao) => {
    try {
      const chamada = await listarChamada(encontro.id);
      const temMarcacao = chamada.some((item) => item.minutos !== null);
      if (temMarcacao) {
        toast({
          title: 'Não é possível excluir',
          description: 'Este encontro possui chamada. Limpe as marcações antes de excluir.',
          variant: 'destructive',
        });
        return;
      }
      setEncontroToDelete(encontro);
    } catch (err) {
      toast({
        title: 'Não foi possível verificar o encontro',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    }
  };

  const confirmarExcluirEncontro = async () => {
    if (!encontroToDelete) return;
    setSaving(true);
    try {
      await excluirEncontro(encontroToDelete.id);
      toast({ title: 'Encontro excluído' });
      setEncontroToDelete(null);
      await carregar();
    } catch (err) {
      toast({
        title: 'Não foi possível excluir',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
      setEncontroToDelete(null);
    } finally {
      setSaving(false);
    }
  };

  const abrirChamada = (encontroId: string) => {
    if (!formacao) return;
    setFormacaoId(formacao.id);
    setEncontroId(encontroId);
    navigate(`/app/formacao-continuada/frequencia?encontroId=${encodeURIComponent(encontroId)}`);
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Formações</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Alterne entre as formações no seletor superior. Cada uma tem sua lista e seus critérios.
          </p>
        </div>
        <Button
          type="button"
          className="bg-violet-600 hover:bg-violet-700 text-white shrink-0"
          onClick={abrirNovaFormacao}
        >
          <Plus className="h-4 w-4 mr-1.5" />
          Nova formação
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando…
        </div>
      ) : formacoesCount === 0 ? (
        <Card className="rounded-xl">
          <CardContent className="py-12 text-center space-y-4">
            <p className="text-lg font-medium">Cadastre uma formação</p>
            <Button
              type="button"
              className="bg-violet-600 hover:bg-violet-700 text-white"
              onClick={abrirNovaFormacao}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Nova formação
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <FormacaoSelector reloadKey={selectorReloadKey} />

          {formacao ? (
            <div className="space-y-4">
              <Card className="rounded-xl">
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5 min-w-0">
                      <CardTitle className="text-xl font-bold leading-snug">
                        {formacao.titulo}
                      </CardTitle>
                      <CardDescription>
                        {[formacao.instituicao, formacao.municipio].filter(Boolean).join(' · ')}
                      </CardDescription>
                      <p className="text-sm text-muted-foreground">
                        {[formacao.formador, formacao.publico].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={abrirEditarFormacao}>
                      <Pencil className="h-4 w-4 mr-1.5" />
                      Editar dados
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-3">
                    <Badge className="rounded-full border-transparent bg-violet-100 text-violet-800 hover:bg-violet-100">
                      Mínimo de {formatPercentualBr(formacao.frequenciaMinima)}
                    </Badge>
                    <Badge className="rounded-full border-transparent bg-violet-100 text-violet-800 hover:bg-violet-100">
                      {formatDuracao(minutosPrevistos)} previstas
                    </Badge>
                    <Badge className="rounded-full border-transparent bg-violet-100 text-violet-800 hover:bg-violet-100">
                      {inscritos} inscritos
                    </Badge>
                  </div>
                </CardHeader>
              </Card>

              <Card className="rounded-xl">
                <CardHeader className="pb-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle className="text-lg">Calendário de encontros</CardTitle>
                      <CardDescription className="mt-1">{periodo}</CardDescription>
                    </div>
                    <Button
                      type="button"
                      className="bg-violet-600 hover:bg-violet-700 text-white shrink-0"
                      onClick={abrirNovoEncontro}
                    >
                      <Plus className="h-4 w-4 mr-1.5" />
                      Adicionar encontro
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {encontros.length === 0 ? (
                    <div className="rounded-lg border border-dashed py-10 text-center space-y-1">
                      <p className="font-medium">Adicione o primeiro encontro</p>
                      <p className="text-sm text-muted-foreground">
                        Informe a data, a temática e a duração.
                      </p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Temática</TableHead>
                          <TableHead>Duração</TableHead>
                          <TableHead>Chamada</TableHead>
                          <TableHead className="w-[100px]" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {encontros.map((e) => (
                          <TableRow key={e.id}>
                            <TableCell>{formatDataBr(e.data)}</TableCell>
                            <TableCell>{e.tematica}</TableCell>
                            <TableCell>{formatDuracao(e.duracaoMinutos)}</TableCell>
                            <TableCell>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => abrirChamada(e.id)}
                              >
                                <ClipboardCheck className="h-4 w-4 mr-1.5" />
                                Abrir
                              </Button>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  title="Editar encontro"
                                  onClick={() => abrirEditarEncontro(e)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                  title="Excluir encontro"
                                  onClick={() => void pedirExcluirEncontro(e)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}

                  <Link
                    to="/app/formacao-continuada/profissionais"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900"
                  >
                    <ArrowRight className="h-4 w-4" />
                    Vincular profissionais
                  </Link>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </>
      )}

      <Dialog open={formacaoDialogOpen} onOpenChange={setFormacaoDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingFormacao ? 'Editar formação' : 'Nova formação'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="formacao-titulo">Título da formação *</Label>
              <Input
                id="formacao-titulo"
                maxLength={180}
                value={formacaoForm.titulo}
                onChange={(e) => setFormacaoForm((s) => ({ ...s, titulo: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="formacao-instituicao">Instituição responsável *</Label>
              <Input
                id="formacao-instituicao"
                maxLength={160}
                value={formacaoForm.instituicao}
                onChange={(e) => setFormacaoForm((s) => ({ ...s, instituicao: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="formacao-municipio">Município/UF</Label>
                <Input
                  id="formacao-municipio"
                  value={formacaoForm.municipio}
                  onChange={(e) => setFormacaoForm((s) => ({ ...s, municipio: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="formacao-minimo">Frequência mínima (%) *</Label>
                <Input
                  id="formacao-minimo"
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  value={formacaoForm.frequenciaMinima}
                  onChange={(e) =>
                    setFormacaoForm((s) => ({ ...s, frequenciaMinima: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="formacao-formador">Formador(a)</Label>
              <Input
                id="formacao-formador"
                value={formacaoForm.formador}
                onChange={(e) => setFormacaoForm((s) => ({ ...s, formador: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="formacao-publico">Público</Label>
              <Input
                id="formacao-publico"
                value={formacaoForm.publico}
                onChange={(e) => setFormacaoForm((s) => ({ ...s, publico: e.target.value }))}
              />
            </div>
            {formacaoFormError ? (
              <p className="text-sm text-destructive">{formacaoFormError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setFormacaoDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-violet-600 hover:bg-violet-700 text-white"
              disabled={saving}
              onClick={() => void salvarFormacao()}
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={encontroDialogOpen} onOpenChange={setEncontroDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingEncontro ? 'Editar encontro' : 'Adicionar encontro'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="encontro-data">Data *</Label>
              <Input
                id="encontro-data"
                type="date"
                value={encontroForm.data}
                onChange={(e) => setEncontroForm((s) => ({ ...s, data: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="encontro-tematica">Temática *</Label>
              <Input
                id="encontro-tematica"
                maxLength={220}
                value={encontroForm.tematica}
                onChange={(e) => setEncontroForm((s) => ({ ...s, tematica: e.target.value }))}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="encontro-horas">Duração em Horas *</Label>
                <Input
                  id="encontro-horas"
                  type="number"
                  min={0}
                  max={24}
                  step={1}
                  value={encontroForm.horas}
                  onChange={(e) => setEncontroForm((s) => ({ ...s, horas: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="encontro-minutos">Minutos</Label>
                <Input
                  id="encontro-minutos"
                  type="number"
                  min={0}
                  max={59}
                  step={1}
                  value={encontroForm.minutos}
                  onChange={(e) => setEncontroForm((s) => ({ ...s, minutos: e.target.value }))}
                />
              </div>
            </div>
            {encontroFormError ? (
              <p className="text-sm text-destructive">{encontroFormError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setEncontroDialogOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              className="bg-violet-600 hover:bg-violet-700 text-white"
              disabled={saving}
              onClick={() => void salvarEncontro()}
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!encontroToDelete}
        onOpenChange={(open) => !open && setEncontroToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir encontro</AlertDialogTitle>
            <AlertDialogDescription>Excluir este encontro?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={saving}
              className="bg-red-600 hover:bg-red-700"
              onClick={(e) => {
                e.preventDefault();
                void confirmarExcluirEncontro();
              }}
            >
              {saving ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
