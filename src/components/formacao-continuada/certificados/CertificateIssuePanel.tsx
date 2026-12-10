import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  Loader2,
  Search,
  Send,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { obterRelatorioProfissionais } from '@/services/formacaoContinuadaService';
import {
  FormacaoCertificadosApi,
  extractCertificateConflict,
  formacaoCertificadosApiError,
  triggerBlobDownload,
} from '@/services/formacaoCertificadosService';
import type { RelatorioProfissionalItem } from '@/types/formacao-continuada';
import type {
  BatchIssueResult,
  FormationCertificateState,
} from '@/types/formacao-certificados';

interface CertificateIssuePanelProps {
  formationId: string;
  certificateState: FormationCertificateState | null;
  onIssued?: () => void;
}

const MAX_BATCH_USERS = 500;

export function CertificateIssuePanel({
  formationId,
  certificateState,
  onIssued,
}: CertificateIssuePanelProps) {
  const { toast } = useToast();
  const [items, setItems] = useState<RelatorioProfissionalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [issuingUserId, setIssuingUserId] = useState<string | null>(null);
  const [batchIssuing, setBatchIssuing] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [batchResult, setBatchResult] = useState<BatchIssueResult | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);

  const loadEligible = useCallback(async () => {
    setLoading(true);
    try {
      const response = await obterRelatorioProfissionais(formationId, {
        situation: 'apto',
      });
      setItems(response.items || []);
      setSelectedIds(new Set());
    } catch (error) {
      setItems([]);
      toast({
        title: 'Erro ao carregar aptos',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível carregar os profissionais aptos.',
        ),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [formationId, toast]);

  useEffect(() => {
    setBatchResult(null);
    void loadEligible();
  }, [loadEligible]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        item.schoolNames.some((s) => s.toLowerCase().includes(q)),
    );
  }, [items, search]);

  const toggleOne = (userId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const selectAllFiltered = () => {
    const ids = filtered.slice(0, MAX_BATCH_USERS).map((item) => item.userId);
    setSelectedIds(new Set(ids));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handlePreview = async () => {
    setPreviewing(true);
    try {
      const blob = await FormacaoCertificadosApi.previewPdf(formationId);
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl(URL.createObjectURL(blob));
    } catch (error) {
      toast({
        title: 'Erro na pré-visualização',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível gerar a prévia em PDF.',
        ),
        variant: 'destructive',
      });
    } finally {
      setPreviewing(false);
    }
  };

  const handleIssueOne = async (person: RelatorioProfissionalItem) => {
    setIssuingUserId(person.userId);
    try {
      const cert = await FormacaoCertificadosApi.issueIndividual(formationId, person.userId);
      toast({
        title: 'Certificado emitido',
        description: `Código ${cert.code} gerado para ${cert.participantName}.`,
      });
      const { blob, filename } = await FormacaoCertificadosApi.downloadCertificatePdf(
        cert.id,
        `certificado_${cert.code}.pdf`,
      );
      triggerBlobDownload(blob, filename);
      onIssued?.();
    } catch (error) {
      const conflict = extractCertificateConflict(error);
      if (conflict) {
        const extra = [
          conflict.missingFile
            ? `Falta arquivo: ${conflict.missingFile === 'front' ? 'Frente' : 'Verso'}.`
            : null,
          conflict.missingFields?.front?.length
            ? `Falta posicionar na frente: ${conflict.missingFields.front.join(', ')}.`
            : null,
          conflict.situationLabel ? `Situação: ${conflict.situationLabel}.` : null,
          conflict.code ? `Código existente: ${conflict.code}.` : null,
        ]
          .filter(Boolean)
          .join(' ');
        toast({
          title: 'Não foi possível emitir',
          description: extra ? `${conflict.erro} ${extra}` : conflict.erro,
          variant: 'destructive',
        });
      } else {
        toast({
          title: 'Erro ao emitir certificado',
          description: await formacaoCertificadosApiError(
            error,
            'Não foi possível emitir o certificado.',
          ),
          variant: 'destructive',
        });
      }
    } finally {
      setIssuingUserId(null);
    }
  };

  const handleIssueBatch = async () => {
    const userIds = Array.from(selectedIds);
    if (!userIds.length) return;
    if (userIds.length > MAX_BATCH_USERS) {
      toast({
        title: 'Limite excedido',
        description: `Selecione no máximo ${MAX_BATCH_USERS} profissionais por lote.`,
        variant: 'destructive',
      });
      return;
    }
    setBatchIssuing(true);
    try {
      const result = await FormacaoCertificadosApi.issueBatch(formationId, userIds);
      setBatchResult(result);
      toast({
        title: 'Emissão em lote concluída',
        description: `${result.issuedCount} emitido(s), ${result.skippedCount} ignorado(s).`,
      });
      if (result.issuedCount > 0) onIssued?.();
    } catch (error) {
      toast({
        title: 'Erro na emissão em lote',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível concluir a emissão em lote.',
        ),
        variant: 'destructive',
      });
    } finally {
      setBatchIssuing(false);
    }
  };

  const handleDownloadBatchZip = async () => {
    if (!batchResult?.issued.length) return;
    setDownloadingZip(true);
    try {
      const ids = batchResult.issued.map((c) => c.id);
      const { blob, filename } = await FormacaoCertificadosApi.downloadArchiveZip(ids);
      triggerBlobDownload(blob, filename);
    } catch (error) {
      toast({
        title: 'Erro ao baixar ZIP',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível baixar o arquivo ZIP dos certificados.',
        ),
        variant: 'destructive',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const notReady = certificateState != null && !certificateState.readiness?.ready;

  return (
    <div className="space-y-4">
      {notReady ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            O modelo ainda não está pronto para emissão. Configure o arquivo da frente e posicione o
            campo <strong>participante.nome</strong> na aba Modelo.
          </span>
        </div>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Profissionais aptos</CardTitle>
            <CardDescription>
              Selecione para emitir em lote ou emita individualmente.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handlePreview()}
              disabled={previewing}
            >
              {previewing ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="mr-1.5 h-3.5 w-3.5" />
              )}
              Pré-visualizar PDF
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleIssueBatch()}
              disabled={batchIssuing || selectedIds.size === 0 || notReady}
            >
              {batchIssuing ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="mr-1.5 h-3.5 w-3.5" />
              )}
              Emitir selecionados ({selectedIds.size})
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar profissional apto..."
                className="pl-8"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={selectAllFiltered}
                disabled={filtered.length === 0}
              >
                Selecionar todos
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={clearSelection}
                disabled={selectedIds.size === 0}
              >
                Selecionar nenhum
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Carregando profissionais aptos...
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              Nenhum profissional apto encontrado para esta formação.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="w-10 px-3 py-2.5" />
                    <th className="px-3 py-2.5">Profissional</th>
                    <th className="px-3 py-2.5">Carga horária</th>
                    <th className="px-3 py-2.5">Frequência</th>
                    <th className="px-3 py-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((person) => {
                    const checked = selectedIds.has(person.userId);
                    const busy = issuingUserId === person.userId;
                    return (
                      <tr key={person.userId} className="border-b last:border-b-0">
                        <td className="px-3 py-2.5">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleOne(person.userId)}
                            aria-label={`Selecionar ${person.name}`}
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{person.name}</p>
                          {person.schoolNames.length ? (
                            <p className="text-xs text-muted-foreground">
                              {person.schoolNames.join(', ')}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          {person.completedWorkloadFormatted} / {person.expectedWorkloadFormatted}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="secondary">
                            {person.attendancePercent != null
                              ? `${person.attendancePercent.toFixed(0)}%`
                              : '—'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy || notReady}
                            onClick={() => void handleIssueOne(person)}
                          >
                            {busy ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Emitir PDF
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {batchResult ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <div>
                <CardTitle className="text-base">Resultado do lote</CardTitle>
                <CardDescription>
                  {batchResult.issuedCount} emitido(s) · {batchResult.skippedCount} ignorado(s)
                </CardDescription>
              </div>
            </div>
            {batchResult.issued.length > 0 ? (
              <Button
                type="button"
                size="sm"
                onClick={() => void handleDownloadBatchZip()}
                disabled={downloadingZip}
              >
                {downloadingZip ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileArchive className="mr-1.5 h-3.5 w-3.5" />
                )}
                Baixar ZIP ({batchResult.issued.length})
              </Button>
            ) : null}
          </CardHeader>
          {batchResult.skipped.length > 0 ? (
            <CardContent className="space-y-2 text-xs">
              <p className="font-medium text-muted-foreground">Ignorados:</p>
              <ul className="space-y-1">
                {batchResult.skipped.map((item) => (
                  <li
                    key={`${item.userId}-${item.reason}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2"
                  >
                    <span className="font-medium">{item.name || item.userId}</span>
                    <span className="text-muted-foreground">
                      {item.message}
                      {item.code ? ` (${item.code})` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          ) : null}
        </Card>
      ) : null}

      <Dialog
        open={Boolean(previewPdfUrl)}
        onOpenChange={(open) => {
          if (!open && previewPdfUrl) {
            URL.revokeObjectURL(previewPdfUrl);
            setPreviewPdfUrl(null);
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Pré-visualização do certificado</DialogTitle>
          </DialogHeader>
          {previewPdfUrl ? (
            <iframe
              src={previewPdfUrl}
              title="Pré-visualização do certificado"
              className="h-[72vh] w-full rounded-md border"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
