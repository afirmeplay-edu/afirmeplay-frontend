import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { EscolherQuestoes } from '@/components/games/ao-vivo/EscolherQuestoes';
import { QuadroJogo } from '@/components/games/QuadroJogo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { mensagemDeErro, type AoVivoQuestao } from '@/services/aoVivoApi';
import { questoesParaEquipes } from '@/services/jogosApi';

export default function JogosProfessor() {
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [escolhidas, setEscolhidas] = useState<Map<string, AoVivoQuestao>>(new Map());
  // A página do jogo fica esperando as questões enquanto a pessoa escolhe.
  const entregar = useRef<((questoes: unknown[] | null) => void) | null>(null);

  const encerrar = (questoes: unknown[] | null) => {
    entregar.current?.(questoes);
    entregar.current = null;
    setAberto(false);
  };

  const usar = async () => {
    setCarregando(true);
    try {
      const { questoes, recusadas } = await questoesParaEquipes([...escolhidas.keys()]);
      if (!questoes.length) {
        toast.error(recusadas[0]?.motivo ?? 'Nenhuma destas questões pode ser usada no jogo.');
        return;
      }
      if (recusadas.length) {
        toast.warn(`${recusadas.length === 1 ? '1 questão ficou' : `${recusadas.length} questões ficaram`} de fora: ${[...new Set(recusadas.map((r) => r.motivo))].join(' ')}`);
      }
      encerrar(questoes);
    } catch (erro) {
      toast.error(await mensagemDeErro(erro, 'Não foi possível carregar as questões. Tente de novo.'));
    } finally {
      setCarregando(false);
    }
  };

  return (
    <>
      <QuadroJogo
        pagina="catalogo"
        titulo="Jogos"
        dados={{ sistema: true, modo: 'professor', questoes: [], nome: 'AfirmePlay', key: 'sistema' }}
        aoDesistir={() => navigate('/app')}
        aoPedir={async (tipo) => {
          if (tipo === 'sala') navigate('/app/jogos/ao-vivo');
          else if (tipo === 'questoes') {
            setAberto(true);
            return new Promise((ok) => {
              entregar.current = ok;
            });
          } else throw new Error('Pedido desconhecido.');
        }}
      />
      <Dialog open={aberto} onOpenChange={(v) => !v && !carregando && encerrar(null)}>
        <DialogContent className="m-0 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl flex-col gap-0 rounded-lg p-0 sm:p-0">
          <DialogHeader className="border-b p-6 pb-4">
            <DialogTitle>Escolha as questões</DialogTitle>
            <DialogDescription>Marque até 100. Cada partida sorteia entre elas, sem repetir. O bingo usa nove questões com quatro alternativas.</DialogDescription>
          </DialogHeader>
          <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
            <EscolherQuestoes anoDaTurma={null} escolhidas={escolhidas} mudar={setEscolhidas} />
          </div>
          <DialogFooter className="gap-2 border-t p-4 sm:gap-0">
            <Button variant="outline" disabled={carregando} onClick={() => encerrar(null)}>
              Cancelar
            </Button>
            <Button disabled={!escolhidas.size || carregando} onClick={usar}>
              {carregando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {carregando ? 'Carregando…' : escolhidas.size === 1 ? 'Usar 1 questão' : `Usar ${escolhidas.size} questões`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
