import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { listarQuestoes, type AoVivoQuestao } from '@/services/aoVivoApi';
import { AvisoDeErro, Paginacao } from './Aviso';

export const MAX_QUESTOES = 100;
const TODOS = 'todos';
const DIFICULDADES = ['Abaixo do Básico', 'Básico', 'Adequado', 'Avançado'];

function LinhaDeQuestao({ q, marcada, travada, marcar }: { q: AoVivoQuestao; marcada: boolean; travada: boolean; marcar: () => void }) {
  const campo = `questao-${q.id}`;
  const p = q.previa;
  return (
    <Collapsible asChild>
      <li className={cn('rounded-lg border p-3 sm:p-4', marcada && 'border-primary bg-primary/5')}>
        <div className="flex items-start gap-3">
          <Checkbox id={campo} className="mt-1" checked={marcada} disabled={!p || (travada && !marcada)} onCheckedChange={marcar} />
          <div className="min-w-0 flex-1 space-y-2">
            <Label htmlFor={campo} className={cn('block leading-relaxed font-normal', p ? 'cursor-pointer' : 'text-muted-foreground')}>
              <span className="line-clamp-3 whitespace-pre-line break-words">{q.resumo || 'Questão com imagem'}</span>
            </Label>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">{q.disciplina}</Badge>
              <span>{q.ano}º ano</span>
              {q.dificuldade && <span>{q.dificuldade}</span>}
              {q.habilidade && <span>{q.habilidade}</span>}
              {!!p?.imagens && <span>{p.imagens === 1 ? '1 imagem' : `${p.imagens} imagens`}</span>}
              {p && (
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="sm" className="group h-8 px-2">
                    Ver questão
                    <ChevronDown className="ml-1 h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
                  </Button>
                </CollapsibleTrigger>
              )}
            </div>
            {!p && <p className="text-sm text-muted-foreground">Não pode ser usada: {q.motivo}</p>}
            {p && (
              <CollapsibleContent className="space-y-3 border-t pt-3 text-sm">
                {p.texto && <p className="whitespace-pre-line break-words text-muted-foreground">{p.texto}</p>}
                <p className="whitespace-pre-line break-words font-medium">{p.enunciado}</p>
                <ul className="space-y-1">
                  {p.alternativas.map((a, i) => {
                    const letra = 'ABCDE'[i];
                    const certa = letra === p.gabarito;
                    return (
                      <li key={letra} className={cn('break-words', certa && 'font-semibold')}>
                        {letra}) {a}
                        {certa && ' (correta)'}
                      </li>
                    );
                  })}
                </ul>
                {!!p.imagens && <p className="text-muted-foreground">As imagens aparecem no jogo.</p>}
              </CollapsibleContent>
            )}
          </div>
        </div>
      </li>
    </Collapsible>
  );
}

interface Props {
  /** Ano da turma: a lista já abre filtrada nele. */
  anoDaTurma: number | null;
  escolhidas: Map<string, AoVivoQuestao>;
  mudar: (escolhidas: Map<string, AoVivoQuestao>) => void;
}

