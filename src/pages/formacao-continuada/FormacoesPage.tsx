import { useEffect, useState } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { useFormacaoMunicipio } from '@/hooks/useFormacaoMunicipio';
import { useFormacaoContinuadaStore } from '@/stores/formacaoContinuadaStore';
import { FormacaoForm } from '@/components/formacao-continuada/FormacaoForm';
import { EncontrosCalendar } from '@/components/formacao-continuada/EncontrosCalendar';
import type { Formacao, FormacaoFormValues } from '@/types/formacao-continuada';
import { cargaPrevistaMinutos, formatDuracao } from '@/types/formacao-continuada';

/**
 * Listagem + criação/edição de formações e calendário de encontros.
 * Persistência local por município até o backend definir o contrato.
 * Rotas em App.tsx ficam pendentes de definição oficial.
 */
export default function FormacoesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const municipio = useFormacaoMunicipio();
  const {
    formacoes,
    setCityContext,
    create,
    update,
    remove,
    addEncontro,
    updateEncontro,
    removeEncontro,
    clear,
  } = useFormacaoContinuadaStore();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Formacao | null>(null);
  const [detail, setDetail] = useState<Formacao | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCityContext(municipio.id);
  }, [municipio.id, setCityContext]);

  useEffect(() => {
    if (!user) clear();
  }, [user, clear]);

  useEffect(() => {
    if (!detail) return;
    const fresh = formacoes.find((f) => f.id === detail.id) || null;
    setDetail(fresh);
  }, [formacoes, detail?.id]);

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
        update(editing.id, values);
        toast({ title: 'Formação atualizada' });
      } else {
        const created = create(values, {
          id: municipio.id,
          label: municipio.label,
        });
        toast({ title: 'Formação criada' });
        setDetail(created);
      }
      setFormOpen(false);
      setEditing(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!deleteId) return;
    remove(deleteId);
    if (detail?.id === deleteId) setDetail(null);
    setDeleteId(null);
    toast({ title: 'Formação removida' });
  };

  const allowed = user?.role && ['admin', 'tecadm', 'diretor', 'coordenador', 'professor'].includes(user.role);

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
            Dados isolados por município no cliente até a API oficial.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {municipio.loading ? (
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
                    <TableRow key={formacao.id}>
                      <TableCell className="font-medium">{formacao.titulo}</TableCell>
                      <TableCell>{formacao.instituicao}</TableCell>
                      <TableCell>{formacao.municipioLabel}</TableCell>
                      <TableCell>{formatDuracao(cargaPrevistaMinutos(formacao))}</TableCell>
                      <TableCell>{formacao.frequenciaMinima}%</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="outline" onClick={() => setDetail(formacao)}>
                            Encontros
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
          onAdd={(values) => addEncontro(detail.id, values)}
          onUpdate={(encontroId, values) => updateEncontro(detail.id, encontroId, values)}
          onRemove={(encontroId) => removeEncontro(detail.id, encontroId)}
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
              Esta ação remove a formação e os encontros associados neste dispositivo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
