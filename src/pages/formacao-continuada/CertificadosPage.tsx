import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FormacaoSelector } from '@/components/formacao-continuada/FormacaoSelector';
import { CertificateHistoryPanel } from '@/components/formacao-continuada/certificados/CertificateHistoryPanel';
import { CertificateIssuePanel } from '@/components/formacao-continuada/certificados/CertificateIssuePanel';
import { CertificateModelEditor } from '@/components/formacao-continuada/certificados/CertificateModelEditor';
import { type Formacao } from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';
import type { FormationCertificateState } from '@/types/formacao-certificados';

export default function CertificadosPage() {
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);
  const [formacoes, setFormacoes] = useState<Formacao[]>([]);
  const [formacoesCount, setFormacoesCount] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'modelo' | 'emissao' | 'historico'>('modelo');
  const [certificateState, setCertificateState] = useState<FormationCertificateState | null>(null);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const handleFormacoesLoaded = useCallback((list: Formacao[]) => {
    setFormacoes(list);
    setFormacoesCount(list.length);
  }, []);

  const selectedFormacao = formacoes.find((f) => f.id === formacaoId) ?? null;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Award className="h-6 w-6 text-primary" />
          Certificados
        </h1>
        <p className="text-sm text-muted-foreground">
          {selectedFormacao?.titulo ||
            'Configure o modelo, emita certificados e consulte o histórico da formação continuada.'}
        </p>
      </div>

      <FormacaoSelector onLoaded={handleFormacoesLoaded} />

      {formacoesCount === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nenhuma formação cadastrada</CardTitle>
            <CardDescription>
              Cadastre uma formação continuada para configurar e emitir certificados.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <Link to="/app/formacao-continuada/formacoes">Ir para Formações</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {formacoesCount !== 0 && !formacaoId && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Selecione uma formação</CardTitle>
            <CardDescription>
              Escolha uma formação acima para configurar o modelo, emitir certificados ou consultar
              o histórico.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {formacaoId && (
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as 'modelo' | 'emissao' | 'historico')}
          className="space-y-4"
        >
          <TabsList>
            <TabsTrigger value="modelo">Modelo</TabsTrigger>
            <TabsTrigger value="emissao">Emissão</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
          </TabsList>

          <TabsContent value="modelo" className="space-y-4">
            <CertificateModelEditor
              key={formacaoId}
              formationId={formacaoId}
              onStateChange={setCertificateState}
            />
          </TabsContent>

          <TabsContent value="emissao" className="space-y-4">
            <CertificateIssuePanel
              formationId={formacaoId}
              certificateState={certificateState}
              onIssued={() => setHistoryRefreshKey((k) => k + 1)}
            />
          </TabsContent>

          <TabsContent value="historico" className="space-y-4">
            <CertificateHistoryPanel
              formationId={formacaoId}
              refreshKey={historyRefreshKey}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
