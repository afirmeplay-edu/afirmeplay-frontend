import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { mensagemDeErro } from '@/services/aoVivoApi';

export function AvisoDeErro({ erro, titulo, tentar }: { erro: unknown; titulo: string; tentar: () => void }) {
  const [mensagem, setMensagem] = useState('');
  useEffect(() => {
    let vale = true;
    mensagemDeErro(erro, 'Tente novamente em alguns instantes.').then((m) => vale && setMensagem(m));
    return () => {
      vale = false;
    };
  }, [erro]);
  return (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>{titulo}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>{mensagem}</p>
        <Button size="sm" variant="outline" className="text-foreground" onClick={tentar}>
          Tentar novamente
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function Paginacao({ total, pagina, porPagina, mudar }: { total: number; pagina: number; porPagina: number; mudar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  return (
    <nav aria-label="Páginas" className="flex items-center justify-between gap-3">
      <Button variant="outline" size="sm" disabled={pagina <= 1} onClick={() => mudar(pagina - 1)}>
        Anterior
      </Button>
      <span className="text-sm text-muted-foreground">
        Página {pagina} de {paginas}
      </span>
      <Button variant="outline" size="sm" disabled={pagina >= paginas} onClick={() => mudar(pagina + 1)}>
        Próxima
      </Button>
    </nav>
  );
}
