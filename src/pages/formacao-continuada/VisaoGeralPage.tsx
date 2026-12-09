import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ClipboardCheck, FileBarChart, Award, Users, GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/context/authContext';
import { useFormacaoMunicipio } from '@/hooks/useFormacaoMunicipio';
import { useFormacaoContinuadaStore } from '@/stores/formacaoContinuadaStore';

export default function VisaoGeralPage() {
  const { user } = useAuth();
  const municipio = useFormacaoMunicipio();
  const { formacoes, setCityContext, clear } = useFormacaoContinuadaStore();

  useEffect(() => {
    setCityContext(municipio.id);
  }, [municipio.id, setCityContext]);

  useEffect(() => {
    if (!user) clear();
  }, [user, clear]);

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

      {formacoes.length === 0 ? (
        <Card>
          <CardHeader>
            <CardDescription>AfirmePlay / Gestão pedagógica</CardDescription>
            <CardTitle>Organize a primeira formação</CardTitle>
            <CardDescription>
              Comece pelo calendário. Depois, importe os nomes e registre a presença por encontro.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/app/formacao-continuada/formacoes">Criar formação</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardDescription>Formações neste município</CardDescription>
            <CardTitle>
              {formacoes.length} formação{formacoes.length === 1 ? '' : 'ões'} cadastrada
              {formacoes.length === 1 ? '' : 's'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/app/formacao-continuada/formacoes">Abrir formações</Link>
            </Button>
          </CardContent>
        </Card>
      )}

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
        <Card className="opacity-70">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileBarChart className="h-4 w-4" />
              Relatórios
            </CardTitle>
            <CardDescription>Em breve</CardDescription>
          </CardHeader>
        </Card>
        <Card className="opacity-70">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4" />
              Certificados
            </CardTitle>
            <CardDescription>Em breve</CardDescription>
          </CardHeader>
        </Card>
      </div>
    </div>
  );
}
