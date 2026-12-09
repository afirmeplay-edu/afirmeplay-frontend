import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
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
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/authContext';
import { usePlanContext } from '@/context/PlanContext';
import { useFormacaoMunicipio } from '@/hooks/useFormacaoMunicipio';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import {
  atualizarEncontro,
  atualizarFormacao,
  criarEncontro,
  criarFormacao,
  excluirEncontro,
  excluirFormacao,
  getErrorMessage,
  listarEncontros,
  listarFormacoes,
  type EncontroFormValues,
  type Formacao,
  type FormacaoEncontro,
  type FormacaoFormValues,
} from '@/services/formacaoContinuadaService';
import { FormacaoForm } from '@/components/formacao-continuada/FormacaoForm';
import { EncontrosCalendar } from '@/components/formacao-continuada/EncontrosCalendar';
import { cargaPrevistaMinutos, formatDuracao } from '@/types/formacao-continuada';

export default function FormacoesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const { referenceCityId } = usePlanContext();
  const municipio = useFormacaoMunicipio();
  const bumpFormationsVersion = useFormacaoContinuadaSelection((s) => s.bumpFormationsVersion);
  const selectedFormacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const setSelectedFormacaoId = useFormacaoContinuadaSelection((s) => s.setFormacaoId);

  const [formacoes, setFormacoes] = useState<Formacao[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Formacao | null>(null);
  const [detail, setDetail] = useState<Formacao | null>(null);
  const [encontros, setEncontros] = useState<FormacaoEncontro[]>([]);
  const [loadingEncontros, setLoadingEncontros] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const carregarFormacoes = useCallback(async () => {
    setLoadingList(true);
    try {
      const list = await listarFormacoes();
      setFormacoes(list);
      setDetail((prev) => (prev ? list.find((f) => f.id === prev.id) ?? null : null));
    } catch (err) {
      toast({
        title: 'Não foi possível carregar as formações',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setLoadingList(false);
    }
  }, [toast]);

  const carregarEncontros = useCallback(
    async (formacaoId: string) => {
      setLoadingEncontros(true);
      try {
        const list = await listarEncontros(formacaoId);
        setEncontros(list);
      } catch (err) {
        toast({
          title: 'Não foi possível carregar os encontros',
          description: getErrorMessage(err),
          variant: 'destructive',
        });
      } finally {
        setLoadingEncontros(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!user) return;
    void carregarFormacoes();
  }, [user, referenceCityId, carregarFormacoes]);

  useEffect(() => {
    if (!detail?.id) {
      setEncontros([]);
      return;
    }
    void carregarEncontros(detail.id);
  }, [detail?.id, carregarEncontros]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (formacao: Formacao) => {
    setEditing(formacao);
    setFormOpen(true);
  };

  const handleSubmit = async (values: FormacaoFormValues) => {
    setSubmitting(true);
    try {
      if (editing) {
        const updated = await atualizarFormacao(editing.id, values);
        toast({ title: 'Formação atualizada' });
        if (detail?.id === updated.id) setDetail(updated);
      } else {
        const created = await criarFormacao(values);
        toast({ title: 'Formação criada' });
        setDetail(created);
        setSelectedFormacaoId(created.id);
      }
      bumpFormationsVersion();
      await carregarFormacoes();
      setFormOpen(false);
      setEditing(null);
    } catch (err) {
      toast({
        title: editing ? 'Não foi possível atualizar a formação' : 'Não foi possível criar a formação',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const result = await excluirFormacao(deleteId);
      if (!result.ok) {
        toast({
          title: 'Exclusão bloqueada',
          description: result.reason,
          variant: 'destructive',
        });
        setDeleteId(null);
        return;
      }
      if (detail?.id === deleteId) {
        setDetail(null);
        setEncontros([]);
      }
      if (selectedFormacaoId === deleteId) {
        setSelectedFormacaoId(null);
      }
      setDeleteId(null);
      bumpFormationsVersion();
      toast({ title: 'Formação removida' });
      await carregarFormacoes();
    } catch (err) {
      toast({
        title: 'Não foi possível excluir a formação',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleAddEncontro = async (values: EncontroFormValues) => {
    if (!detail) return;
    await criarEncontro(detail.id, values);
    await Promise.all([carregarEncontros(detail.id), carregarFormacoes()]);
    bumpFormationsVersion();
  };

  const handleUpdateEncontro = async (encontroId: string, values: EncontroFormValues) => {
    if (!detail) return;
    await atualizarEncontro(detail.id, encontroId, values);
    await Promise.all([carregarEncontros(detail.id), carregarFormacoes()]);
    bumpFormationsVersion();
  };

  const handleRemoveEncontro = async (encontroId: string) => {
    if (!detail) return { ok: false, reason: 'Formação não selecionada.' };
    const result = await excluirEncontro(detail.id, encontroId);
    if (result.ok) {
      await Promise.all([carregarEncontros(detail.id), carregarFormacoes()]);
      bumpFormationsVersion();
    }
    return result;
  };

  const allowed =
    user?.role && ['admin', 'tecadm', 'diretor', 'coordenador', 'professor'].includes(user.role);

  if (!allowed) {
    return (
      <div className="container mx-auto max-w-5xl p-4 md:p-6">
        <Card>
          <CardHeader>
            <CardTitle>Sem permissão</CardTitle>
            <CardDescription>Seu perfil não acessa Formação Continuada.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
            <BookOpen className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
            Formações
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            Cadastre formações, encontros e prepare a certificação da rede.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nova formação
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Formações cadastradas</CardTitle>
          <CardDescription>
            Selecione uma formação para gerenciar os encontros e acompanhar a carga prevista.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingList ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : formacoes.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center">
              <h3 className="font-semibold">Cadastre uma formação</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Defina o título, os encontros e o percentual mínimo.
              </p>
              <Button className="mt-4" onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                Nova formação
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Título</TableHead>
                    <TableHead>Instituição</TableHead>
                    <TableHead>Município</TableHead>
                    <TableHead>Carga prevista</TableHead>
                    <TableHead>Mínimo</TableHead>
                    <TableHead className="w-[140px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {formacoes.map((formacao) => (
                    <TableRow
                      key={formacao.id}
                      className={detail?.id === formacao.id ? 'bg-muted/40' : undefined}
                    >
                      <TableCell className="font-medium">{formacao.titulo}</TableCell>
                      <TableCell>{formacao.instituicao}</TableCell>
                      <TableCell>{formacao.municipioLabel || '—'}</TableCell>
                      <TableCell>
                        {formacao.totalWorkloadFormatted ||
                          formatDuracao(cargaPrevistaMinutos(formacao))}
                      </TableCell>
                      <TableCell>{formacao.frequenciaMinima}%</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant={detail?.id === formacao.id ? 'default' : 'outline'}
                            onClick={() => setDetail(formacao)}
                          >
                            Encontros ({formacao.meetingsCount})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedFormacaoId(formacao.id);
                              navigate('/app/formacao-continuada/certificados');
                            }}
                          >
                            <Award className="mr-1.5 h-4 w-4" />
                            Certificado
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEdit(formacao)}
                            aria-label="Editar"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setDeleteId(formacao.id)}
                            aria-label="Excluir"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {detail && (
        <EncontrosCalendar
          formacao={detail}
          encontros={encontros}
          loading={loadingEncontros}
          onAdd={handleAddEncontro}
          onUpdate={handleUpdateEncontro}
          onRemove={handleRemoveEncontro}
        />
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar formação' : 'Nova formação'}</DialogTitle>
          </DialogHeader>
          <FormacaoForm
            mode={editing ? 'edit' : 'create'}
            initial={editing}
            municipioLabel={municipio.label}
            municipioLoading={municipio.loading}
            submitting={submitting}
            onSubmit={handleSubmit}
            onCancel={() => setFormOpen(false)}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir formação?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove a formação e os encontros sem chamada associados. Formações com
              chamada registrada não podem ser excluídas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
            >
              {deleting ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
