import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AvisoDeErro } from '@/components/games/ao-vivo/Aviso';
import { dataDaPartida, nomeDaSituacao } from '@/components/games/ao-vivo/formatos';
import { cn } from '@/lib/utils';
import { verPartida } from '@/services/aoVivoApi';

export default function AoVivoPartida() {
  const { id = '' } = useParams();
  const consulta = useQuery({ queryKey: ['ao-vivo', 'partida', id], queryFn: () => verPartida(id), retry: 1 });
  const p = consulta.data;

  return (
    <div className="container mx-auto space-y-6 py-6">
      <Button asChild variant="ghost" size="sm" className="-ml-3">
        <Link to="/app/jogos/ao-vivo?aba=resultados">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Resultados
        </Link>
      </Button>
      {consulta.isError ? (
        <AvisoDeErro erro={consulta.error} titulo="Não foi possível abrir a partida" tentar={() => consulta.refetch()} />
      ) : !p ? (
        <div className="space-y-4" aria-label="Carregando partida">
          <Skeleton className="h-16 w-full max-w-lg" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">{p.titulo || 'Desafio ao Vivo'}</h1>
              {p.situacao !== 'finalizada' && <Badge variant="outline">{nomeDaSituacao[p.situacao]}</Badge>}
            </div>
            <p className="text-muted-foreground">
              {[p.turma.nome, p.escola.nome, p.jogo, dataDaPartida(p.criada_em)].filter(Boolean).join(' · ')}
            </p>
            <p className="font-medium">
              A turma acertou {p.aproveitamento}% de {p.questoes_corrigidas === 1 ? '1 questão' : `${p.questoes_corrigidas} questões`}
              {p.questoes_corrigidas < p.questoes_previstas && ` (estavam previstas ${p.questoes_previstas})`}, com{' '}
              {p.participantes.length === 1 ? '1 aluno' : `${p.participantes.length} alunos`}.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">O que revisar</CardTitle>
              <CardDescription>As questões com menos acertos aparecem primeiro.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {[...p.questoes].sort((a, b) => a.aproveitamento - b.aproveitamento || a.ordem - b.ordem).map((q) => (
                  <li key={q.ordem} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_200px] sm:gap-6">
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 break-words">
                        <span className="font-semibold">Questão {q.ordem}.</span> {q.resumo}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {[q.disciplina, q.habilidade, q.gabarito && `Resposta correta: ${q.gabarito}`].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium tabular-nums">{q.aproveitamento}% de acertos</p>
                      <Progress value={q.aproveitamento} className="h-2" aria-label={`Acertos da questão ${q.ordem}`} />
                      <p className="text-xs text-muted-foreground">
                        {q.acertos} {q.acertos === 1 ? 'acerto' : 'acertos'}, {q.erros} {q.erros === 1 ? 'erro' : 'erros'}, {q.brancos} em branco
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Alunos</CardTitle>
              <CardDescription>Os pontos incluem a rapidez e o bônus do jogo. Para a aprendizagem, olhe os acertos.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 px-2 sm:px-4">Lugar</TableHead>
                    <TableHead className="px-2 sm:px-4">Aluno</TableHead>
                    <TableHead className="px-2 text-right sm:px-4">Acertos</TableHead>
                    <TableHead className="text-right">Pontos</TableHead>
                    <TableHead>Respostas</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {p.participantes.map((a) => (
                    <TableRow key={a.student_id}>
                      <TableCell className="px-2 tabular-nums sm:px-4">{a.posicao}º</TableCell>
                      <TableCell className="min-w-28 px-2 font-medium sm:min-w-40 sm:px-4">{a.nome}</TableCell>
                      <TableCell className="whitespace-nowrap px-2 text-right tabular-nums sm:px-4">
                        {a.acertos} de {p.questoes_corrigidas}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{a.pontos.toLocaleString('pt-BR')}</TableCell>
                      <TableCell>
                        <ul className="flex min-w-max gap-1">
                          {a.respostas.map((r) => {
                            const situacao = r.resposta === null ? 'em branco' : r.correta ? `${r.resposta}, acertou` : `${r.resposta}, errou`;
                            return (
                              <li
                                key={r.ordem}
                                title={`Questão ${r.ordem}: ${situacao}`}
                                aria-label={`Questão ${r.ordem}: ${situacao}`}
                                className={cn(
                                  'flex h-7 w-7 items-center justify-center rounded text-xs font-semibold',
                                  r.resposta === null
                                    ? 'border border-dashed text-muted-foreground'
                                    : r.correta
                                      ? 'bg-green-100 text-green-900 dark:bg-green-900 dark:text-green-100'
                                      : 'bg-red-100 text-red-900 line-through dark:bg-red-900 dark:text-red-100'
                                )}
                              >
                                {r.resposta ?? '–'}
                              </li>
                            );
                          })}
                        </ul>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-xs text-muted-foreground">Letra riscada é erro. Traço é resposta em branco.</p>
              {p.ausentes.length > 0 && (
                <p className="border-t pt-4 text-sm">
                  <span className="font-medium">Não participaram ({p.ausentes.length}):</span> <span className="text-muted-foreground">{p.ausentes.join(', ')}</span>
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
