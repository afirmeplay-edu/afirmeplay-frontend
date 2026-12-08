import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import type { Formacao, FormacaoFormValues } from '@/types/formacao-continuada';
import { DEFAULT_SECRETARIO_CARGO } from '@/types/formacao-continuada';

const formSchema = z
  .object({
    titulo: z.string().trim().min(1, 'Informe o tema ou título').max(180),
    instituicao: z.string().trim().min(1, 'Informe a instituição responsável').max(160),
    frequenciaMinima: z.coerce.number().min(0).max(100),
    secretarioNome: z.string().max(100).optional(),
    secretarioCargo: z.string().max(100).optional(),
    formador: z.string().max(255).optional(),
    publicoAlvo: z.string().max(255).optional(),
    primeiroEncontroData: z.string().optional(),
    primeiroEncontroHoras: z.coerce.number().min(0).max(24).optional(),
    primeiroEncontroMinutos: z.coerce.number().min(0).max(59).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.primeiroEncontroData) {
      if (data.primeiroEncontroHoras == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Informe as horas do encontro',
          path: ['primeiroEncontroHoras'],
        });
      }
      if (data.primeiroEncontroMinutos == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Informe os minutos do encontro',
          path: ['primeiroEncontroMinutos'],
        });
      }
    }
  });

type FormSchema = z.infer<typeof formSchema>;

interface FormacaoFormProps {
  mode: 'create' | 'edit';
  initial?: Formacao | null;
  municipioLabel: string;
  municipioLoading?: boolean;
  submitting?: boolean;
  onSubmit: (values: FormacaoFormValues) => void | Promise<void>;
  onCancel?: () => void;
}

export function FormacaoForm({
  mode,
  initial,
  municipioLabel,
  municipioLoading,
  submitting,
  onSubmit,
  onCancel,
}: FormacaoFormProps) {
  const form = useForm<FormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      titulo: initial?.titulo ?? '',
      instituicao: initial?.instituicao ?? '',
      frequenciaMinima: initial?.frequenciaMinima ?? 75,
      secretarioNome: initial?.secretarioNome ?? '',
      secretarioCargo: initial?.secretarioCargo || DEFAULT_SECRETARIO_CARGO,
      formador: initial?.formador ?? '',
      publicoAlvo: initial?.publicoAlvo ?? '',
      primeiroEncontroData: '',
      primeiroEncontroHoras: 4,
      primeiroEncontroMinutos: 0,
    },
  });

  useEffect(() => {
    if (!initial) return;
    form.reset({
      titulo: initial.titulo,
      instituicao: initial.instituicao,
      frequenciaMinima: initial.frequenciaMinima,
      secretarioNome: initial.secretarioNome,
      secretarioCargo: initial.secretarioCargo || DEFAULT_SECRETARIO_CARGO,
      formador: initial.formador,
      publicoAlvo: initial.publicoAlvo,
      primeiroEncontroData: '',
      primeiroEncontroHoras: 4,
      primeiroEncontroMinutos: 0,
    });
  }, [initial, form]);

  const handleSubmit = form.handleSubmit(async (values) => {
    await onSubmit({
      titulo: values.titulo,
      instituicao: values.instituicao,
      frequenciaMinima: values.frequenciaMinima,
      secretarioNome: values.secretarioNome,
      secretarioCargo: values.secretarioCargo,
      formador: values.formador,
      publicoAlvo: values.publicoAlvo,
      ...(mode === 'create'
        ? {
            primeiroEncontroData: values.primeiroEncontroData,
            primeiroEncontroHoras: values.primeiroEncontroHoras,
            primeiroEncontroMinutos: values.primeiroEncontroMinutos,
          }
        : {}),
    });
  });

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{mode === 'create' ? 'Nova formação' : 'Editar formação'}</CardTitle>
            <CardDescription>
              Defina o título, a instituição e o percentual mínimo para certificação.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField
              control={form.control}
              name="titulo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tema ou título da formação</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={180} placeholder="Ex.: Formação Continuada 2026" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="instituicao"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Instituição responsável</FormLabel>
                  <FormControl>
                    <Input {...field} maxLength={160} placeholder="Ex.: SEMED" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <FormLabel>Município / UF</FormLabel>
                <div className="flex h-10 items-center rounded-md border border-input bg-muted/40 px-3 text-sm text-muted-foreground">
                  {municipioLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Carregando...
                    </span>
                  ) : (
                    municipioLabel
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Definido automaticamente pelo município do usuário logado.
                </p>
              </div>

              <FormField
                control={form.control}
                name="frequenciaMinima"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Frequência mínima (%)</FormLabel>
                    <FormControl>
                      <Input {...field} type="number" min={0} max={100} step={0.01} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {mode === 'create' && (
              <div className="space-y-3 rounded-lg border border-border p-4">
                <div>
                  <p className="text-sm font-medium">Primeiro encontro (opcional)</p>
                  <p className="text-xs text-muted-foreground">
                    Informe a data para criar o encontro com o mesmo tema. Deixe em branco para
                    planejar depois.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="primeiroEncontroData"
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
                  <FormField
                    control={form.control}
                    name="primeiroEncontroHoras"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Horas</FormLabel>
                        <FormControl>
                          <Input {...field} type="number" min={0} max={24} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="primeiroEncontroMinutos"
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
              </div>
            )}

            <details className="rounded-lg border border-border p-4" open={mode === 'edit'}>
              <summary className="cursor-pointer text-sm font-medium">
                Secretário, formador e público (opcional)
              </summary>
              <div className="mt-4 space-y-4">
                <FormField
                  control={form.control}
                  name="secretarioNome"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome do secretário (opcional)</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={100} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="secretarioCargo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Cargo do secretário (opcional)</FormLabel>
                      <FormControl>
                        <Input {...field} maxLength={100} />
                      </FormControl>
                      <FormDescription>
                        Usado no certificado. Padrão: {DEFAULT_SECRETARIO_CARGO}.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="formador"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Formador(a) ou equipe</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Nome ou equipe responsável" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="publicoAlvo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Público-alvo</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Ex.: Professores e formadores" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </details>

            <p className="text-sm text-muted-foreground">
              O mínimo é definido pela instituição. A carga certificada corresponde ao tempo
              efetivamente cumprido.
            </p>
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
              Cancelar
            </Button>
          )}
          <Button type="submit" disabled={submitting || municipioLoading}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'create' ? 'Criar formação' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </Form>
  );
}
