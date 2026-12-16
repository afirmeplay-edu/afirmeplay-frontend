import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import { FormationCertificatesApiService } from '@/services/formationCertificatesApi';
import {
  DEFAULT_FORMATION_TEXT,
  DEFAULT_FORMATION_TOPICS,
  type FormationCertificateEvent,
  type FormationDesign,
  type FormationParticipant,
  type FormationTopic,
} from '@/types/formation-certificates';
import { Download, Loader2, Plus, Trash2, Upload, Users } from 'lucide-react';
import { FormationCertificatePreview } from './FormationCertificatePreview';
import { SemedLimoeiroCertificate } from './SemedLimoeiroCertificate';
import {
  downloadFormationCertificatePdf,
  downloadFormationCertificatesBatch,
} from './formationCertificatePdf';
import {
  downloadFormationParticipantsCsvTemplate,
  downloadFormationParticipantsXlsxTemplate,
  normalizeParticipantKey,
  parseFormationParticipantsFile,
} from './formationParticipantsImport';
import {
  SEMED_LIMOEIRO_DESIGN,
  SEMED_OFFICIAL_TEXT,
  normalizeSemedCertificateText,
  packFormationSubtitle,
  unpackFormationSubtitle,
} from './semedLimoeiroDesign';

type CertificateTextByDesign = {
  system: string;
  [SEMED_LIMOEIRO_DESIGN]: string;
};

interface FormationGenerateFormProps {
  allowCityDesign?: boolean;
  initialEventId?: string | null;
  initialDesign?: FormationDesign;
}

interface SystemUserOption {
  id: string;
  name: string;
  email?: string;
  role?: string;
}

const STAFF_ROLES = new Set(['professor', 'diretor', 'coordenador']);

