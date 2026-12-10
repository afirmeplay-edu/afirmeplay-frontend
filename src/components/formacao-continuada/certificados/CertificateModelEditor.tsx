import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  QrCode,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { CoverCanvas } from '@/components/evaluations/cover/CoverCanvas';
import { useToast } from '@/hooks/use-toast';
import {
  FormacaoCertificadosApi,
  formacaoCertificadosApiError,
} from '@/services/formacaoCertificadosService';
import {
  COVER_ALLOWED_FONTS,
  COVER_MAX_FONT_SIZE_PT,
  COVER_MIN_FONT_SIZE_PT,
  type CoverCatalogField,
  type CoverField,
  type CoverFieldAlign,
  type CoverFieldOverflow,
  type CoverFieldValign,
} from '@/types/cover-template';
import type {
  CertificateCatalogItem,
  CertificateFieldPosition,
  CertificateFileInfo,
  CertificateSide,
  FormationCertificateState,
} from '@/types/formacao-certificados';

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_FIELDS_PER_SIDE = 40;
const ACCEPTED_ATTR = 'application/pdf,image/png,image/jpeg,image/webp';
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const DEFAULT_A4_LANDSCAPE_W_PT = 841.89;
const DEFAULT_A4_LANDSCAPE_H_PT = 595.28;

const DEFAULT_TEXT_FIELD: Omit<CoverField, 'id' | 'key'> = {
  page: 1,
  x_norm: 0.12,
  y_norm_from_top: 0.42,
  w_norm: 0.76,
  h_norm: 0.08,
  font_name: 'Helvetica',
  font_size_pt: 22,
  align: 'center',
  valign: 'middle',
  color: '#1A1A1A',
  uppercase: false,
  overflow: 'ellipsis',
  max_chars: null,
};

const DEFAULT_QR_FIELD: Omit<CoverField, 'id' | 'key'> = {
  page: 1,
  x_norm: 0.84,
  y_norm_from_top: 0.8,
  w_norm: 0.11,
  h_norm: 0.16,
  font_name: 'Helvetica',
  font_size_pt: 10,
  align: 'center',
  valign: 'middle',
  color: '#1A1A1A',
  uppercase: false,
  overflow: 'clip',
  max_chars: null,
};