export function EscolherQuestoes({ anoDaTurma, escolhidas, mudar }: Props) {
  const [texto, setTexto] = useState('');
  const [soEscolhidas, setSoEscolhidas] = useState(false);
  const [filtros, setFiltros] = useState({ busca: '', disciplina: '', ano: '', dificuldade: '', minhas: false, pagina: 1 });
  const filtrar = (novo: Partial<typeof filtros>) => setFiltros((f) => ({ ...f, pagina: 1, ...novo }));

  useEffect(() => {
    setFiltros((f) => ({ ...f, ano: anoDaTurma ? String(anoDaTurma) : '', pagina: 1 }));
  }, [anoDaTurma]);
  useEffect(() => {
    const espera = setTimeout(() => setFiltros((f) => (f.busca === texto.trim() ? f : { ...f, busca: texto.trim(), pagina: 1 })), 400);
    return () => clearTimeout(espera);
  }, [texto]);
  useEffect(() => {
    if (!escolhidas.size) setSoEscolhidas(false);
  }, [escolhidas.size]);

  const consulta = useQuery({
    queryKey: ['ao-vivo', 'questoes', filtros],
    queryFn: () => listarQuestoes(filtros),
    placeholderData: keepPreviousData,
    retry: 1,
  });

  const alternar = (q: AoVivoQuestao) => {
    const novas = new Map(escolhidas);
    if (!novas.delete(q.id)) novas.set(q.id, q);
    mudar(novas);
  };
  const lista = soEscolhidas ? [...escolhidas.values()] : consulta.data?.questoes ?? [];
  const naPagina = lista.filter((q) => q.previa);
  const todas = naPagina.length > 0 && naPagina.every((q) => escolhidas.has(q.id));
  const cheia = escolhidas.size >= MAX_QUESTOES;
  const marcarPagina = () => {
    const novas = new Map(escolhidas);
    for (const q of naPagina) {
      if (todas) novas.delete(q.id);
      else if (novas.size < MAX_QUESTOES) novas.set(q.id, q);
    }
    mudar(novas);
  };

  const seletor = (id: string, rotulo: string, valor: string, vazio: string, opcoes: [string, string][], ao: (v: string) => void) => (
    <div className="space-y-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Select value={valor || TODOS} onValueChange={(v) => ao(v === TODOS ? '' : v)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={TODOS}>{vazio}</SelectItem>
          {opcoes.map(([v, t]) => (
            <SelectItem key={v} value={v}>
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-4">
      {!soEscolhidas && (
        <>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Buscar no texto da questão"
              placeholder="Buscar no texto da questão"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {seletor('ao-vivo-disciplina', 'Disciplina', filtros.disciplina, 'Todas', [['Língua Portuguesa', 'Língua Portuguesa'], ['Matemática', 'Matemática']], (v) => filtrar({ disciplina: v }))}
            {seletor('ao-vivo-ano', 'Ano', filtros.ano, 'Todos', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [String(n), `${n}º ano`]), (v) => filtrar({ ano: v }))}
            {seletor('ao-vivo-dificuldade', 'Dificuldade', filtros.dificuldade, 'Todas', DIFICULDADES.map((d) => [d, d]), (v) => filtrar({ dificuldade: v }))}
          </div>
          <div className="flex items-center gap-2">
            <Switch id="ao-vivo-minhas" checked={filtros.minhas} onCheckedChange={(v) => filtrar({ minhas: v })} />
            <Label htmlFor="ao-vivo-minhas" className="font-normal">
              Só as questões que eu criei
            </Label>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" role="status">
          {soEscolhidas
            ? 'Questões escolhidas'
            : consulta.data
              ? `${consulta.data.total.toLocaleString('pt-BR')} ${consulta.data.total === 1 ? 'questão encontrada' : 'questões encontradas'}`
              : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          {!soEscolhidas && naPagina.length > 0 && (
            <Button variant="outline" size="sm" onClick={marcarPagina} disabled={cheia && !todas}>
              {todas ? 'Desmarcar esta página' : 'Marcar esta página'}
            </Button>
          )}
          {escolhidas.size > 0 && (
            <Button variant="outline" size="sm" onClick={() => setSoEscolhidas(!soEscolhidas)}>
              {soEscolhidas ? 'Voltar à busca' : `Ver escolhidas (${escolhidas.size})`}
            </Button>
          )}
          {soEscolhidas && (
            <Button variant="ghost" size="sm" onClick={() => mudar(new Map())}>
              <X className="mr-1 h-4 w-4" />
              Limpar
            </Button>
          )}
        </div>
      </div>
      {cheia && <p className="text-sm font-medium">Você chegou ao limite de {MAX_QUESTOES} questões por arquivo.</p>}

      {!soEscolhidas && consulta.isError ? (
        <AvisoDeErro erro={consulta.error} titulo="Não foi possível carregar as questões" tentar={() => consulta.refetch()} />
      ) : !soEscolhidas && consulta.isPending ? (
        <div className="space-y-3" aria-label="Carregando questões">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : lista.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Nenhuma questão com estes filtros</p>
          <p>O jogo usa questões de múltipla escolha de Matemática e Língua Portuguesa. Tente outro ano ou outra dificuldade.</p>
        </div>
      ) : (
        <ul className={cn('space-y-3', !soEscolhidas && consulta.isPlaceholderData && 'opacity-60')}>
          {lista.map((q) => (
            <LinhaDeQuestao key={q.id} q={q} marcada={escolhidas.has(q.id)} travada={cheia} marcar={() => alternar(q)} />
          ))}
        </ul>
      )}
      {!soEscolhidas && consulta.data && (
        <Paginacao total={consulta.data.total} pagina={filtros.pagina} porPagina={consulta.data.por_pagina} mudar={(pagina) => filtrar({ pagina })} />
      )}
    </div>
  );
}
