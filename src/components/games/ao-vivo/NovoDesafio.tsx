import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { saveAs } from 'file-saver';
import { CheckCircle2, Download, Loader2, Play } from 'lucide-react';
import { toast } from 'react-toastify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { baixarPacote, conferirPacote, listarTurmas, mensagemDeErro, type AoVivoQuestao, type Conferencia } from '@/services/aoVivoApi';
import { criarSala, type AcessoSala, type Recusada } from '@/services/jogosApi';
import { AvisoDeErro } from './Aviso';
import { EscolherQuestoes } from './EscolherQuestoes';

const nomeDeArquivo = (turma: string) =>
  turma.normalize('NFD').replace(/[\u0300-\u036fºª°]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'turma';

const LIMITE_ONLINE = 40;
const QUIZ = -1;
const GINCANA = 6;
const BINGO = 11;
const QUESTOES_BINGO = 9;
// A posição na lista é o número do jogo no serviço da sala.
const JOGOS = ['Copa do Conhecimento', 'Natal do Conhecimento', 'Corrida do Saber', 'Missão Espacial', 'Ilha do Tesouro', 'Safári da Memória', 'Gincana Escolar', 'Roleta do Saber', 'Tiro ao Alvo', 'Batalha Naval', 'Campo Minado'];
const JOGOS_NOVOS = ['Bingo dos Descritores', 'Quiz Relâmpago', 'Duelo de Saberes', 'Rumo ao Milhão', 'Expedição do Saber'];
const entre = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;
const quatroAlternativas = (q: AoVivoQuestao) => q.previa?.alternativas.length === 4;

interface Props {
  online: 'verificando' | 'pronta' | 'indisponivel';
  verificar: () => void;
  aoCriar: (sala: AcessoSala) => void;
}

export function NovoDesafio({ online, verificar, aoCriar }: Props) {
  const [modo, setModo] = useState<'online' | 'offline'>('online');
  const [titulo, setTitulo] = useState('');
  const [jogo, setJogo] = useState('0');
  const [segundos, setSegundos] = useState('30');
  const [duracao, setDuracao] = useState('25');
  const [estrela, setEstrela] = useState('10');
  const turmas = useQuery({ queryKey: ['ao-vivo', 'turmas'], queryFn: listarTurmas, retry: 1 });
  const [escolaId, setEscolaId] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [escolhidas, setEscolhidas] = useState<Map<string, AoVivoQuestao>>(new Map());
  const [validade, setValidade] = useState('14');
  const [somenteDados, setSomenteDados] = useState(false);
  const [etapa, setEtapa] = useState<'' | 'conferindo' | 'baixando' | 'criando'>('');
  const [percentual, setPercentual] = useState(0);
  const [conferencia, setConferencia] = useState<Conferencia | null>(null);
  const [pronto, setPronto] = useState<{ arquivo: string; somenteDados: boolean } | null>(null);

  const lista = turmas.data ?? [];
  const escolas = [...new Map(lista.map((t) => [t.escola.id, t.escola])).values()];
  const escola = escolas.length === 1 ? escolas[0].id : escolaId;
  const daEscola = lista.filter((t) => t.escola.id === escola);
  const turma = lista.find((t) => t.id === turmaId);
  const ocupado = etapa !== '';

  const baixar = async (ids: string[]) => {
    if (!turma) return;
    setConferencia(null);
    setEtapa('baixando');
    setPercentual(0);
    try {
      const dados = await baixarPacote({ class_id: turma.id, question_ids: ids, validade_dias: Number(validade), somente_dados: somenteDados }, setPercentual);
      const arquivo = somenteDados ? `sala-${nomeDeArquivo(turma.nome)}.afirme` : `AfirmePlay-AoVivo-${nomeDeArquivo(turma.nome)}.zip`;
      saveAs(dados, arquivo);
      setPronto({ arquivo, somenteDados });
    } catch (erro) {
      toast.error(await mensagemDeErro(erro, 'Não foi possível baixar. Verifique sua internet e tente novamente.'));
    } finally {
      setEtapa('');
    }
  };

  const semJogada = Number(jogo) === QUIZ || Number(jogo) === GINCANA || Number(jogo) >= 11;
  const criar = async (ids: string[]) => {
    if (!turma) return;
    setConferencia(null);
    setEtapa('criando');
    try {
      aoCriar(
        await criarSala({
          class_id: turma.id,
          question_ids: ids,
          titulo: titulo.trim() || turma.nome,
          segundos: Number(segundos),
          jogo: Number(jogo),
          duracao_jogo: semJogada ? 25 : Number(duracao),
          valor_estrela: Number(estrela),
        })
      );
    } catch (erro) {
      const { status, data } = (erro as { response?: { status?: number; data?: { recusadas?: Recusada[] } } }).response ?? {};
      if (data?.recusadas?.length) {
        setConferencia({ alunos: turma.alunos, questoes: ids.length - data.recusadas.length, recusadas: data.recusadas, avisos: [] });
      } else {
        toast.error(await mensagemDeErro(erro, 'Não foi possível criar a sala. Verifique sua internet e tente novamente.'));
        // 409: já existe uma sala aberta. Buscar de novo leva a pessoa até ela.
        if (status === 409 || status === 503) verificar();
      }
    } finally {
      setEtapa('');
    }
  };

  const conferir = async () => {
    if (!turma) return;
    setPronto(null);
    setEtapa('conferindo');
    const ids = [...escolhidas.keys()];
    try {
      const r = await conferirPacote({ class_id: turma.id, question_ids: ids, validade_dias: Number(validade) });
      if (r.recusadas.length || r.avisos.length) {
        setConferencia(r);
        setEtapa('');
        return;
      }
    } catch (erro) {
      toast.error(await mensagemDeErro(erro, 'Não foi possível conferir as questões. Tente novamente.'));
      setEtapa('');
      return;
    }
    await baixar(ids);
  };

  const recusadas = new Set(conferencia?.recusadas.map((r) => r.question_id));
  const aceitas = [...escolhidas.keys()].filter((i) => !recusadas.has(i));
  const resumo = (id: string) => escolhidas.get(id)?.resumo || 'Questão com imagem';
  const bingo = Number(jogo) === BINGO;
  const semQuatro = [...escolhidas.values()].filter((q) => !quatroAlternativas(q)).length;
  const falta = !turma ? 'Escolha a turma.' : !escolhidas.size ? 'Escolha pelo menos uma questão.' : '';
  const sobra = escolhidas.size - LIMITE_ONLINE;
  const faltaBingo = !bingo
    ? ''
    : escolhidas.size !== QUESTOES_BINGO
      ? `O bingo usa exatamente ${QUESTOES_BINGO} questões.${
          escolhidas.size < QUESTOES_BINGO
            ? QUESTOES_BINGO - escolhidas.size === 1
              ? ' Falta 1.'
              : ` Faltam ${QUESTOES_BINGO - escolhidas.size}.`
            : ` Desmarque ${escolhidas.size - QUESTOES_BINGO}.`
        }`
      : semQuatro
        ? `${semQuatro === 1 ? '1 questão não tem' : `${semQuatro} questões não têm`} quatro alternativas.`
        : '';
  const faltaOnline =
    falta ||
    (sobra > 0 ? `A sala usa até ${LIMITE_ONLINE} questões. Desmarque ${sobra}.` : '') ||
    faltaBingo ||
    (!entre(segundos, 5, 300) ? 'O tempo de resposta vai de 5 a 300 segundos.' : '') ||
    (!semJogada && !entre(duracao, 10, 120) ? 'O tempo da jogada vai de 10 a 120 segundos.' : '');
  const seguir = modo === 'online' ? criar : baixar;
  const acao = modo === 'online' ? 'Criar sala' : 'Baixar';

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Turma</CardTitle>
          </CardHeader>
          <CardContent>
            {turmas.isError ? (
              <AvisoDeErro erro={turmas.error} titulo="Não foi possível carregar as turmas" tentar={() => turmas.refetch()} />
            ) : turmas.isPending ? (
              <Skeleton className="h-10 w-full" />
            ) : !lista.length ? (
              <p className="text-sm text-muted-foreground">Você ainda não tem turmas vinculadas. Peça à coordenação para vincular você a uma turma.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {escolas.length > 1 && (
                  <div className="space-y-2">
                    <Label htmlFor="ao-vivo-escola">Escola</Label>
                    <Select value={escolaId} onValueChange={(v) => { setEscolaId(v); setTurmaId(''); }} disabled={ocupado}>
                      <SelectTrigger id="ao-vivo-escola">
                        <SelectValue placeholder="Escolha a escola" />
                      </SelectTrigger>
                      <SelectContent>
                        {escolas.map((e) => (
                          <SelectItem key={e.id || 'sem-escola'} value={e.id || 'sem-escola'} disabled={!e.id}>
                            {e.nome || 'Sem escola'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="ao-vivo-turma">Turma</Label>
                  <Select value={turmaId} onValueChange={setTurmaId} disabled={ocupado || (escolas.length > 1 && !escolaId)}>
                    <SelectTrigger id="ao-vivo-turma">
                      <SelectValue placeholder="Escolha a turma" />
                    </SelectTrigger>
                    <SelectContent>
                      {daEscola.map((t) => (
                        <SelectItem key={t.id} value={t.id} disabled={!t.disponivel}>
                          {[t.nome, t.nome.includes(t.serie) ? '' : t.serie, t.turno].filter(Boolean).join(' · ')} (
                          {t.alunos === 0 ? 'sem alunos' : t.alunos === 1 ? '1 aluno' : `${t.alunos} alunos`}
                          {t.alunos > 100 && ', limite de 100'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">2. Questões</CardTitle>
            <CardDescription>
              {modo === 'online'
                ? bingo
                  ? `O bingo usa exatamente ${QUESTOES_BINGO} questões, cada uma com quatro alternativas.`
                  : `Escolha até ${LIMITE_ONLINE}. Todas entram na partida.`
                : 'Escolha quantas quiser levar, até 100. Na hora do jogo, cada partida usa até 40.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EscolherQuestoes anoDaTurma={turma?.ano ?? null} escolhidas={escolhidas} mudar={setEscolhidas} />
          </CardContent>
        </Card>
      </div>

      <Card className="xl:sticky xl:top-6">
        <CardHeader>
          <CardTitle className="text-lg">3. Como a turma vai jogar</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <Tabs value={modo} onValueChange={(v) => { setModo(v as typeof modo); setPronto(null); }}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="online" disabled={ocupado}>Com internet</TabsTrigger>
              <TabsTrigger value="offline" disabled={ocupado}>Sem internet</TabsTrigger>
            </TabsList>
          </Tabs>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Turma</dt>
              <dd className="text-right font-medium">{turma ? `${turma.nome} (${turma.alunos})` : 'Não escolhida'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Questões</dt>
              <dd className="font-medium">{escolhidas.size}</dd>
            </div>
          </dl>
          {modo === 'online' ? (
            online === 'indisponivel' ? (
              <Alert>
                <AlertTitle className="text-base">Sala online indisponível</AlertTitle>
                <AlertDescription className="space-y-3">
                  <p>Tente de novo em alguns minutos ou use a opção sem internet.</p>
                  <Button variant="outline" size="sm" onClick={verificar}>Tentar de novo</Button>
                </AlertDescription>
              </Alert>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="sala-jogo">Jogo</Label>
                  <Select value={jogo} onValueChange={setJogo} disabled={ocupado}>
                    <SelectTrigger id="sala-jogo">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {JOGOS.map((nome, i) => (
                        <SelectItem key={nome} value={String(i)}>{nome}</SelectItem>
                      ))}
                      {JOGOS_NOVOS.map((nome, i) => (
                        <SelectItem key={nome} value={String(11 + i)}>{nome}</SelectItem>
                      ))}
                      <SelectItem value={String(QUIZ)}>Só perguntas</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sala-titulo">Nome da sala (opcional)</Label>
                  <Input id="sala-titulo" maxLength={72} placeholder={turma?.nome ?? 'Nome da turma'} value={titulo} disabled={ocupado} onChange={(e) => setTitulo(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="sala-segundos">Resposta (s)</Label>
                    <Input id="sala-segundos" type="number" min={5} max={300} value={segundos} disabled={ocupado} onChange={(e) => setSegundos(e.target.value)} />
                  </div>
                  {!semJogada && (
                    <div className="space-y-2">
                      <Label htmlFor="sala-duracao">Jogada (s)</Label>
                      <Input id="sala-duracao" type="number" min={10} max={120} value={duracao} disabled={ocupado} onChange={(e) => setDuracao(e.target.value)} />
                    </div>
                  )}
                </div>
                {Number(jogo) !== QUIZ && (
                  <div className="space-y-2">
                    <Label htmlFor="sala-estrela">Pontos por estrela</Label>
                    <Select value={estrela} onValueChange={setEstrela} disabled={ocupado}>
                      <SelectTrigger id="sala-estrela">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {['5', '10', '15', '20'].map((v) => (
                          <SelectItem key={v} value={v}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2">
                  <Button className="w-full" onClick={() => criar([...escolhidas.keys()])} disabled={ocupado || online !== 'pronta' || !!faltaOnline} aria-describedby="sala-falta">
                    {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                    {etapa === 'criando' ? 'Criando sala…' : 'Criar sala'}
                  </Button>
                  <p id="sala-falta" className="text-sm text-muted-foreground">
                    {faltaOnline || 'Cada aluno entra com o próprio login. Só entra quem é da turma.'}
                  </p>
                </div>
              </>
            )
          ) : (
          <>
          <div className="space-y-2">
            <Label htmlFor="ao-vivo-validade">O arquivo vale por</Label>
            <Select value={validade} onValueChange={setValidade} disabled={ocupado}>
              <SelectTrigger id="ao-vivo-validade">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['7', '14', '30'].map((d) => (
                  <SelectItem key={d} value={d}>
                    {d} dias
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id="ao-vivo-dados" className="mt-0.5" checked={somenteDados} disabled={ocupado} onCheckedChange={(v) => setSomenteDados(v === true)} />
            <Label htmlFor="ao-vivo-dados" className="font-normal leading-snug">
              Já tenho o programa. Baixar só o arquivo da turma.
            </Label>
          </div>
          <div className="space-y-2">
            <Button className="w-full" onClick={conferir} disabled={ocupado || !!falta} aria-describedby="ao-vivo-falta">
              {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              {etapa === 'conferindo' ? 'Conferindo questões…' : etapa === 'baixando' ? 'Baixando…' : somenteDados ? 'Baixar arquivo da turma' : 'Baixar programa e turma'}
            </Button>
            {etapa === 'baixando' && <Progress value={percentual} aria-label="Andamento do download" />}
            <p id="ao-vivo-falta" className="text-sm text-muted-foreground">
              {falta || (somenteDados ? 'O arquivo é pequeno.' : 'Cerca de 37 MB. Para Windows 10 ou 11.')}
            </p>
          </div>
          {pronto && (
            <Alert role="status">
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle className="text-base">Arquivo baixado</AlertTitle>
              <AlertDescription className="space-y-2">
                <p className="break-all text-muted-foreground">{pronto.arquivo}</p>
                {pronto.somenteDados ? (
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>Coloque o arquivo na mesma pasta do programa.</li>
                    <li>Abra o AfirmePlayAoVivo. Ele usa o arquivo mais novo.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>Extraia o ZIP inteiro no computador que vai para a escola.</li>
                    <li>Abra o AfirmePlayAoVivo e crie a sala.</li>
                    <li>Os alunos leem o QR Code no mesmo Wi-Fi, mesmo sem internet.</li>
                  </ol>
                )}
                <p>Depois do jogo, abra o programa com internet para enviar os resultados.</p>
              </AlertDescription>
            </Alert>
          )}
          <p className="border-t pt-4 text-xs text-muted-foreground">O arquivo tem os nomes dos alunos e o gabarito. Não compartilhe.</p>
          </>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!conferencia} onOpenChange={(aberto) => !aberto && setConferencia(null)}>
        <DialogContent className="custom-scrollbar max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{conferencia?.recusadas.length ? 'Algumas questões não podem ir' : 'Confira antes de baixar'}</DialogTitle>
            <DialogDescription>
              {conferencia?.recusadas.length
                ? 'O jogo não consegue mostrar o que está em “Ficarão de fora”. Você pode seguir sem isso.'
                : 'Pode ser usado no jogo, mas aparecerá um pouco diferente.'}
            </DialogDescription>
          </DialogHeader>
          {([['recusadas', 'Ficarão de fora'], ['avisos', 'Vão com ajuste']] as const).map(([campo, titulo]) => {
            const itens = (conferencia?.[campo] ?? []) as { question_id: string; motivo?: string; aviso?: string }[];
            return (
              itens.length > 0 && (
                <section key={campo} className="space-y-2">
                  <h3 className="text-sm font-semibold">{titulo}</h3>
                  <ul className="space-y-2">
                    {itens.map((i, n) => (
                      <li key={n} className="rounded-md border p-3 text-sm">
                        <p className="line-clamp-2 break-words">{resumo(i.question_id)}</p>
                        <p className="mt-1 text-muted-foreground">{i.motivo ?? i.aviso}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            );
          })}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setConferencia(null)}>
              Voltar e ajustar
            </Button>
            <Button
              disabled={!aceitas.length}
              onClick={() => {
                setEscolhidas(new Map([...escolhidas].filter(([i]) => !recusadas.has(i))));
                seguir(aceitas);
              }}
            >
              {aceitas.length === 1 ? `${acao} com 1 questão` : `${acao} com ${aceitas.length} questões`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
