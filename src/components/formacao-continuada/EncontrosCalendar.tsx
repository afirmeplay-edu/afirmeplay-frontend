import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ClipboardCheck, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import type { EncontroFormValues, Formacao, FormacaoEncontro } from '@/types/formacao-continuada';
import { formatDataBr, formatDuracao } from '@/types/formacao-continuada';

const encontroSchema = z
  .object({
    tematica: z.string().trim().min(1, 'Informe a temática').max(220),
    data: z.string().min(1, 'Informe a data'),
    horas: z.coerce.number().min(0).max(24),
    minutos: z.coerce.number().min(0).max(59),
  })
  .refine((d) => d.horas * 60 + d.minutos > 0, {
    message: 'A duração deve ser maior que zero',
    path: ['horas'],
  });

type EncontroSchema = z.infer<typeof encontroSchema>;

interface EncontrosCalendarProps {
  formacao: Formacao;
  encontros: FormacaoEncontro[];
  loading?: boolean;
  onAdd: (values: EncontroFormValues) => void | Promise<void>;
  onUpdate: (encontroId: string, values: EncontroFormValues) => void | Promise<void>;
  onRemove: (
    encontroId: string,
  ) => { ok: boolean; reason?: string } | Promise<{ ok: boolean; reason?: string }>;
  busy?: boolean;
}

export function EncontrosCalendar({
  formacao,
  encontros,
  loading,
  onAdd,
  onUpdate,
  onRemove,
  busy,
}: EncontrosCalendarProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const setFormacaoId = useFormacaoContinuadaSelection((s) => s.setFormacaoId);
  const setEncontroId = useFormacaoContinuadaSelection((s) => s.setEncontroId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<FormacaoEncontro | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FormacaoEncontro | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const sorted = useMemo(
    () => [...encontros].sort((a, b) => a.data.localeCompare(b.data)),
    [encontros],
  );

  const form = useForm<EncontroSchema>({
    resolver: zodResolver(encontroSchema),
    defaultValues: {
      tematica: '',
      data: '',
      horas: 4,
      minutos: 0,
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({
      tematica: encontros.length === 0 ? formacao.titulo : '',
      data: '',
      horas: 4,
      minutos: 0,
    });
    setDialogOpen(true);
  };

  const openEdit = (encontro: FormacaoEncontro) => {
    setEditing(encontro);
    form.reset({
      tematica: encontro.tematica,
      data: encontro.data,
      horas: encontro.horas ?? Math.floor(encontro.duracaoMinutos / 60),
      minutos: encontro.minutos ?? encontro.duracaoMinutos % 60,
    });
    setDialogOpen(true);
  };

  const abrirChamada = (encontro: FormacaoEncontro) => {
    setFormacaoId(formacao.id);
    setEncontroId(encontro.id);
    navigate(`/app/formacao-continuada/frequencia?encontroId=${encodeURIComponent(encontro.id)}`);
  };

  const handleSave = form.handleSubmit(async (values) => {
    setSaving(true);
    try {
      const payload: EncontroFormValues = {
        tematica: values.tematica,
        data: values.data,
        horas: values.horas,
        minutos: values.minutos,
      };
      if (editing) {
        await onUpdate(editing.id, payload);
        toast({ title: 'Encontro atualizado' });
      } else {
        await onAdd(payload);
        toast({ title: 'Encontro adicionado' });
      }
      setDialogOpen(false);
    } catch (err) {
      toast({
        title: 'Não foi possível salvar o encontro',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await onRemove(deleteTarget.id);
      if (!result.ok) {
        toast({
          title: 'Exclusão bloqueada',
          description:
            result.reason ||
            'Este encontro possui chamada. Limpe as marcações antes de excluir.',
          variant: 'destructive',
        });
        setDeleteTarget(null);
        return;
      }
      toast({ title: 'Encontro excluído' });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        title: 'Não foi possível excluir o encontro',
        description: getErrorMessage(err),
        variant: 'destructive',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Calendário de encontros · {formacao.titulo}</CardTitle>
            <CardDescription>
              Cadastre datas, temáticas e a carga horária de cada encontro.
            </CardDescription>
          </div>
          <Button type="button" size="sm" onClick={openCreate} disabled={busy || loading}>
            <Plus className="mr-2 h-4 w-4" />
            Adicionar encontro
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Carregando encontros…
            </div>
          ) : sorted.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <h3 className="text-base font-semibold">Adicione o primeiro encontro</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Informe a data, a temática e a duração.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Temática</TableHead>
                    <TableHead>Duração</TableHead>
                    <TableHead>Chamada</TableHead>
                    <TableHead className="w-[180px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sorted.map((encontro) => (
                    <TableRow key={encontro.id}>
                      <TableCell>{formatDataBr(encontro.data)}</TableCell>
                      <TableCell>{encontro.tematica || '—'}</TableCell>
                      <TableCell>
                        {encontro.cargaFormatada || formatDuracao(encontro.duracaoMinutos)}
                      </TableCell>
                      <TableCell>{encontro.temChamada ? 'Registrada' : '—'}</TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => abrirChamada(encontro)}
                          >
                            <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" />
                            Chamada
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => openEdit(encontro)}
                            aria-label="Editar encontro"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => setDeleteTarget(encontro)}
                            aria-label="Excluir encontro"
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
          <p className="mt-3 text-xs text-muted-foreground">
            Exclusão fica bloqueada quando houver chamada registrada no encontro.
          </p>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar encontro' : 'Novo encontro'}</DialogTitle>
            <DialogDescription>
              Informe a temática, a data e a duração do encontro.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={handleSave} className="space-y-4">
              <FormField
                control={form.control}
                name="tematica"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Temática</FormLabel>
                    <FormControl>
                      <Input {...field} maxLength={220} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="data"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data</FormLabel>
                    <FormControl>
                      <Input {...field} type="date" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="horas"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Horas inteiras</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min={0} max={24} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="minutos"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Minutos adicionais</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min={0} max={59} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este encontro?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.temChamada
                ? 'Este encontro possui chamada. Limpe as marcações antes de excluir.'
                : 'Excluir este encontro sem chamada?'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting || !!deleteTarget?.temChamada}
            >
              {deleting ? 'Excluindo…' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
