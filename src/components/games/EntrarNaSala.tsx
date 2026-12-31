import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { Loader2, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { codigoDaSala } from '@/lib/linkDaSala';

function LeitorQr({ aoLer, aoFalhar }: { aoLer: (codigo: string) => void; aoFalhar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const acoes = useRef({ aoLer, aoFalhar });
  acoes.current = { aoLer, aoFalhar };

  useEffect(() => {
    let ativo = true;
    const leitor = new QrScanner(
      video.current!,
      ({ data }) => {
        const codigo = codigoDaSala(data);
        if (!codigo || !ativo) return;
        ativo = false;
        leitor.stop();
        acoes.current.aoLer(codigo);
      },
      { preferredCamera: 'environment', highlightScanRegion: true, returnDetailedScanResult: true }
    );
    leitor.start().catch(() => ativo && acoes.current.aoFalhar());
    return () => {
      ativo = false;
      leitor.destroy();
    };
  }, []);

  return <video ref={video} className="aspect-square w-full rounded-lg bg-black object-cover" aria-label="Câmera para ler o QR Code" playsInline muted />;
}

interface Props {
  aberto: boolean;
  codigoInicial: string;
  entrando: boolean;
  erro: string;
  entrar: (codigo: string) => void;
  fechar: () => void;
}

export function EntrarNaSala({ aberto, codigoInicial, entrando, erro, entrar, fechar }: Props) {
  const [codigo, setCodigo] = useState(codigoInicial);
  const [lendo, setLendo] = useState(false);
  const [semCamera, setSemCamera] = useState(false);
  // O navegador só libera a câmera em HTTPS ou em localhost.
  const temCamera = window.isSecureContext && !!navigator.mediaDevices;

  useEffect(() => {
    if (aberto) setCodigo(codigoInicial);
    else setLendo(false);
  }, [aberto, codigoInicial]);

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="m-0 max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-lg">
        <DialogHeader>
          <DialogTitle>Entrar na sala</DialogTitle>
          <DialogDescription>Use o código que o professor está mostrando.</DialogDescription>
        </DialogHeader>
        {lendo ? (
          <div className="space-y-3">
            <LeitorQr
              aoLer={(lido) => { setLendo(false); setCodigo(lido); entrar(lido); }}
              aoFalhar={() => { setLendo(false); setSemCamera(true); }}
            />
            <Button variant="outline" className="w-full" onClick={() => setLendo(false)}>
              Digitar o código
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (codigo.length === 6 && !entrando) entrar(codigo);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="codigo-sala">Código da sala</Label>
              <Input
                id="codigo-sala"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                placeholder="000000"
                className="h-14 text-center text-2xl font-bold tracking-[0.3em]"
                value={codigo}
                disabled={entrando}
                aria-invalid={!!erro}
                aria-describedby="codigo-sala-aviso"
                onChange={(ev) => setCodigo(ev.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <p id="codigo-sala-aviso" role="alert" className="text-sm text-destructive">
                {erro || (semCamera ? 'Não foi possível abrir a câmera. Digite o código.' : '')}
              </p>
            </div>
            <Button type="submit" className="h-11 w-full" disabled={codigo.length !== 6 || entrando}>
              {entrando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {entrando ? 'Entrando…' : 'Entrar'}
            </Button>
            {temCamera && !semCamera && (
              <Button type="button" variant="outline" className="h-11 w-full" disabled={entrando} onClick={() => setLendo(true)}>
                <QrCode className="mr-2 h-4 w-4" />
                Ler QR Code
              </Button>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