function toCoverField(field: CertificateFieldPosition, index: number): CoverField {
  const isQr = field.key === 'validacao.qr';
  const base = isQr ? DEFAULT_QR_FIELD : DEFAULT_TEXT_FIELD;
  return {
    id: `${field.key}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    key: field.key,
    page: 1,
    x_norm: field.x_norm,
    y_norm_from_top: field.y_norm_from_top,
    w_norm: field.w_norm,
    h_norm: field.h_norm,
    font_name: field.font_name || base.font_name,
    font_size_pt: field.font_size_pt ?? base.font_size_pt,
    align: field.align || base.align,
    valign: field.valign || base.valign,
    overflow: field.overflow || base.overflow,
    max_chars: field.max_chars ?? null,
    color: field.color || base.color,
    uppercase: Boolean(field.uppercase),
  };
}

function toApiField(field: CoverField, isQr: boolean): CertificateFieldPosition {
  if (isQr) {
    return {
      key: field.key,
      x_norm: Number(field.x_norm.toFixed(4)),
      y_norm_from_top: Number(field.y_norm_from_top.toFixed(4)),
      w_norm: Number(field.w_norm.toFixed(4)),
      h_norm: Number(field.h_norm.toFixed(4)),
    };
  }
  const color = /^#[0-9A-Fa-f]{6}$/.test(field.color || '') ? field.color : '#1A1A1A';
  const fontSize = Math.min(
    COVER_MAX_FONT_SIZE_PT,
    Math.max(COVER_MIN_FONT_SIZE_PT, Number(field.font_size_pt) || 16),
  );
  return {
    key: field.key,
    x_norm: Number(field.x_norm.toFixed(4)),
    y_norm_from_top: Number(field.y_norm_from_top.toFixed(4)),
    w_norm: Number(field.w_norm.toFixed(4)),
    h_norm: Number(field.h_norm.toFixed(4)),
    font_name: field.font_name || 'Helvetica',
    font_size_pt: fontSize,
    align: field.align || 'center',
    valign: field.valign || 'middle',
    overflow: field.overflow || 'ellipsis',
    max_chars: field.max_chars && field.max_chars > 0 ? field.max_chars : null,
    color,
    uppercase: Boolean(field.uppercase),
  };
}

function pageDimensions(file: CertificateFileInfo | null): { w: number; h: number } {
  if (file?.pageWidthPt && file?.pageHeightPt) {
    return { w: file.pageWidthPt, h: file.pageHeightPt };
  }
  if (file?.imageWidthPx && file?.imageHeightPx) {
    return { w: file.imageWidthPx, h: file.imageHeightPx };
  }
  return { w: DEFAULT_A4_LANDSCAPE_W_PT, h: DEFAULT_A4_LANDSCAPE_H_PT };
}

interface CertificateModelEditorProps {
  formationId: string;
  onStateChange?: (state: FormationCertificateState | null) => void;
}

export function CertificateModelEditor({
  formationId,
  onStateChange,
}: CertificateModelEditorProps) {
  const { toast } = useToast();
  const [catalog, setCatalog] = useState<CertificateCatalogItem[]>([]);
  const [certState, setCertState] = useState<FormationCertificateState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSide, setActiveSide] = useState<CertificateSide>('front');
  const [fieldsBySide, setFieldsBySide] = useState<Record<CertificateSide, CoverField[]>>({
    front: [],
    back: [],
  });
  const [dirtySides, setDirtySides] = useState<Record<CertificateSide, boolean>>({
    front: false,
    back: false,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadingSide, setUploadingSide] = useState<CertificateSide | null>(null);
  const [removingSide, setRemovingSide] = useState<CertificateSide | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);

  const [bgUrls, setBgUrls] = useState<Record<CertificateSide, string | null>>({
    front: null,
    back: null,
  });
  const bgUrlsRef = useRef<Record<CertificateSide, string | null>>({ front: null, back: null });
  const bgLoadSeq = useRef<Record<CertificateSide, number>>({ front: 0, back: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const revokeBgUrl = useCallback((side: CertificateSide) => {
    const current = bgUrlsRef.current[side];
    if (current) {
      URL.revokeObjectURL(current);
      bgUrlsRef.current[side] = null;
    }
  }, []);

  const loadSideBackground = useCallback(
    async (fId: string, side: CertificateSide, file: CertificateFileInfo | null) => {
      const seq = ++bgLoadSeq.current[side];
      revokeBgUrl(side);
      if (!file || file.sourceKind === 'pdf') {
        setBgUrls((prev) => ({ ...prev, [side]: null }));
        return;
      }
      try {
        const { blob } = await FormacaoCertificadosApi.getFileContentBlob(fId, side);
        if (bgLoadSeq.current[side] !== seq) return;
        const url = URL.createObjectURL(blob);
        if (bgLoadSeq.current[side] !== seq) {
          URL.revokeObjectURL(url);
          return;
        }
        bgUrlsRef.current[side] = url;
        setBgUrls((prev) => ({ ...prev, [side]: url }));
      } catch {
        if (bgLoadSeq.current[side] !== seq) return;
        setBgUrls((prev) => ({ ...prev, [side]: null }));
      }
    },
    [revokeBgUrl],
  );

  const applyServerState = useCallback(
    (next: FormationCertificateState, syncFields = true) => {
      const front = next?.sides?.front;
      const back = next?.sides?.back;
      setCertState(next?.sides ? next : null);
      onStateChange?.(next?.sides ? next : null);
      if (syncFields) {
        setFieldsBySide({
          front: (front?.fields || []).map(toCoverField),
          back: (back?.fields || []).map(toCoverField),
        });
        setDirtySides({ front: false, back: false });
      }
      void loadSideBackground(formationId, 'front', front?.file ?? null);
      void loadSideBackground(formationId, 'back', back?.file ?? null);
    },
    [formationId, loadSideBackground, onStateChange],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSelectedId(null);
    Promise.all([
      FormacaoCertificadosApi.getCatalog(),
      FormacaoCertificadosApi.getState(formationId),
    ])
      .then(([catalogData, stateData]) => {
        if (cancelled) return;
        setCatalog(catalogData);
        applyServerState(stateData, true);
      })
      .catch(async (error) => {
        if (cancelled) return;
        toast({
          title: 'Erro ao carregar modelo',
          description: await formacaoCertificadosApiError(
            error,
            'Não foi possível carregar o estado do certificado.',
          ),
          variant: 'destructive',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      revokeBgUrl('front');
      revokeBgUrl('back');
    };
  }, [formationId, applyServerState, revokeBgUrl, toast]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
    };
  }, [previewPdfUrl]);

  const activeFile = certState?.sides?.[activeSide]?.file ?? null;
  const activeFields = fieldsBySide[activeSide];
  const selectedField = useMemo(
    () => activeFields.find((f) => f.id === selectedId) ?? null,
    [activeFields, selectedId],
  );

  const catalogByKey = useMemo(() => {
    const map = new Map<string, CertificateCatalogItem>();
    catalog.forEach((item) => map.set(item.key, item));
    return map;
  }, [catalog]);

  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, CertificateCatalogItem[]>();
    catalog.forEach((item) => {
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    });
    return Array.from(groups.entries());
  }, [catalog]);

  const canvasCatalogFields: CoverCatalogField[] = useMemo(
    () => catalog.map((c) => ({ key: c.key, label: c.label, group: c.group })),
    [catalog],
  );

  const sampleValues = useMemo(() => {
    const map: Record<string, string> = {};
    catalog.forEach((item) => {
      map[item.key] = item.kind === 'qr' ? '[QR CODE]' : item.sample || item.label;
    });
    return map;
  }, [catalog]);

  const isSelectedQr =
    selectedField != null &&
    (selectedField.key === 'validacao.qr' || catalogByKey.get(selectedField.key)?.kind === 'qr');

  const handleUploadFile = async (file?: File) => {
    if (!file) return;
    if (!ACCEPTED_MIME_TYPES.has(file.type) || file.size > MAX_FILE_BYTES) {
      toast({
        title: 'Arquivo inválido',
        description: 'Envie PDF de uma página, PNG, JPG ou WebP de até 8 MB.',
        variant: 'destructive',
      });
      return;
    }
    setUploadingSide(activeSide);
    try {
      const next = await FormacaoCertificadosApi.uploadFile(formationId, activeSide, file);
      applyServerState(next, true);
      setSelectedId(null);
      toast({
        title: 'Arquivo enviado',
        description: `Modelo do lado ${activeSide === 'front' ? 'frente' : 'verso'} salvo. As posições deste lado foram reiniciadas.`,
      });
    } catch (error) {
      toast({
        title: 'Erro ao enviar arquivo',
        description: await formacaoCertificadosApiError(
          error,
          'Não foi possível enviar o arquivo do certificado.',
        ),
        variant: 'destructive',
      });
    } finally {
      setUploadingSide(null);
    }
  };

  const handleRemoveFile = async () => {
    if (!activeFile || !certState?.sides) return;
    const side = activeSide;
    const previousFile = activeFile;
    const previousFields = fieldsBySide[side];
    setRemovingSide(side);
    bgLoadSeq.current[side] += 1;
    revokeBgUrl(side);
    setBgUrls((prev) => ({ ...prev, [side]: null }));
    setFieldsBySide((prev) => ({ ...prev, [side]: [] }));
    setDirtySides((prev) => ({ ...prev, [side]: false }));
    setSelectedId(null);
    const optimistic: FormationCertificateState = {
      ...certState,
      sides: {
        ...certState.sides,
        [side]: { file: null, fields: [] },
      },
    };
    setCertState(optimistic);
    onStateChange?.(optimistic);
    try {
      const next = await FormacaoCertificadosApi.removeFile(formationId, side);
      applyServerState(next, true);
      toast({ title: 'Arquivo removido' });
    } catch (error) {
      const restored: FormationCertificateState = {
        ...certState,
        sides: {
          ...certState.sides,
          [side]: { file: previousFile, fields: certState.sides[side]?.fields ?? [] },
        },
      };
      setCertState(restored);
      onStateChange?.(restored);
      setFieldsBySide((prev) => ({ ...prev, [side]: previousFields }));
      void loadSideBackground(formationId, side, previousFile);
      toast({
        title: 'Erro ao remover arquivo',
        description: await formacaoCertificadosApiError(error, 'Não foi possível remover o arquivo.'),
        variant: 'destructive',
      });
    } finally {
      setRemovingSide(null);
    }
  };

  const addField = (key: string, xNorm?: number, yNorm?: number) => {
    if (!activeFile) {
      toast({
        title: 'Envie o arquivo primeiro',
        description: 'Faça upload do modelo deste lado antes de posicionar campos.',
        variant: 'destructive',
      });
      return;
    }
    if (activeFields.length >= MAX_FIELDS_PER_SIDE) {
      toast({
        title: 'Limite atingido',
        description: `Máximo de ${MAX_FIELDS_PER_SIDE} campos por lado.`,
        variant: 'destructive',
      });
      return;
    }
    const item = catalogByKey.get(key);
    const isQr = key === 'validacao.qr' || item?.kind === 'qr';
    const base = isQr ? DEFAULT_QR_FIELD : DEFAULT_TEXT_FIELD;
    const x = xNorm != null ? Math.min(1 - base.w_norm, Math.max(0, xNorm)) : base.x_norm;
    const y = yNorm != null ? Math.min(1 - base.h_norm, Math.max(0, yNorm)) : base.y_norm_from_top;

    const created: CoverField = {
      ...base,
      id: `${key}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      key,
      x_norm: Number(x.toFixed(4)),
      y_norm_from_top: Number(y.toFixed(4)),
    };

    setFieldsBySide((prev) => ({
      ...prev,
      [activeSide]: [...prev[activeSide], created],
    }));
    setDirtySides((prev) => ({ ...prev, [activeSide]: true }));
    setSelectedId(created.id);
  };

  const updateField = (id: string, patch: Partial<CoverField>) => {
    setFieldsBySide((prev) => ({
      ...prev,
      [activeSide]: prev[activeSide].map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
    setDirtySides((prev) => ({ ...prev, [activeSide]: true }));
  };

  const deleteField = (id: string) => {
    setFieldsBySide((prev) => ({
      ...prev,
      [activeSide]: prev[activeSide].filter((f) => f.id !== id),
    }));
    setDirtySides((prev) => ({ ...prev, [activeSide]: true }));
    if (selectedId === id) setSelectedId(null);
  };

  const buildFieldsPayload = (): Partial<Record<CertificateSide, CertificateFieldPosition[]>> => {
    const payload: Partial<Record<CertificateSide, CertificateFieldPosition[]>> = {};
    (['front', 'back'] as CertificateSide[]).forEach((side) => {
      if (certState?.sides?.[side]?.file) {
        payload[side] = fieldsBySide[side].map((f) =>
          toApiField(f, f.key === 'validacao.qr' || catalogByKey.get(f.key)?.kind === 'qr'),
        );
      }
    });
    return payload;
  };

  const handleSave = async () => {
    const fields = buildFieldsPayload();
    if (!Object.keys(fields).length) {
      toast({
        title: 'Nada para salvar',
        description: 'Envie ao menos o arquivo da frente antes de salvar as posições.',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const next = await FormacaoCertificadosApi.saveFields(formationId, { fields });
      setCertState(next);
      onStateChange?.(next);
      setDirtySides({ front: false, back: false });
      toast({
        title: 'Posições salvas',
        description: 'Configuração do certificado salva para esta formação.',
      });
    } catch (error) {
      toast({
        title: 'Erro ao salvar posições',
        description: await formacaoCertificadosApiError(error, 'Não foi possível salvar os campos.'),
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = async () => {
    if (!certState?.sides?.front?.file) {
      toast({
        title: 'Falta o arquivo da frente',
        description: 'Envie o modelo da frente para pré-visualizar o PDF.',
        variant: 'destructive',
      });
      return;
    }
    setPreviewing(true);
    try {
      const blob = await FormacaoCertificadosApi.previewPdf(formationId, {
        fields: buildFieldsPayload(),
      });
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

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Carregando configuração do certificado...
        </CardContent>
      </Card>
    );
  }

  const dims = pageDimensions(activeFile);
  const readiness = certState?.readiness;
  const hasDirty = dirtySides.front || dirtySides.back;
  const usedKeys = new Set(activeFields.map((f) => f.key));

  return (
    <div className="space-y-4">
      {readiness ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            readiness.ready
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50/70 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {readiness.ready ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
            )}
            <span>
              {readiness.ready
                ? 'Modelo pronto para emissão.'
                : [
                    readiness.missingFile.length
                      ? `Falta enviar o arquivo: ${readiness.missingFile.map((s) => (s === 'front' ? 'Frente' : 'Verso')).join(', ')}.`
                      : null,
                    readiness.missingFields?.front?.length
                      ? `Falta posicionar na frente: ${readiness.missingFields.front.join(', ')}.`
                      : null,
                    readiness.missingFields?.back?.length
                      ? `Falta posicionar no verso: ${readiness.missingFields.back.join(', ')}.`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' ')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handlePreview()}
              disabled={previewing || !certState?.sides?.front?.file}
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
              onClick={() => void handleSave()}
              disabled={saving || !certState?.sides?.front?.file}
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              {hasDirty ? 'Salvar posições*' : 'Salvar posições'}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
        {/* Coluna esquerda: catálogo arrastável */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Campos dinâmicos</CardTitle>
            <CardDescription className="text-xs">
              Arraste para o modelo ou clique para adicionar.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-0">
            <ScrollArea className="h-[520px] px-4 pb-4">
              <div className="space-y-4">
                {groupedCatalog.map(([group, items]) => (
                  <div key={group} className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {group}
                    </p>
                    <div className="space-y-1">
                      {items.map((item) => {
                        const used = usedKeys.has(item.key);
                        return (
                          <button
                            key={item.key}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', item.key);
                              e.dataTransfer.effectAllowed = 'copy';
                            }}
                            onClick={() => addField(item.key)}
                            className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition hover:border-primary/60 hover:bg-muted/50 ${
                              used ? 'border-primary/40 bg-primary/5' : 'bg-background'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 truncate">
                              {item.kind === 'qr' ? (
                                <QrCode className="h-3.5 w-3.5 shrink-0 text-primary" />
                              ) : null}
                              <span className="truncate">{item.label}</span>
                            </span>
                            {used ? (
                              <Badge variant="secondary" className="shrink-0 text-[10px]">
                                Em uso
                              </Badge>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Coluna central: seletor de lado, upload e canvas */}
        <Card>
          <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={activeSide === 'front' ? 'default' : 'outline'}
                onClick={() => {
                  setActiveSide('front');
                  setSelectedId(null);
                }}
              >
                Frente
                {certState?.sides?.front?.file ? ' ✓' : ''}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={activeSide === 'back' ? 'default' : 'outline'}
                onClick={() => {
                  setActiveSide('back');
                  setSelectedId(null);
                }}
              >
                Verso (opcional)
                {certState?.sides?.back?.file ? ' ✓' : ''}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_ATTR}
                className="hidden"
                onChange={(e) => {
                  void handleUploadFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingSide === activeSide}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingSide === activeSide ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                )}
                {activeFile ? 'Trocar arquivo' : 'Enviar arquivo'}
              </Button>
              {activeFile ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={removingSide === activeSide}
                  onClick={() => void handleRemoveFile()}
                >
                  {removingSide === activeSide ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Remover
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {!activeFile ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[360px] w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 p-8 text-center transition hover:bg-muted/50"
              >
                <ImagePlus className="h-10 w-10 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">
                    Enviar modelo da {activeSide === 'front' ? 'frente' : 'parte de trás (verso)'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    PDF de 1 página, PNG, JPG ou WebP até 8 MB.
                  </p>
                </div>
              </button>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 truncate">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{activeFile.originalFilename}</span>
                  </span>
                  <span>
                    {activeFile.sourceKind.toUpperCase()} · {activeFields.length}/{MAX_FIELDS_PER_SIDE}{' '}
                    campos
                  </span>
                </div>
                {activeFile.sourceKind === 'pdf' ? (
                  <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                    Fundo em PDF: posicione os campos usando a proporção da página e clique em{' '}
                    <strong>Pré-visualizar PDF</strong> para conferir o resultado sobre a arte.
                  </p>
                ) : null}
                <CoverCanvas
                  fields={activeFields}
                  selectedId={selectedId}
                  pageWidthPt={dims.w}
                  pageHeightPt={dims.h}
                  backgroundUrl={bgUrls[activeSide]}
                  catalogFields={canvasCatalogFields}
                  sampleValues={sampleValues}
                  onSelect={setSelectedId}
                  onChangeField={updateField}
                  onDropCatalogKey={(key, x, y) => addField(key, x, y)}
                />
              </>
            )}
          </CardContent>
        </Card>

        {/* Coluna direita: inspetor */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Propriedades do campo</CardTitle>
            <CardDescription className="text-xs">
              {selectedField
                ? catalogByKey.get(selectedField.key)?.label || selectedField.key
                : 'Selecione um campo no modelo.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {!selectedField ? (
              <p className="text-xs text-muted-foreground">
                Clique em um campo sobre o modelo para ajustar posição, fonte, alinhamento e cor.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs">X (%)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      value={Math.round(selectedField.x_norm * 1000) / 10}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          x_norm: Math.min(1, Math.max(0, Number(e.target.value || 0) / 100)),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Y (%)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min={0}
                      max={100}
                      value={Math.round(selectedField.y_norm_from_top * 1000) / 10}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          y_norm_from_top: Math.min(
                            1,
                            Math.max(0, Number(e.target.value || 0) / 100),
                          ),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Largura (%)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min={4}
                      max={100}
                      value={Math.round(selectedField.w_norm * 1000) / 10}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          w_norm: Math.min(1, Math.max(0.04, Number(e.target.value || 4) / 100)),
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Altura (%)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min={2}
                      max={100}
                      value={Math.round(selectedField.h_norm * 1000) / 10}
                      onChange={(e) =>
                        updateField(selectedField.id, {
                          h_norm: Math.min(1, Math.max(0.02, Number(e.target.value || 2) / 100)),
                        })
                      }
                    />
                  </div>
                </div>

                {!isSelectedQr ? (
                  <>
                    <div className="space-y-1">
                      <Label className="text-xs">Fonte</Label>
                      <Select
                        value={selectedField.font_name || 'Helvetica'}
                        onValueChange={(value) =>
                          updateField(selectedField.id, { font_name: value })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {COVER_ALLOWED_FONTS.map((font) => (
                            <SelectItem key={font} value={font}>
                              {font}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Tamanho (pt)</Label>
                        <Input
                          type="number"
                          min={COVER_MIN_FONT_SIZE_PT}
                          max={COVER_MAX_FONT_SIZE_PT}
                          value={selectedField.font_size_pt}
                          onChange={(e) =>
                            updateField(selectedField.id, {
                              font_size_pt: Math.min(
                                COVER_MAX_FONT_SIZE_PT,
                                Math.max(COVER_MIN_FONT_SIZE_PT, Number(e.target.value || 12)),
                              ),
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Cor</Label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={selectedField.color || '#1A1A1A'}
                            onChange={(e) =>
                              updateField(selectedField.id, { color: e.target.value })
                            }
                            className="h-8 w-8 cursor-pointer rounded border p-0.5"
                          />
                          <Input
                            className="h-8 text-xs"
                            value={selectedField.color || '#1A1A1A'}
                            onChange={(e) =>
                              updateField(selectedField.id, { color: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs">Alinhamento</Label>
                        <Select
                          value={selectedField.align || 'center'}
                          onValueChange={(value) =>
                            updateField(selectedField.id, { align: value as CoverFieldAlign })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="left">Esquerda</SelectItem>
                            <SelectItem value="center">Centro</SelectItem>
                            <SelectItem value="right">Direita</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Vertical</Label>
                        <Select
                          value={selectedField.valign || 'middle'}
                          onValueChange={(value) =>
                            updateField(selectedField.id, { valign: value as CoverFieldValign })
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="top">Topo</SelectItem>
                            <SelectItem value="middle">Meio</SelectItem>
                            <SelectItem value="bottom">Base</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Overflow</Label>
                      <Select
                        value={selectedField.overflow || 'ellipsis'}
                        onValueChange={(value) =>
                          updateField(selectedField.id, { overflow: value as CoverFieldOverflow })
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ellipsis">Reticências (ellipsis)</SelectItem>
                          <SelectItem value="wrap">Quebrar linha (wrap)</SelectItem>
                          <SelectItem value="clip">Recortar (clip)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <Label htmlFor="cert-field-upper" className="text-xs">
                        Maiúsculas
                      </Label>
                      <Switch
                        id="cert-field-upper"
                        checked={Boolean(selectedField.uppercase)}
                        onCheckedChange={(checked) =>
                          updateField(selectedField.id, { uppercase: checked })
                        }
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    Para o QR Code de validação, apenas posição e tamanho são utilizados.
                  </p>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="w-full"
                  onClick={() => deleteField(selectedField.id)}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Remover campo
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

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
            <DialogTitle>Pré-visualização do certificado (dados de exemplo)</DialogTitle>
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
