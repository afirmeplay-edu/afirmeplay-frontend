import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, ImagePlus, Info, Trash2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { FormacaoSelector } from '@/components/formacao-continuada/FormacaoSelector';
import { useToast } from '@/hooks/use-toast';
import { type Formacao } from '@/services/formacaoContinuadaService';
import { useFormacaoContinuadaSelection } from '@/stores/formacaoContinuadaSelection';

const MAX_FILE_BYTES = 8_000_000;
const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ACCEPTED_ATTR = 'image/png,image/jpeg,image/webp';

type CertificateSide = 'front' | 'back';

interface TemplateImage {
  url: string;
  name: string;
  size: number;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(1).replace('.', ',')} MB`;
}

export default function CertificadosPage() {
  const { toast } = useToast();
  const formacaoId = useFormacaoContinuadaSelection((s) => s.formacaoId);

  const [formacoes, setFormacoes] = useState<Formacao[]>([]);
  const [formacoesCount, setFormacoesCount] = useState<number | null>(null);
  const [front, setFront] = useState<TemplateImage | null>(null);
  const [back, setBack] = useState<TemplateImage | null>(null);
  const [activeSide, setActiveSide] = useState<CertificateSide>('front');

  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  const frontUrlRef = useRef<string | null>(null);
  const backUrlRef = useRef<string | null>(null);

  const handleFormacoesLoaded = useCallback((list: Formacao[]) => {
    setFormacoes(list);
    setFormacoesCount(list.length);
  }, []);

  const selectedFormacao = formacoes.find((f) => f.id === formacaoId) ?? null;

  const revokeAll = useCallback(() => {
    if (frontUrlRef.current) {
      URL.revokeObjectURL(frontUrlRef.current);
      frontUrlRef.current = null;
    }
    if (backUrlRef.current) {
      URL.revokeObjectURL(backUrlRef.current);
      backUrlRef.current = null;
    }
  }, []);

  // Limpa imagens em memória ao trocar de formação
  useEffect(() => {
    revokeAll();
    setFront(null);
    setBack(null);
    setActiveSide('front');
  }, [formacaoId, revokeAll]);

  // Revoga URLs ao sair da rota
  useEffect(() => {
    return () => {
      revokeAll();
    };
  }, [revokeAll]);

  const handleSelectFile = (side: CertificateSide, file: File | undefined) => {
    if (!file) return;

    if (!ACCEPTED_MIME_TYPES.has(file.type) || file.size > MAX_FILE_BYTES) {
      toast({
        title: 'Arquivo inválido',
        description: 'Escolha PNG, JPG ou WebP de até 8 MB.',
        variant: 'destructive',
      });
      return;
    }

    const nextUrl = URL.createObjectURL(file);
    const nextItem: TemplateImage = {
      url: nextUrl,
      name: file.name,
      size: file.size,
    };

    if (side === 'front') {
      if (frontUrlRef.current) URL.revokeObjectURL(frontUrlRef.current);
      frontUrlRef.current = nextUrl;
      setFront(nextItem);
      setActiveSide('front');
    } else {
      if (backUrlRef.current) URL.revokeObjectURL(backUrlRef.current);
      backUrlRef.current = nextUrl;
      setBack(nextItem);
      setActiveSide('back');
    }
  };

  const handleRemove = (side: CertificateSide) => {
    if (side === 'front') {
      if (frontUrlRef.current) {
        URL.revokeObjectURL(frontUrlRef.current);
        frontUrlRef.current = null;
      }
      setFront(null);
      if (frontInputRef.current) frontInputRef.current.value = '';
    } else {
      if (backUrlRef.current) {
        URL.revokeObjectURL(backUrlRef.current);
        backUrlRef.current = null;
      }
      setBack(null);
      if (backInputRef.current) backInputRef.current.value = '';
    }
  };

  const activeImage = activeSide === 'front' ? front : back;

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Award className="h-6 w-6 text-primary" />
          Certificados
        </h1>
        <p className="text-sm text-muted-foreground">
          {selectedFormacao?.titulo ||
            'Configure o template do certificado da formação continuada com a identidade visual da rede.'}
        </p>
      </div>

      <FormacaoSelector onLoaded={handleFormacoesLoaded} />

      {formacoesCount === 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nenhuma formação cadastrada</CardTitle>
            <CardDescription>
              Cadastre uma formação continuada para configurar o template do certificado.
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
              Escolha uma formação acima para enviar o template da frente e do verso do certificado.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {formacaoId && (
        <>
          <div className="flex items-start gap-2.5 rounded-lg border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              Pré-visualização apenas nesta sessão: as imagens enviadas ficam somente nesta visita à
              página e são descartadas ao recarregar ou trocar de formação.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Modelo do certificado</CardTitle>
                <CardDescription>A4 paisagem · Frente e verso</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Slot: Frente */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Frente</span>
                    {front && <Badge variant="secondary">Enviada</Badge>}
                  </div>

                  <input
                    ref={frontInputRef}
                    type="file"
                    accept={ACCEPTED_ATTR}
                    className="hidden"
                    onChange={(event) => {
                      handleSelectFile('front', event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />

                  {!front ? (
                    <button
                      type="button"
                      onClick={() => frontInputRef.current?.click()}
                      className="flex min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center transition-colors hover:bg-muted/50"
                    >
                      <ImagePlus className="h-8 w-8 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">Enviar template da frente</p>
                        <p className="text-xs text-muted-foreground">
                          PNG, JPG ou WebP até 8 MB, já com logotipos e identidade visual.
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-lg border p-3">
                      <div className="aspect-[297/210] w-full overflow-hidden rounded-md bg-muted/30">
                        <img
                          src={front.url}
                          alt="Template da frente do certificado"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate" title={front.name}>
                          {front.name}
                        </span>
                        <span className="shrink-0">{formatFileSize(front.size)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => frontInputRef.current?.click()}
                        >
                          <Upload className="mr-1.5 h-3.5 w-3.5" />
                          Trocar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleRemove('front')}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                          Remover
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Slot: Verso (opcional) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Verso (opcional)</span>
                    {back && <Badge variant="secondary">Enviado</Badge>}
                  </div>

                  <input
                    ref={backInputRef}
                    type="file"
                    accept={ACCEPTED_ATTR}
                    className="hidden"
                    onChange={(event) => {
                      handleSelectFile('back', event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />

                  {!back ? (
                    <button
                      type="button"
                      onClick={() => backInputRef.current?.click()}
                      className="flex min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/30 px-4 py-6 text-center transition-colors hover:bg-muted/50"
                    >
                      <ImagePlus className="h-8 w-8 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">Enviar template do verso</p>
                        <p className="text-xs text-muted-foreground">
                          Opcional · PNG, JPG ou WebP até 8 MB.
                        </p>
                      </div>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-lg border p-3">
                      <div className="aspect-[297/210] w-full overflow-hidden rounded-md bg-muted/30">
                        <img
                          src={back.url}
                          alt="Template do verso do certificado"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate" title={back.name}>
                          {back.name}
                        </span>
                        <span className="shrink-0">{formatFileSize(back.size)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => backInputRef.current?.click()}
                        >
                          <Upload className="mr-1.5 h-3.5 w-3.5" />
                          Trocar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() => handleRemove('back')}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                          Remover
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Prévia */}
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-lg">Prévia do template</CardTitle>
                  <CardDescription>
                    Proporção A4 paisagem (297×210 mm), sem esticar a imagem.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSide === 'front' ? 'default' : 'outline'}
                    onClick={() => setActiveSide('front')}
                  >
                    Frente
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSide === 'back' ? 'default' : 'outline'}
                    onClick={() => setActiveSide('back')}
                  >
                    Verso
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {activeImage ? (
                  <div className="aspect-[297/210] w-full overflow-hidden rounded-lg border bg-muted/20">
                    <img
                      src={activeImage.url}
                      alt={
                        activeSide === 'front'
                          ? 'Prévia da frente do certificado'
                          : 'Prévia do verso do certificado'
                      }
                      className="h-full w-full object-contain"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      (activeSide === 'front' ? frontInputRef : backInputRef).current?.click()
                    }
                    className="flex aspect-[297/210] w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 px-6 text-center transition-colors hover:bg-muted/50"
                  >
                    <ImagePlus className="h-10 w-10 text-muted-foreground" />
                    <div>
                      <p className="font-medium">
                        {activeSide === 'front'
                          ? 'Envie o template da frente'
                          : 'Envie o template do verso (opcional)'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        PNG, JPG ou WebP em A4 paisagem, até 8 MB. A imagem não é esticada.
                      </p>
                    </div>
                  </button>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
