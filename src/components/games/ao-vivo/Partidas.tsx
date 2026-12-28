import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { listarPartidas, listarTurmas } from '@/services/aoVivoApi';
import { AvisoDeErro, Paginacao } from './Aviso';
import { dataDaPartida, nomeDaSituacao } from './formatos';

const TODAS = 'todas';

export function Partidas() {
  const [turma, setTurma] = useState('');
  const [pagina, setPagina] = useState(1);
  const turmas = useQuery({ queryKey: ['ao-vivo', 'turmas'], queryFn: listarTurmas, retry: 1 });
  const consulta = useQuery({
    queryKey: ['ao-vivo', 'partidas', turma, pagina],
    queryFn: () => listarPartidas(turma, pagina),
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const variasEscolas = new Set(turmas.data?.map((t) => t.escola.id)).size > 1;

  return (
    <div className="space-y-4">
      {!!turmas.data?.length && (
        <div className="max-w-sm space-y-2">
          <Label htmlFor="partidas-turma">Turma</Label>
          <Select value={turma || TODAS} onValueChange={(v) => { setTurma(v === TODAS ? '' : v); setPagina(1); }}>
            <SelectTrigger id="partidas-turma">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todas as turmas</SelectItem>
              {turmas.data.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {variasEscolas ? `${t.nome} · ${t.escola.nome}` : t.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {consulta.isError ? (
        <AvisoDeErro erro={consulta.error} titulo="Não foi possível carregar os resultados" tentar={() => consulta.refetch()} />
      ) : consulta.isPending ? (
        <div className="space-y-3" aria-label="Carregando resultados">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : !consulta.data.partidas.length ? (
        <Card>
          <CardContent className="space-y-2 py-12 text-center">
            <Trophy className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="text-lg font-medium">Nenhum resultado recebido</h3>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Os resultados chegam quando o programa é aberto com internet depois do jogo. Se você já jogou, abra o programa no mesmo computador e clique em Resultados.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="space-y-3">
          {consulta.data.partidas.map((p) => (
            <li key={p.id}>
              <Link
                to={`/app/jogos/ao-vivo/partidas/${p.id}`}
                className="flex items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="break-words font-medium">{p.titulo || 'Desafio ao Vivo'}</span>
                    {p.situacao !== 'finalizada' && <Badge variant="outline">{nomeDaSituacao[p.situacao]}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {[p.turma.nome, p.escola.nome, dataDaPartida(p.criada_em)].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {p.participantes === 1 ? '1 aluno' : `${p.participantes} alunos`} · {p.questoes_corrigidas === 1 ? '1 questão' : `${p.questoes_corrigidas} questões`}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xl font-semibold tabular-nums">{p.aproveitamento}%</p>
                  <p className="text-xs text-muted-foreground">de acertos</p>
                </div>
                <ChevronRight className="hidden h-5 w-5 shrink-0 text-muted-foreground sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {consulta.data && <Paginacao total={consulta.data.total} pagina={pagina} porPagina={consulta.data.por_pagina} mudar={setPagina} />}
    </div>
  );
}
