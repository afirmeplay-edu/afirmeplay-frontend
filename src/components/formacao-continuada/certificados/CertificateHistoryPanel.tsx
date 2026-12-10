import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  FileArchive,
  Loader2,
  Search,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import {
  FormacaoCertificadosApi,
  extractCertificateConflict,
  formacaoCertificadosApiError,
  triggerBlobDownload,
} from '@/services/formacaoCertificadosService';
import type {
  CertificateHistoryStatusFilter,
  IssuedCertificate,
} from '@/types/formacao-certificados';

const PAGE_LIMIT = 20;

interface CertificateHistoryPanelProps {
  formationId?: string | null;
  refreshKey?: number;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CertificateHistoryPanel({
  formationId,
  refreshKey = 0,
}: CertificateHistoryPanelProps) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [scope, setScope] = useState<'current' | 'all'>(formationId ? 'current' : 'all');
  const [status, setStatus] = useState<CertificateHistoryStatusFilter>('all');
  const [offset, setOffset] = useState(0);
  const [rows, setRows] = useState<IssuedCertificate[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<IssuedCertificate | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!formationId && scope === 'current') setScope('all');
  }, [formationId, scope]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const response = await FormacaoCertificadosApi.listHistory({
        search: debouncedSearch,
        formationId: scope === 'current' && formationId ? formationId : undefined,
        status,
        limit: PAGE_LIMIT,
        offset,
      });
      setRows(response.data || []);
      setTotal(response.total ?? 0);
      setSelectedIds(new Set());
    } catch (error) {
      setRows([]);
      setTotal(0);
      toast({
        title: 'Erro ao carregar histórico',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível consultar o histórico de certificados.',
        ),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, formationId, offset, scope, status, toast]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, refreshKey]);

  const handleDownloadPdf = async (cert: IssuedCertificate) => {
    setDownloadingId(cert.id);
    try {
      const { blob, filename } = await FormacaoCertificadosApi.downloadCertificatePdf(
        cert.id,
        `certificado_${cert.code}.pdf`,
      );
      triggerBlobDownload(blob, filename);
    } catch (error) {
      toast({
        title: 'Erro ao baixar PDF',
        description: await formacaoCertificadosApiError(error, 'Não foi possível baixar o PDF.'),
        variant: 'destructive',
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadSelectedZip = async () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setDownloadingZip(true);
    try {
      const { blob, filename } = await FormacaoCertificadosApi.downloadArchiveZip(ids);
      triggerBlobDownload(blob, filename);
    } catch (error) {
      toast({
        title: 'Erro ao baixar ZIP',
        description: await formacaoCertificadosApiError(error, 'Não foi possível gerar o ZIP.'),
        variant: 'destructive',
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    const reason = revokeReason.trim();
    if (reason.length < 10 || reason.length > 1000) {
      toast({
        title: 'Justificativa inválida',
        description: 'A justificativa deve ter entre 10 e 1000 caracteres.',
        variant: 'destructive',
      });
      return;
    }
    setRevoking(true);
    try {
      const updated = await FormacaoCertificadosApi.revoke(revokeTarget.id, reason);
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setRevokeTarget(null);
      setRevokeReason('');
      toast({
        title: 'Certificado revogado',
        description: `Código ${updated.code} revogado definitivamente.`,
      });
    } catch (error) {
      const conflict = extractCertificateConflict(error);
      if (conflict?.status === 'revoked') {
        toast({
          title: 'Já revogado',
          description: conflict.erro || 'Este certificado já foi revogado.',
        });
        setRevokeTarget(null);
        setRevokeReason('');
        void loadHistory();
      } else {
        toast({
          title: 'Erro ao revogar',
          description: await formacaoCertificadosApiError(
            error,
            'Não foi possível revogar o certificado.',
          ),
          variant: 'destructive',
        });
      }
    } finally {
      setRevoking(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_LIMIT < total;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-lg">Histórico de emissão</CardTitle>
          <CardDescription>
            Consulte por profissional, formação ou código de validação, baixe PDFs ou revogue.
          </CardDescription>
        </div>
        {selectedIds.size > 0 ? (
          <Button
            type="button"
            size="sm"
            onClick={() => void handleDownloadSelectedZip()}
            disabled={downloadingZip}
          >
            {downloadingZip ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileArchive className="mr-1.5 h-3.5 w-3.5" />
            )}
            Baixar ZIP ({selectedIds.size})
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_160px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, formação ou código..."
              className="pl-8"
            />
          </div>
          <Select
            value={scope}
            onValueChange={(value) => {
              setScope(value as 'current' | 'all');
              setOffset(0);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {formationId ? <SelectItem value="current">Formação selecionada</SelectItem> : null}
              <SelectItem value="all">Todas as formações</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as CertificateHistoryStatusFilter);
              setOffset(0);
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="issued">Emitidos</SelectItem>
              <SelectItem value="revoked">Revogados</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Carregando histórico...
          </div>
        ) : rows.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">
            Nenhum certificado encontrado com os filtros informados.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="w-10 px-3 py-2.5" />
                  <th className="px-3 py-2.5">Profissional</th>
                  <th className="px-3 py-2.5">Formação</th>
                  <th className="px-3 py-2.5">Código</th>
                  <th className="px-3 py-2.5">Emitido em</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((cert) => {
                  const isRevoked = cert.status === 'revoked';
                  return (
                    <tr key={cert.id} className="border-b last:border-b-0">
                      <td className="px-3 py-2.5">
                        <Checkbox
                          checked={selectedIds.has(cert.id)}
                          onCheckedChange={() => toggleSelect(cert.id)}
                          aria-label={`Selecionar certificado ${cert.code}`}
                        />
                      </td>
                      <td className="px-3 py-2.5 font-medium">{cert.participantName}</td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">
                        {cert.formationTitle}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{cert.code}</td>
                      <td className="px-3 py-2.5 text-xs">{formatDateTime(cert.issuedAt)}</td>
                      <td className="px-3 py-2.5">
                        {isRevoked ? (
                          <div className="space-y-0.5">
                            <Badge variant="destructive">Revogado</Badge>
                            {cert.revocationReason ? (
                              <p
                                className="max-w-[200px] truncate text-[11px] text-muted-foreground"
                                title={cert.revocationReason}
                              >
                                {cert.revocationReason}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <Badge variant="secondary">Emitido</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={downloadingId === cert.id}
                            onClick={() => void handleDownloadPdf(cert)}
                          >
                            {downloadingId === cert.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          {!isRevoked ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              onClick={() => {
                                setRevokeTarget(cert);
                                setRevokeReason('');
                              }}
                            >
                              <Ban className="mr-1 h-3.5 w-3.5" />
                              Revogar
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {total > PAGE_LIMIT ? (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Mostrando {offset + 1}–{Math.min(offset + PAGE_LIMIT, total)} de {total}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!hasPrev}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
              >
                <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                Anterior
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!hasNext}
                onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
              >
                Próxima
                <ChevronRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>

      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
            setRevokeReason('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revogar certificado</DialogTitle>
            <DialogDescription>
              A revogação é definitiva. O certificado{' '}
              <span className="font-mono font-medium">{revokeTarget?.code}</span> de{' '}
              <strong>{revokeTarget?.participantName}</strong> passará a constar como revogado na
              validação pública.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="revoke-reason">Justificativa obrigatória (10 a 1000 caracteres)</Label>
            <Textarea
              id="revoke-reason"
              rows={4}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Informe o motivo da revogação..."
              maxLength={1000}
            />
            <p className="text-right text-xs text-muted-foreground">
              {revokeReason.trim().length}/1000 caracteres
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRevokeTarget(null);
                setRevokeReason('');
              }}
              disabled={revoking}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmRevoke()}
              disabled={revoking || revokeReason.trim().length < 10}
            >
              {revoking ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Confirmar revogação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
