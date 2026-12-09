import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormationCertificatesApiService } from '@/services/formationCertificatesApi';
import type { FormationCertificateEvent, FormationDesign } from '@/types/formation-certificates';
import { Pencil, Plus } from 'lucide-react';
import { FormationGenerateForm } from './FormationGenerateForm';
import { SEMED_LIMOEIRO_DESIGN, unpackFormationSubtitle } from './semedLimoeiroDesign';

type EditorState = {
  eventId: string | null;
  design: FormationDesign;
};

export function FormationCityModelsCard() {
  const [events, setEvents] = useState<FormationCertificateEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [listVersion, setListVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    FormationCertificatesApiService.listEvents()
      .then((data) => {
        if (!cancelled) setEvents(data);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [listVersion]);

  const closeEditor = () => {
    setEditor(null);
    setListVersion((current) => current + 1);
  };

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>Formação continuada — Limoeiro de Anadia</CardTitle>
          <CardDescription>
            Modelo temporário enviado pela SEMED, além do modelo atual do sistema. Os textos
            fixos ficam na arte; aqui você edita nome, formador, ano, carga horária e assinatura.
          </CardDescription>
        </div>
        {editor ? (
          <Button variant="outline" onClick={closeEditor}>
            Fechar editor
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setEditor({ eventId: null, design: 'system' })}
            >
              <Plus className="mr-2 h-4 w-4" />
              Modelo do sistema
            </Button>
            <Button onClick={() => setEditor({ eventId: null, design: SEMED_LIMOEIRO_DESIGN })}>
              <Plus className="mr-2 h-4 w-4" />
              Modelo SEMED
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {editor ? (
          <FormationGenerateForm
            key={`${editor.eventId || 'new'}-${editor.design}`}
            allowCityDesign
            initialEventId={editor.eventId}
            initialDesign={editor.design}
          />
        ) : loading ? (
          <p className="text-sm text-muted-foreground">Carregando formações...</p>
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma formação salva ainda. Crie um certificado no modelo do sistema ou no modelo da
            cidade.
          </p>
        ) : (
          <div className="space-y-2">
            {events.map((event) => {
              const stored = unpackFormationSubtitle(event.subtitle);
              return (
                <div
                  key={event.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="text-muted-foreground">
                      {stored.design === SEMED_LIMOEIRO_DESIGN ? 'Modelo SEMED' : 'Modelo do sistema'}
                      {' · '}
                      {event.year || 'sem ano'}
                      {' · '}
                      {event.status === 'issued' ? 'emitido' : 'rascunho'}
                      {event.trainer ? ` · ${event.trainer}` : ''}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditor({ eventId: event.id, design: stored.design })}
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Editar
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
