import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileBarChart,
  GraduationCap,
  Loader2,
  Percent,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FormacaoSelector } from '@/components/formacao-continuada/FormacaoSelector';
import { useToast } from '@/hooks/use-toast';
import {
  getErrorMessage,
  obterDashboard,
  type Formacao,
  type FormacaoDashboard,
} from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import { formatDataBr } from '@/types/formacao-continuada';

export default function VisaoGeralPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const setEncontroId = useFormacaoContinuadaSelection((s) => s.setEncontroId);

  const [formacoesCount, setFormacoesCount] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<FormacaoDashboard | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);

  const handleFormacoesLoaded = useCallback((list: Formacao[]) => {
    setFormacoesCount(list.length);
  }, []);

  useEffect(() => {
    if (!formacaoId) {
      setDashboard(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDash(true);
      try {
        const data = await obterDashboard(formacaoId);
        if (!cancelled) setDashboard(data);
      } catch (err) {
        if (!cancelled) {
          setDashboard(null);
          toast({
            title: 'Não foi possível carregar o painel da formação',
            description: getErrorMessage(err),
            variant: 'destructive',
          });
        }
      } finally {
        if (!cancelled) setLoadingDash(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [formacaoId, toast]);

  const abrirChamada = (meetingId: string) => {
    setEncontroId(meetingId);
    navigate(`/app/formacao-continuada/frequencia?encontroId=${encodeURIComponent(meetingId)}`);
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex flex-wrap items-center gap-2 sm:gap-3">
          <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8 text-primary shrink-0" />
          Formação continuada
        </h1>
        <p className="text-muted-foreground text-sm sm:text-base">
          Acompanhe os encontros, a participação e a emissão de certificados.
        </p>
      </div>

      <div className={formacoesCount === 0 ? 'hidden' : undefined}>
        <FormacaoSelector onLoaded={handleFormacoesLoaded} />
      </div>

      {formacoesCount === 0 ? (
        <Card>
          <CardHeader>
            <CardDescription>AfirmePlay / Gestão pedagógica</CardDescription>
            <CardTitle>Organize a primeira formação</CardTitle>
            <CardDescription>
              Comece pelo calendário. Depois, vincule os profissionais e registre a presença por
              encontro.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/app/formacao-continuada/formacoes">Criar formação</Link>
            </Button>
          </CardContent>
        </Card>
      ) : loadingDash ? (
        <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando painel…
        </div>
      ) : dashboard ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Chamadas registradas</CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {dashboard.indicators.callsCompleted} / {dashboard.indicators.totalMeetings}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Encontros com chamada iniciada
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Profissionais vinculados</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {dashboard.indicators.linkedProfessionalsCount}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Participantes nesta formação
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Carga horária cumprida</CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {dashboard.indicators.completedWorkloadFormatted || '0h'}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  de {dashboard.indicators.expectedWorkloadFormatted || '0h'} previstos
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Taxa de participação</CardTitle>
                <Percent className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {dashboard.indicators.attendanceRatePercent.toFixed(1).replace('.', ',')}%
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Mínimo da formação: {dashboard.formation.frequenciaMinima}%
                </p>
              </CardContent>
            </Card>
          </div>

          {(dashboard.nextActions.needsProfessionalsLink ||
            dashboard.nextActions.pendingMeetingsCount > 0 ||
            dashboard.nextActions.pendingAttendancesCount > 0) && (
            <Card className="border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/10">
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  Próximas ações
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-3">
                {dashboard.nextActions.needsProfessionalsLink && (
                  <Button size="sm" asChild>
                    <Link to="/app/formacao-continuada/profissionais">
                      Vincular profissionais
                    </Link>
                  </Button>
                )}
                {!dashboard.nextActions.needsProfessionalsLink &&
                  (dashboard.nextActions.pendingMeetingsCount > 0 ||
                    dashboard.nextActions.pendingAttendancesCount > 0) && (
                    <>
                      <span className="text-sm text-muted-foreground">
                        {dashboard.nextActions.pendingMeetingsCount > 0
                          ? `${dashboard.nextActions.pendingMeetingsCount} encontro(s) sem chamada`
                          : ''}
                        {dashboard.nextActions.pendingMeetingsCount > 0 &&
                        dashboard.nextActions.pendingAttendancesCount > 0
                          ? ' · '
                          : ''}
                        {dashboard.nextActions.pendingAttendancesCount > 0
                          ? `${dashboard.nextActions.pendingAttendancesCount} marcação(ões) pendente(s)`
                          : ''}
                      </span>
                      <Button size="sm" variant="outline" asChild>
                        <Link to="/app/formacao-continuada/frequencia">Abrir frequência</Link>
                      </Button>
                    </>
                  )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Participação por encontro</CardTitle>
              <CardDescription>
                {dashboard.formation.instituicao}
                {dashboard.formation.municipioLabel
                  ? ` · ${dashboard.formation.municipioLabel}`
                  : ''}
                {dashboard.formation.formador ? ` · ${dashboard.formation.formador}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {dashboard.participationByMeeting.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  Nenhum encontro cadastrado nesta formação.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Data</TableHead>
                        <TableHead>Temática</TableHead>
                        <TableHead>Carga</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead>Participação</TableHead>
                        <TableHead className="text-right">Ação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dashboard.participationByMeeting.map((m) => (
                        <TableRow key={m.meetingId}>
                          <TableCell className="whitespace-nowrap">
                            {formatDataBr(m.meetingDate)}
                          </TableCell>
                          <TableCell className="font-medium">{m.topic || '—'}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {m.workloadFormatted}
                          </TableCell>
                          <TableCell>
                            {m.hasAttendance ? (
                              <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white border-transparent gap-1">
                                <CheckCircle2 className="h-3 w-3" />
                                Registrada
                              </Badge>
                            ) : (
                              <Badge variant="secondary">Pendente</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-medium">
                              {m.participationRatePercent.toFixed(1).replace('.', ',')}%
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {m.presentCount} presentes · {m.partialCount} parciais ·{' '}
                              {m.absentCount} faltas · {m.pendingCount} pendentes
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => abrirChamada(m.meetingId)}
                            >
                              Abrir chamada
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4" />
              Formações
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/formacao-continuada/formacoes">Abrir</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" />
              Profissionais
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/formacao-continuada/profissionais">Abrir</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4" />
              Frequência
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/formacao-continuada/frequencia">Abrir</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileBarChart className="h-4 w-4" />
              Relatórios
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/formacao-continuada/relatorios">Abrir</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4" />
              Certificados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" asChild>
              <Link to="/app/formacao-continuada/certificados">Abrir</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
