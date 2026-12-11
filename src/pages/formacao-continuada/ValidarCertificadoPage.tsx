import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Award, Ban, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormacaoCertificadosApi } from '@/services/formacaoCertificadosService';
import type { CertificateValidationResult } from '@/types/formacao-certificados';

function formatDate(iso?: string | null): string {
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

export default function ValidarCertificadoPage() {
  const { code = '' } = useParams<{ code: string }>();
  const [searchParams] = useSearchParams();
  const cityId = searchParams.get('city_id') || searchParams.get('cityId');

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<CertificateValidationResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!code.trim()) {
      setResult({ valid: false, erro: 'Código de validação não informado.' });
      setLoading(false);
      return;
    }
    setLoading(true);
    FormacaoCertificadosApi.validatePublic(code.trim(), cityId)
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch(() => {
        if (!cancelled) {
          setResult({
            valid: false,
            erro: 'Não foi possível consultar a validação do certificado.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, cityId]);

  const isRevoked = result?.status === 'revoked';
  const isValid = Boolean(result?.valid) && !isRevoked;

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-xl">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Award className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl">Validação de Certificado</CardTitle>
          <CardDescription>
            Código consultado: <span className="font-mono font-medium">{code || '—'}</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando autenticidade...
            </div>
          ) : isValid && result ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="font-medium">Certificado autêntico e válido.</span>
              </div>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Profissional</dt>
                  <dd className="font-medium">{result.participantName || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Formação</dt>
                  <dd className="font-medium">{result.formationTitle || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Instituição</dt>
                  <dd>{result.institution || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Carga horária</dt>
                  <dd>{result.workloadFormatted || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Município</dt>
                  <dd>{result.municipality || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Emitido em</dt>
                  <dd>{formatDate(result.issuedAt)}</dd>
                </div>
              </dl>
            </div>
          ) : isRevoked && result ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                <Ban className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-medium">Certificado revogado</p>
                  <p className="text-xs">Revogado em {formatDate(result.revokedAt)}</p>
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Profissional</span>
                  <span className="font-medium">{result.participantName || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Formação</span>
                  <span className="font-medium">{result.formationTitle || '—'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant="destructive">Revogado</Badge>
                </div>
                {result.revocationReason ? (
                  <div className="rounded-md border bg-muted/40 p-3 text-xs">
                    <p className="font-medium text-muted-foreground">Justificativa:</p>
                    <p className="mt-1">{result.revocationReason}</p>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
              <XCircle className="h-5 w-5 shrink-0" />
              <span>{result?.erro || 'Certificado não encontrado para este código.'}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
