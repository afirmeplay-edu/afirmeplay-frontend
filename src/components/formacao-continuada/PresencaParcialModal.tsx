import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nome: string;
  duracaoMinutos: number;
  minutosIniciais?: number | null;
  onConfirm: (minutos: number) => void;
  saving?: boolean;
};

export function PresencaParcialModal({
  open,
  onOpenChange,
  nome,
  duracaoMinutos,
  minutosIniciais,
  onConfirm,
  saving,
}: Props) {
  const max = Math.max(1, duracaoMinutos - 1);
  const [minutos, setMinutos] = useState(
    String(minutosIniciais && minutosIniciais > 0 && minutosIniciais < duracaoMinutos
      ? minutosIniciais
      : ''),
  );
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (open) {
      setMinutos(
        String(
          minutosIniciais && minutosIniciais > 0 && minutosIniciais < duracaoMinutos
            ? minutosIniciais
            : '',
        ),
      );
      setErro('');
    }
  }, [open, minutosIniciais, duracaoMinutos]);

  const handleConfirm = () => {
    const n = Number(minutos);
    if (!Number.isInteger(n) || n < 1 || n > max) {
      setErro(`Informe um número inteiro de 1 a ${max}.`);
      return;
    }
    onConfirm(n);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Presença parcial</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{nome}</p>
              <p>
                Encontro de {duracaoMinutos} minutos. Informe o tempo efetivo. Para zero, marque
                Falta.
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="minutos-parciais">Minutos cumpridos</Label>
          <Input
            id="minutos-parciais"
            type="number"
            min={1}
            max={max}
            step={1}
            value={minutos}
            onChange={(e) => {
              setMinutos(e.target.value);
              setErro('');
            }}
          />
          {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={saving}>
            {saving ? 'Salvando…' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
