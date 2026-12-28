import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { saveAs } from 'file-saver';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { baixarPacote, conferirPacote, listarTurmas, mensagemDeErro, type AoVivoQuestao, type Conferencia } from '@/services/aoVivoApi';
import { AvisoDeErro } from './Aviso';
import { EscolherQuestoes } from './EscolherQuestoes';

const nomeDeArquivo = (turma: string) =>
  turma.normalize('NFD').replace(/[\u0300-\u036fºª°]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'turma';

export function NovoDesafio() {
  const turmas = useQuery({ queryKey: ['ao-vivo', 'turmas'], queryFn: listarTurmas, retry: 1 });
  const [escolaId, setEscolaId] = useState('');
  const [turmaId, setTurmaId] = useState('');
  const [escolhidas, setEscolhidas] = useState<Map<string, AoVivoQuestao>>(new Map());
  const [validade, setValidade] = useState('14');
  const [somenteDados, setSomenteDados] = useState(false);
  const [etapa, setEtapa] = useState<'' | 'conferindo' | 'baixando'>('');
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
  const falta = !turma ? 'Escolha a turma.' : !escolhidas.size ? 'Escolha pelo menos uma questão.' : '';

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
            <CardDescription>Escolha quantas quiser levar, até 100. Na hora do jogo, cada partida usa até 40.</CardDescription>
          </CardHeader>
          <CardContent>
            <EscolherQuestoes anoDaTurma={turma?.ano ?? null} escolhidas={escolhidas} mudar={setEscolhidas} />
          </CardContent>
        </Card>
      </div>

      <Card className="xl:sticky xl:top-6">
        <CardHeader>
          <CardTitle className="text-lg">3. Baixar para jogar sem internet</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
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
        </CardContent>
      </Card>

      <Dialog open={!!conferencia} onOpenChange={(aberto) => !aberto && setConferencia(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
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
                baixar(aceitas);
              }}
            >
              {aceitas.length === 1 ? 'Baixar com 1 questão' : `Baixar com ${aceitas.length} questões`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
