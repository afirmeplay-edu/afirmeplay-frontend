import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  getErrorMessage,
  listarFormacoes,
  type FormacaoContinuada,
} from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import { useToast } from '@/hooks/use-toast';

type Props = {
  className?: string;
  disabled?: boolean;
  /** Incrementar após criar/editar formação para recarregar as opções. */
  reloadKey?: number;
};

export function FormacaoSelector({ className, disabled, reloadKey = 0 }: Props) {
  const { toast } = useToast();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const setFormacaoId = useFormacaoContinuadaSelection((s) => s.setFormacaoId);
  const [formacoes, setFormacoes] = useState<FormacaoContinuada[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const list = await listarFormacoes();
        if (cancelled) return;
        setFormacoes(list);
        if (!list.length) {
          setFormacaoId(null);
          return;
        }
        const stillValid = formacaoId && list.some((f) => f.id === formacaoId);
        if (!stillValid) {
          setFormacaoId(list[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          toast({
            title: 'Não foi possível carregar as formações',
            description: getErrorMessage(err),
            variant: 'destructive',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- montagem + reloadKey; formacaoId lido do store no momento do reload
  }, [reloadKey]);

  return (
    <div className={className}>
      <Label htmlFor="formacao-continuada-select" className="mb-1.5 block text-sm">
        Formação
      </Label>
      <Select
        value={formacaoId ?? undefined}
        onValueChange={(v) => setFormacaoId(v)}
        disabled={disabled || loading || formacoes.length === 0}
      >
        <SelectTrigger id="formacao-continuada-select" className="w-full max-w-xl">
          <SelectValue placeholder={loading ? 'Carregando…' : 'Selecione uma formação'} />
        </SelectTrigger>
        <SelectContent>
          {formacoes.map((f) => (
            <SelectItem key={f.id} value={f.id}>
              {f.titulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