function normalizeUserSearch(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function userMatchesSearch(user: SystemUserOption, query: string): boolean {
  if (!query) return true;
  const haystack = `${normalizeUserSearch(user.name)} ${normalizeUserSearch(user.email || '')}`;
  return query.split(/\s+/).filter(Boolean).every((term) => haystack.includes(term));
}

export function FormationGenerateForm({
  allowCityDesign = false,
  initialEventId = null,
  initialDesign = 'system',
}: FormationGenerateFormProps) {
  const { toast } = useToast();
  const [eventId, setEventId] = useState<string | null>(initialEventId);
  const [loadingEvent, setLoadingEvent] = useState(Boolean(initialEventId));
  const [design, setDesign] = useState<FormationDesign>(
    allowCityDesign && initialDesign === SEMED_LIMOEIRO_DESIGN ? SEMED_LIMOEIRO_DESIGN : 'system'
  );
  const [showIntro, setShowIntro] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [title, setTitle] = useState('Certificação de Formação Continuada');
  const [trainer, setTrainer] = useState('');
  const [audience, setAudience] = useState('Professores e formadores');
  const [subtitle, setSubtitle] = useState('');
  const [certificateTexts, setCertificateTexts] = useState<CertificateTextByDesign>({
    system: DEFAULT_FORMATION_TEXT,
    [SEMED_LIMOEIRO_DESIGN]: SEMED_OFFICIAL_TEXT,
  });
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [issuedText, setIssuedText] = useState('');
  const [signerRole, setSignerRole] = useState('Secretário Municipal de Educação');
  const [verifyUrl, setVerifyUrl] = useState('');
  const [topics, setTopics] = useState<FormationTopic[]>(DEFAULT_FORMATION_TOPICS);
  const [participants, setParticipants] = useState<FormationParticipant[]>([]);
  const [manualName, setManualName] = useState('');
  const [manualRef, setManualRef] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userOptions, setUserOptions] = useState<SystemUserOption[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [previewParticipantId, setPreviewParticipantId] = useState('');
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const issueLockRef = useRef(false);

  const isSemedDesign = allowCityDesign && design === SEMED_LIMOEIRO_DESIGN;
  const certificateText = isSemedDesign
    ? certificateTexts[SEMED_LIMOEIRO_DESIGN]
    : certificateTexts.system;

  const setActiveCertificateText = (value: string) => {
    setCertificateTexts((current) =>
      isSemedDesign
        ? { ...current, [SEMED_LIMOEIRO_DESIGN]: value }
        : { ...current, system: value }
    );
  };

  const draftEvent: FormationCertificateEvent = useMemo(
    () => ({
      id: eventId || 'draft',
      title,
      trainer,
      audience,
      subtitle,
      certificateText,
      year,
      issuedText,
      signerRole,
      verifyUrl: verifyUrl || null,
      topics,
      status: 'draft',
      design,
      showCertificationIntro: showIntro,
      participants,
      totalHours: topics.reduce((sum, topic) => sum + Number(topic.hours || 0), 0),
    }),
    [
      audience,
      certificateText,
      eventId,
      issuedText,
      participants,
      signerRole,
      design,
      showIntro,
      subtitle,
      title,
      topics,
      trainer,
      verifyUrl,
      year,
    ]
  );

  const previewParticipant =
    participants.find((item) => item.id === previewParticipantId) ||
    participants[0] ||
    ({
      id: 'preview',
      eventId: eventId || 'draft',
      name: 'Nome do participante',
      certificateCode: 'prévia',
    } as FormationParticipant);

  useEffect(() => {
    if (!participants.length) {
      setPreviewParticipantId('');
      return;
    }
    if (!participants.some((item) => item.id === previewParticipantId)) {
      setPreviewParticipantId(participants[0].id);
    }
  }, [participants, previewParticipantId]);

  useEffect(() => {
    if (!initialEventId) return;
    let cancelled = false;
    setLoadingEvent(true);
    FormationCertificatesApiService.getEvent(initialEventId)
      .then((event) => {
        if (cancelled) return;
        const stored = unpackFormationSubtitle(event.subtitle);
        const nextDesign =
          allowCityDesign && stored.design === SEMED_LIMOEIRO_DESIGN
            ? SEMED_LIMOEIRO_DESIGN
            : 'system';
        setDesign(nextDesign);
        setShowIntro(stored.showIntro);
        setEventId(event.id);
        setTitle(event.title || '');
        setTrainer(event.trainer || '');
        setAudience(event.audience || '');
        setSubtitle(stored.subtitle);
        // API tem um único certificateText: carrega o do modelo atual e o outro volta ao padrão.
        setCertificateTexts(
          nextDesign === SEMED_LIMOEIRO_DESIGN
            ? {
                system: DEFAULT_FORMATION_TEXT,
                [SEMED_LIMOEIRO_DESIGN]: normalizeSemedCertificateText(event.certificateText),
              }
            : {
                system: (event.certificateText || '').trim() || DEFAULT_FORMATION_TEXT,
                [SEMED_LIMOEIRO_DESIGN]: SEMED_OFFICIAL_TEXT,
              }
        );
        setYear(event.year || String(new Date().getFullYear()));
        setIssuedText(event.issuedText || '');
        setSignerRole(event.signerRole || 'Secretário Municipal de Educação');
        setVerifyUrl(event.verifyUrl || '');
        setTopics(event.topics?.length ? event.topics : DEFAULT_FORMATION_TOPICS);
        setParticipants(event.participants || []);
      })
      .catch(() => {
        if (!cancelled) {
          toast({
            title: 'Erro ao abrir formação',
            description: 'Não foi possível carregar os dados para edição.',
            variant: 'destructive',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingEvent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [allowCityDesign, initialEventId]);

  useEffect(() => {
    let cancelled = false;
    setUsersLoading(true);
    void FormationCertificatesApiService.searchSystemUsers()
      .then((users) => {
        if (!cancelled) setUserOptions(users);
      })
      .catch(() => {
        if (!cancelled) setUserOptions([]);
      })
      .finally(() => {
        if (!cancelled) setUsersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const staffUsers = useMemo(() => {
    const query = normalizeUserSearch(userSearch);
    return userOptions
      .filter((user) => STAFF_ROLES.has((user.role || '').toLowerCase()))
      .filter((user) => userMatchesSearch(user, query))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [userOptions, userSearch]);

  const visibleUserIds = staffUsers.map((user) => user.id);
  const allVisibleSelected =
    visibleUserIds.length > 0 && visibleUserIds.every((id) => selectedUserIds.includes(id));

  const payload = () => ({
    title,
    trainer,
    audience,
    subtitle: packFormationSubtitle({
      design: allowCityDesign ? design : 'system',
      subtitle,
      showIntro,
    }),
    certificateText:
      design === SEMED_LIMOEIRO_DESIGN
        ? normalizeSemedCertificateText(certificateTexts[SEMED_LIMOEIRO_DESIGN])
        : certificateTexts.system.trim() || DEFAULT_FORMATION_TEXT,
    year,
    issuedText,
    signerRole,
    verifyUrl: verifyUrl || null,
    topics,
  });

  const ensureEvent = async () => {
    if (eventId) {
      const updated = await FormationCertificatesApiService.updateEvent(eventId, payload());
      return updated;
    }
    const created = await FormationCertificatesApiService.createEvent(payload());
    setEventId(created.id);
    return created;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const event = await ensureEvent();
      setEventId(event.id);
      if (event.participants) setParticipants(event.participants);
      toast({ title: 'Evento salvo', description: 'Dados da formação gravados com sucesso.' });
    } catch (error: any) {
      toast({
        title: 'Erro ao salvar',
        description: error?.response?.data?.erro || 'Não foi possível salvar o evento.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const refreshParticipants = async (id: string) => {
    const event = await FormationCertificatesApiService.getEvent(id);
    setParticipants(event.participants || []);
  };

  const handleAddManual = async () => {
    if (!manualName.trim()) {
      toast({ title: 'Informe o nome', variant: 'destructive' });
      return;
    }
    setBusy('manual');
    try {
      const event = await ensureEvent();
      await FormationCertificatesApiService.addParticipants(event.id, [
        { name: manualName.trim(), externalRef: manualRef.trim() || undefined },
      ]);
      await refreshParticipants(event.id);
      setManualName('');
      setManualRef('');
      toast({ title: 'Participante adicionado' });
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.erro || 'Não foi possível adicionar.',
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleImportSpreadsheet = async (file?: File) => {
    if (!file) return;
    setBusy('import');
    try {
      const imported = await parseFormationParticipantsFile(file);
      const existing = new Set(participants.map((item) => normalizeParticipantKey(item.name)));
      const fresh = imported.participants.filter(
        (item) => !existing.has(normalizeParticipantKey(item.name))
      );
      if (!fresh.length) {
        toast({
          title: 'Nenhum nome novo',
          description: 'Os participantes dessa planilha já estão na lista.',
        });
        return;
      }
      const event = await ensureEvent();
      const chunkSize = 100;
      for (let index = 0; index < fresh.length; index += chunkSize) {
        await FormationCertificatesApiService.addParticipants(
          event.id,
          fresh.slice(index, index + chunkSize).map((item) => ({
            name: item.name,
            ...(item.externalRef ? { externalRef: item.externalRef } : {}),
          }))
        );
      }
      await refreshParticipants(event.id);
      const skipped = imported.participants.length - fresh.length;
      toast({
        title: 'Planilha importada',
        description: `${fresh.length} participante(s) da ${imported.source}.${
          skipped > 0 ? ` ${skipped} já estavam na lista.` : ''
        }`,
      });
    } catch (error: any) {
      const parserMessage =
        !error?.response && typeof error?.message === 'string' ? error.message : '';
      toast({
        title: 'Erro na planilha',
        description: error?.response?.data?.erro || parserMessage || 'Falha ao importar a planilha.',
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const toggleVisibleUsers = () => {
    setSelectedUserIds((current) => {
      if (allVisibleSelected) {
        const visible = new Set(visibleUserIds);
        return current.filter((id) => !visible.has(id));
      }
      const merged = new Set(current);
      visibleUserIds.forEach((id) => merged.add(id));
      return [...merged];
    });
  };

  const handleAddUsers = async () => {
    if (!selectedUserIds.length) {
      toast({ title: 'Selecione usuários', variant: 'destructive' });
      return;
    }
    setBusy('users');
    try {
      const event = await ensureEvent();
      await FormationCertificatesApiService.addParticipantsFromUsers(event.id, selectedUserIds);
      await refreshParticipants(event.id);
      setSelectedUserIds([]);
      toast({ title: 'Usuários vinculados' });
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.erro || 'Não foi possível vincular usuários.',
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async (participantId: string) => {
    if (!eventId) return;
    try {
      await FormationCertificatesApiService.removeParticipant(eventId, participantId);
      await refreshParticipants(eventId);
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error?.response?.data?.erro || 'Não foi possível remover.',
        variant: 'destructive',
      });
    }
  };

  const handleIssueAndDownload = async (mode: 'one' | 'all') => {
    if (issueLockRef.current) return;
    if (!participants.length) {
      toast({ title: 'Sem participantes', variant: 'destructive' });
      return;
    }
    issueLockRef.current = true;
    setBusy(mode === 'one' ? 'pdf-one' : 'pdf-all');
    setBatchProgress(null);
    try {
      const event = await ensureEvent();
      const issued = await FormationCertificatesApiService.issue(event.id);
      const nextParticipants = issued.participants;
      setParticipants(nextParticipants);
      const full = await FormationCertificatesApiService.getEvent(event.id);
      if (mode === 'one') {
        const target =
          nextParticipants.find((item) => item.id === previewParticipantId) || nextParticipants[0];
        const { bodyOverflow } = await downloadFormationCertificatePdf(full, target);
        toast({
          title: 'Certificado emitido',
          description: bodyOverflow
            ? 'PDF baixado. O texto da frente está longo demais para a área disponível.'
            : 'PDF individual baixado.',
          variant: bodyOverflow ? 'destructive' : 'default',
        });
      } else {
        const result = await downloadFormationCertificatesBatch(
          full,
          nextParticipants,
          (current, total) => setBatchProgress(`Gerando ${current} de ${total}`)
        );
        if (result.downloaded !== result.total || result.missingNames.length) {
          const missingSuffix = result.missingNames.length
            ? ` Faltaram: ${result.missingNames.join(', ')}.`
            : '';
          toast({
            title: 'Lote incompleto',
            description: `${result.downloaded} de ${result.total} certificado(s) no ZIP.${missingSuffix}`,
            variant: 'destructive',
          });
        } else {
          toast({
            title: 'Lote baixado',
            description: `${result.downloaded} certificado(s) no ZIP.${
              result.bodyOverflow
                ? ' O texto da frente está longo demais para a área disponível.'
                : ''
            }`,
            variant: result.bodyOverflow ? 'destructive' : 'default',
          });
        }
      }
    } catch (error: any) {
      toast({
        title: 'Erro na emissão',
        description: error?.response?.data?.erro || 'Não foi possível emitir/baixar.',
        variant: 'destructive',
      });
    } finally {
      issueLockRef.current = false;
      setBusy(null);
      setBatchProgress(null);
    }
  };

  if (loadingEvent) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando formação...
        </CardContent>
      </Card>
    );
  }

  const isSemed = isSemedDesign;

  return (
    <div className="space-y-4">
      {allowCityDesign ? (
        <div className="grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => setDesign('system')}
            className={`rounded-lg border p-4 text-left transition ${
              design === 'system' ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'hover:border-blue-300'
            }`}
          >
            <p className="font-semibold">Modelo do sistema</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Frente e verso, com texto livre e lista de temáticas.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setDesign(SEMED_LIMOEIRO_DESIGN)}
            className={`rounded-lg border p-4 text-left transition ${
              isSemed ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'hover:border-blue-300'
            }`}
          >
            <p className="font-semibold">Modelo SEMED — Limoeiro de Anadia</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Arte oficial da formação continuada. Temporário: só os campos variáveis são editados.
            </p>
          </button>
        </div>
      ) : null}

    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>1. Dados da formação</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-2">
              <Label>{isSemed ? 'Nome interno do evento' : 'Título'}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Formador(a)</Label>
              <Input value={trainer} onChange={(e) => setTrainer(e.target.value)} />
            </div>
            {isSemed ? null : (
            <div className="space-y-2">
              <Label>Público-alvo</Label>
              <Input value={audience} onChange={(e) => setAudience(e.target.value)} />
            </div>
            )}
            {isSemed ? (
              <>
              <div className="sm:col-span-2 flex items-center gap-2">
                <Checkbox
                  id="semed-intro"
                  checked={showIntro}
                  onCheckedChange={(checked) => setShowIntro(checked === true)}
                />
                <Label htmlFor="semed-intro">Exibir “Certificamos que” acima do nome</Label>
              </div>
              <div className="sm:col-span-2 space-y-2">
                <Label>Subtítulo do verso</Label>
                <Input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="PARA PROFESSORES E FORMADORES"
                />
              </div>
              </>
            ) : (
            <div className="sm:col-span-2 space-y-2">
              <Label>Subtítulo do verso</Label>
              <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
            </div>
            )}
            <div className="sm:col-span-2 space-y-2">
              <Label>Texto da frente (use {'{publico}'}, {'{formador}'}, {'{ano}'})</Label>
              <Textarea
                rows={3}
                value={certificateText}
                onChange={(e) => setActiveCertificateText(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Ano</Label>
              <Input value={year} onChange={(e) => setYear(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Data de emissão (texto)</Label>
              <Input value={issuedText} onChange={(e) => setIssuedText(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cargo da assinatura</Label>
              <Input value={signerRole} onChange={(e) => setSignerRole(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>URL de validação (QR)</Label>
              <Input
                value={verifyUrl}
                onChange={(e) => setVerifyUrl(e.target.value)}
                placeholder="https://.../certificates/formation/validate/"
              />
            </div>
            <div className="sm:col-span-2">
              <Button onClick={() => void handleSave()} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar dados
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Temáticas e cargas horárias</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isSemed ? (
              <p className="text-sm text-muted-foreground">
                No modelo da cidade, a soma das temáticas aparece na frente e a lista completa vai no verso.
              </p>
            ) : null}
            {topics.map((topic, index) => (
              <div key={index} className="grid grid-cols-[1fr_90px_40px] items-center gap-2">
                <Input
                  value={topic.text}
                  onChange={(e) => {
                    const next = [...topics];
                    next[index] = { ...next[index], text: e.target.value };
                    setTopics(next);
                  }}
                />
                <Input
                  type="number"
                  min={0}
                  value={topic.hours}
                  onChange={(e) => {
                    const next = [...topics];
                    next[index] = { ...next[index], hours: Number(e.target.value || 0) };
                    setTopics(next);
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setTopics(topics.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              onClick={() => setTopics([...topics, { text: '', hours: 2 }])}
            >
              <Plus className="mr-2 h-4 w-4" />
              Adicionar encontro
            </Button>
            <p className="text-sm font-medium">
              Carga horária total:{' '}
              {topics.reduce((sum, topic) => sum + Number(topic.hours || 0), 0)} horas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              3. Participantes (híbrido)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Nome do certificando"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
              <Input
                placeholder="Matrícula (opcional)"
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void handleAddManual()} disabled={busy === 'manual'}>
                Adicionar participante
              </Button>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
                {busy === 'import' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Importar planilha
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="sr-only"
                  disabled={busy === 'import'}
                  onChange={(e) => {
                    void handleImportSpreadsheet(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadFormationParticipantsXlsxTemplate()}
              >
                <Download className="mr-2 h-4 w-4" />
                Modelo Excel
              </Button>
              <Button type="button" variant="outline" onClick={downloadFormationParticipantsCsvTemplate}>
                <Download className="mr-2 h-4 w-4" />
                Modelo CSV
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              O modelo usa as colunas nome e matrícula. Substitua as linhas de exemplo. Também
              aceitamos uma lista de nomes, como a aba de chamada, e a coluna Professor de
              relatórios da escola.
            </p>

            <div className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Equipe da escola</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleVisibleUsers}
                  disabled={!staffUsers.length}
                >
                  {allVisibleSelected ? 'Desmarcar todos' : `Marcar todos (${staffUsers.length})`}
                </Button>
              </div>
              <Input
                placeholder="Pesquisar por nome ou e-mail"
                value={userSearch}
                autoComplete="off"
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                {usersLoading
                  ? 'Carregando a equipe para pesquisar...'
                  : userSearch.trim()
                    ? `${staffUsers.length} resultado(s) para “${userSearch.trim()}”.`
                    : 'Digite o nome. Cada palavra é pesquisada, mesmo com sobrenome no meio.'}
              </p>
              <div className="max-h-40 space-y-1 overflow-auto text-sm">
                {usersLoading ? (
                  <p className="px-2 py-1 text-muted-foreground">Carregando usuários...</p>
                ) : null}
                {!usersLoading && staffUsers.length === 0 ? (
                  <p className="px-2 py-1 text-muted-foreground">Nenhum usuário encontrado.</p>
                ) : null}
                {staffUsers.map((user) => {
                  const checked = selectedUserIds.includes(user.id);
                  return (
                    <label key={user.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-muted">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedUserIds((current) =>
                            checked
                              ? current.filter((id) => id !== user.id)
                              : [...current, user.id]
                          )
                        }
                      />
                      <span>{user.name}</span>
                    </label>
                  );
                })}
              </div>
              <Button variant="outline" onClick={() => void handleAddUsers()} disabled={busy === 'users'}>
                Vincular selecionados
                {selectedUserIds.length > 0 ? ` (${selectedUserIds.length})` : ''}
              </Button>
            </div>

            <div className="overflow-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-2">Participante</th>
                    <th>Identificador</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {participants.map((participant) => (
                    <tr key={participant.id} className="border-b">
                      <td className="py-2">{participant.name}</td>
                      <td>{participant.externalRef || participant.userId || '—'}</td>
                      <td className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleRemove(participant.id)}
                          disabled={!!participant.issuedAt}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>4. Pré-visualização e emissão</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => void handleIssueAndDownload('one')}
                disabled={!!busy || !participants.length}
              >
                {busy === 'pdf-one' ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                PDF individual
              </Button>
              <Button
                onClick={() => void handleIssueAndDownload('all')}
                disabled={!!busy || !participants.length}
              >
                {busy === 'pdf-all' ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Download className="mr-2 h-4 w-4" />
                )}
                {busy === 'pdf-all' && batchProgress ? batchProgress : 'Emitir e baixar lote'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {busy === 'pdf-all' && batchProgress ? (
              <p className="text-sm text-muted-foreground">{batchProgress}</p>
            ) : null}
            {participants.length > 0 ? (
              <div className="space-y-2">
                <Label>Participante na prévia</Label>
                <select
                  className="w-full rounded-md border px-3 py-2 text-sm"
                  value={previewParticipantId}
                  onChange={(e) => setPreviewParticipantId(e.target.value)}
                >
                  {participants.map((participant) => (
                    <option key={participant.id} value={participant.id}>
                      {participant.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            {isSemed ? (
              <SemedLimoeiroCertificate event={draftEvent} participant={previewParticipant} />
            ) : (
              <FormationCertificatePreview event={draftEvent} participant={previewParticipant} />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
    </div>
  );
}
