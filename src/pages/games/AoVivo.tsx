import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NovoDesafio } from '@/components/games/ao-vivo/NovoDesafio';
import { Partidas } from '@/components/games/ao-vivo/Partidas';
import { SalaDoProfessor } from '@/components/games/ao-vivo/SalaDoProfessor';
import { salaAberta, type AcessoSala } from '@/services/jogosApi';

const CHAVE = ['ao-vivo', 'sala'];

export default function AoVivo() {
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba') === 'resultados' ? 'resultados' : 'novo';
  const cache = useQueryClient();
  const sala = useQuery({ queryKey: CHAVE, queryFn: salaAberta, retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const mudarSala = (nova: AcessoSala | null) => cache.setQueryData(CHAVE, nova);

  return (
    <>
      <div className="container mx-auto space-y-6 py-6" hidden={!!sala.data}>
        <div className="space-y-2">
          <Button asChild variant="ghost" size="sm" className="-ml-3">
            <Link to="/app/jogos">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Jogos
            </Link>
          </Button>
          <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight sm:text-3xl">
            <Radio className="h-7 w-7 shrink-0 text-primary sm:h-8 sm:w-8" />
            Desafio ao Vivo
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
            A turma responde pelo celular enquanto você projeta as perguntas e o placar.
          </p>
        </div>
        <Tabs value={aba} onValueChange={(v) => setParams(v === 'resultados' ? { aba: v } : {}, { replace: true })}>
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="novo">Novo desafio</TabsTrigger>
            <TabsTrigger value="resultados">Resultados</TabsTrigger>
          </TabsList>
          {/* A montagem continua na memória quando a pessoa só espia os resultados. */}
          <TabsContent value="novo" forceMount className="mt-6 data-[state=inactive]:hidden">
            <NovoDesafio
              online={sala.isPending ? 'verificando' : sala.isError ? 'indisponivel' : 'pronta'}
              verificar={() => sala.refetch()}
              aoCriar={mudarSala}
            />
          </TabsContent>
          <TabsContent value="resultados" className="mt-6 space-y-4">
            <p className="text-sm text-muted-foreground">
              Aqui ficam as partidas sem internet. A sala online não guarda histórico: baixe o relatório antes de fechá-la.
            </p>
            <Partidas />
          </TabsContent>
        </Tabs>
      </div>
      {sala.data && <SalaDoProfessor key={sala.data.codigo} sala={sala.data} aoSair={() => mudarSala(null)} />}
    </>
  );
}
