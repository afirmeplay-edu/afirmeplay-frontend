import { useEffect, useMemo, useState } from "react";
import { Download, Loader2, Play, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlunosFiltroSelect } from "@/components/filters/AlunosFiltroSelect";
import { FormFiltersApiService } from "@/services/formFiltersApi";
import { EvaluationResultsApiService } from "@/services/evaluation/evaluationResultsApi";
import {
  RankingApiService,
  type MunicipalTurmaEscolaRankingResponse,
} from "@/services/reports/rankingApi";
import {
  formatParticipationCell,
  formatRankingDecimal,
  formatRankingSigned,
  generateMunicipalRankingPdf,
  rankingDeltaTone,
} from "@/services/reports/municipalRankingPdf";
import { useToast } from "@/hooks/use-toast";
import { toUserFacingErrorMessage } from "@/utils/userFacingError";
import { UI_MSG } from "@/constants/uiMessages";
import { RankingLoadingState } from "@/components/ranking/RankingLoadingState";
import { SchoolYearSelect } from "@/components/filters/SchoolYearSelect";
import { useSchoolYear } from "@/hooks/useSchoolYear";
import { formatCycleTitle } from "@/lib/applicationCycle";

const ALUNOS_PADRAO = "regular_adap";

type Opt = { id: string; name: string };
type EditionOpt = { key: string; label: string; ids: string[]; sortAt?: number | null };

const MSG_ORDEM_AVALIACOES = "A avaliação inicial deve ser anterior à final.";

/** Converte data_aplicacao (ISO ou dd/mm/yyyy) em timestamp; null se inválida. */
function parseEditionDate(raw?: string | null): number | null {
  if (!raw) return null;
  const text = String(raw).trim();
  if (!text) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  if (br) {
    const ts = Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
    return Number.isFinite(ts) ? ts : null;
  }
  const ts = Date.parse(text);
  return Number.isFinite(ts) ? ts : null;
}

function isInitialAfterFinal(inicial?: EditionOpt, final?: EditionOpt): boolean {
  if (inicial?.sortAt == null || final?.sortAt == null) return false;
  return inicial.sortAt > final.sortAt;
}

function deltaClass(value: unknown): string {
  const tone = rankingDeltaTone(value);
  if (tone === "up") return "text-emerald-700 font-medium";
  if (tone === "down") return "text-red-700 font-medium";
  return "text-muted-foreground";
}

function editionKey(title: string): string {
  const upper = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const stripped = upper
    .replace(/\bLINGUA PORTUGUESA\b/g, " ")
    .replace(/\bMATEMATICA\b/g, " ")
    .replace(/\bPORTUGUES\b/g, " ")
    .replace(/(^|[^A-Z0-9])(LP|MAT)(?=$|[^A-Z0-9])/g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped;
}

function detectDisc(title: string, disciplinas: string[] = []): "lp" | "mat" | "both" | "other" {
  const raw = [title, ...disciplinas].join(" ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const lp = /\b(LP|LINGUA PORTUGUESA|PORTUGUES)\b/.test(raw);
  const mat = /\b(MAT|MATEMATICA)\b/.test(raw);
  if (lp && mat) return "both";
  if (lp) return "lp";
  if (mat) return "mat";
  return "other";
}

type RawEdition = { id: string; titulo: string; disciplinas: string[]; dataAt?: number | null };

/** Junta LP e MAT da mesma edição para enviar os dois instrumentos juntos. */
function groupEditions(items: RawEdition[]): EditionOpt[] {
  const buckets = new Map<string, RawEdition[]>();
  for (const item of items) {
    if (!item.id) continue;
    const key = editionKey(item.titulo) || item.id;
    const list = buckets.get(key) || [];
    list.push(item);
    buckets.set(key, list);
  }
  const options: EditionOpt[] = [];
  for (const [key, list] of buckets) {
    const discs = new Set(list.map((item) => detectDisc(item.titulo, item.disciplinas)));
    const pair = discs.has("lp") && discs.has("mat");
    const sortAt = list.reduce<number | null>((best, item) => {
      if (item.dataAt == null) return best;
      if (best == null || item.dataAt > best) return item.dataAt;
      return best;
    }, null);
    if (!pair) {
      for (const item of list) {
        options.push({
          key: item.id,
          label: item.titulo || item.id,
          ids: [item.id],
          sortAt: item.dataAt ?? null,
        });
      }
      continue;
    }
    const ids = Array.from(new Set(list.map((item) => item.id)));
    const labels = Array.from(
      new Set(
        list.map((item) =>
          item.titulo.replace(/\b(Língua Portuguesa|Matemática|LP|MAT)\b/gi, "LP/MAT").replace(/\s+/g, " ").trim()
        )
      )
    );
    options.push({
      key: ids.slice().sort().join(","),
      label: labels.length === 1 ? labels[0] : list.map((item) => item.titulo).join(" · "),
      ids,
      sortAt,
    });
    void key;
  }
  return options.sort((a, b) => a.label.localeCompare(b.label, "pt-BR"));
}

function sharesInstrument(a?: EditionOpt, b?: EditionOpt): boolean {
  if (!a || !b) return false;
  const ids = new Set(a.ids);
  return b.ids.some((id) => ids.has(id));
}

function extractOnlineAvaliacoes(resp: unknown): RawEdition[] {
  const r = resp as {
    resultados_detalhados?: { avaliacoes?: unknown };
    opcoes_proximos_filtros?: { avaliacoes?: unknown[] };
    avaliacoes?: unknown[];
  } | null;
  if (!r) return [];
  const rd = r.resultados_detalhados?.avaliacoes;
  const detalhes = Array.isArray(rd)
    ? rd
    : rd && typeof rd === "object" && Array.isArray((rd as { items?: unknown[] }).items)
      ? (rd as { items: unknown[] }).items
      : [];
  const opcoes = Array.isArray(r.opcoes_proximos_filtros?.avaliacoes)
    ? r.opcoes_proximos_filtros.avaliacoes
    : [];
  const raiz = Array.isArray(r.avaliacoes) ? r.avaliacoes : [];
  const raw = detalhes.length > 0 ? detalhes : opcoes.length > 0 ? opcoes : raiz;
  return (raw as Array<{
    id?: string;
    test_id?: string;
    avaliacao_id?: string;
    titulo?: string;
    title?: string;
    disciplina?: string;
    disciplinas?: string[];
    data?: string;
    data_aplicacao?: string;
    created_at?: string;
    createdAt?: string;
  }>).flatMap((item) => {
    const id = String(item.test_id ?? item.avaliacao_id ?? item.id ?? "").trim();
    if (!id) return [];
    const disciplinas = (item.disciplinas || [])
      .map((name) => String(name || "").trim())
      .filter(Boolean);
    if (item.disciplina && !disciplinas.includes(item.disciplina)) disciplinas.unshift(item.disciplina);
    // Evolução: `data` / data_aplicacao (ClassTest.application); created_at só se faltar.
    const dataAt = parseEditionDate(
      item.data ?? item.data_aplicacao ?? item.created_at ?? item.createdAt ?? null
    );
    return [{ id, titulo: formatCycleTitle(String(item.titulo ?? item.title ?? id).trim()), disciplinas, dataAt }];
  });
}

function PartLines({
  taxa,
  completos,
  matriculados,
}: {
  taxa: unknown;
  completos: unknown;
  matriculados: unknown;
}) {
  const text = formatParticipationCell(taxa, completos, matriculados);
  if (text === "—") return <>—</>;
  const [rate, counts] = text.split("\n");
  return (
    <>
      <div>{rate}</div>
      <div className="text-xs text-muted-foreground">{counts}</div>
    </>
  );
}

export default function RankingMunicipal() {
  const { toast } = useToast();
  const [schoolYear] = useSchoolYear();
  const [estados, setEstados] = useState<Opt[]>([]);
  const [municipios, setMunicipios] = useState<Opt[]>([]);
  const [series, setSeries] = useState<Opt[]>([]);
  const [editions, setEditions] = useState<EditionOpt[]>([]);
  const [estado, setEstado] = useState("");
  const [municipio, setMunicipio] = useState("");
  const [serie, setSerie] = useState("");
  // Cartão-resposta oculto nesta entrega (API também recusa origem=cartao).
  const [origem] = useState<"online">("online");
  const [edicaoInicialKey, setEdicaoInicialKey] = useState("");
  const [edicaoFinalKey, setEdicaoFinalKey] = useState("");
  const [alunos, setAlunos] = useState(ALUNOS_PADRAO);
  const [loadingFilters, setLoadingFilters] = useState(false);
  const [loadingEditions, setLoadingEditions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<MunicipalTurmaEscolaRankingResponse | null>(null);
  const [generated, setGenerated] = useState(false);

  const edicaoInicial = editions.find((e) => e.key === edicaoInicialKey);
  const edicaoFinal = editions.find((e) => e.key === edicaoFinalKey);

  const sameEdition = sharesInstrument(edicaoInicial, edicaoFinal);
  const ordemInvalida = isInitialAfterFinal(edicaoInicial, edicaoFinal);
  const canGenerate = Boolean(
    municipio &&
      serie &&
      edicaoInicial?.ids.length &&
      edicaoFinal?.ids.length &&
      !sameEdition &&
      !ordemInvalida &&
      !loading
  );

  const clearResult = () => {
    setData(null);
    setGenerated(false);
    setError(null);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingFilters(true);
      try {
        const list = await FormFiltersApiService.getFormFilterStates();
        if (!cancelled) {
          setEstados((list || []).map((x) => ({ id: x.id, name: x.nome || x.id })));
        }
      } catch {
        if (!cancelled) setEstados([]);
      } finally {
        if (!cancelled) setLoadingFilters(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMunicipio("");
    setMunicipios([]);
    clearResult();
    if (!estado) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await FormFiltersApiService.getFormFilterMunicipalities(estado);
        if (!cancelled) {
          setMunicipios((list || []).map((x) => ({ id: x.id, name: x.nome || x.id })));
        }
      } catch {
        if (!cancelled) setMunicipios([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [estado]);

  useEffect(() => {
    setSerie("");
    setSeries([]);
    setEdicaoInicialKey("");
    setEdicaoFinalKey("");
    setEditions([]);
    clearResult();
    if (!estado || !municipio) return;
    let cancelled = false;
    (async () => {
      try {
        const { seriesDisponiveis } = await EvaluationResultsApiService.getFilterEvaluationsWithSeries({
          estado,
          municipio,
        });
        if (!cancelled) {
          setSeries((seriesDisponiveis || []).map((item) => ({ id: item.id, name: item.nome || item.id })));
        }
      } catch {
        if (!cancelled) setSeries([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [estado, municipio, origem, schoolYear]);

  useEffect(() => {
    setEdicaoInicialKey("");
    setEdicaoFinalKey("");
    setEditions([]);
    clearResult();
    if (!estado || !municipio || !serie) return;
    let cancelled = false;
    (async () => {
      setLoadingEditions(true);
      try {
        const resp = await EvaluationResultsApiService.getEvolucaoAvaliacoes(
          { estado, municipio, serie: serie || undefined },
          1,
          200
        );
        if (!cancelled) setEditions(groupEditions(extractOnlineAvaliacoes(resp)));
      } catch {
        if (!cancelled) setEditions([]);
      } finally {
        if (!cancelled) setLoadingEditions(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [estado, municipio, serie, origem, schoolYear]);

  const onGerar = async () => {
    if (!canGenerate || !edicaoInicial || !edicaoFinal || loading) return;
    const overlap = edicaoInicial.ids.some((id) => edicaoFinal.ids.includes(id));
    if (overlap) {
      setError("A avaliação inicial e a final não podem ser a mesma.");
      return;
    }
    if (isInitialAfterFinal(edicaoInicial, edicaoFinal)) {
      setError(MSG_ORDEM_AVALIACOES);
      return;
    }
    setLoading(true);
    setError(null);
    setGenerated(true);
    try {
      const payload = await RankingApiService.getMunicipalTurmaEscolaRanking({
        municipio,
        serie,
        origem,
        edicao_inicial: edicaoInicial.ids.join(","),
        edicao_final: edicaoFinal.ids.join(","),
        alunos,
      });
      setData(payload);
    } catch (err) {
      setData(null);
      const msg = toUserFacingErrorMessage(err, UI_MSG.GENERIC_ACTION_FAILED);
      setError(msg);
      toast({ title: "Não foi possível gerar o ranking", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const onPdf = async () => {
    if (!data || exporting || loading) return;
    setExporting(true);
    try {
      await generateMunicipalRankingPdf(data);
    } catch (err) {
      toast({
        title: "Falha ao baixar PDF",
        description: toUserFacingErrorMessage(err, UI_MSG.GENERIC_ACTION_FAILED),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  const cab = data?.cabecalho;
  const cons = data?.consolidado;
  const turmas = data?.ranking_turmas || [];
  const escolas = data?.ranking_escolas || [];
  const empty = generated && !loading && !error && turmas.length === 0 && escolas.length === 0;

  const edicaoFinalOptions = useMemo(
    () => editions.filter((item) => item.key !== edicaoInicialKey && !sharesInstrument(item, edicaoInicial)),
    [editions, edicaoInicialKey, edicaoInicial]
  );
  const edicaoInicialOptions = useMemo(
    () => editions.filter((item) => item.key !== edicaoFinalKey && !sharesInstrument(item, edicaoFinal)),
    [editions, edicaoFinalKey, edicaoFinal]
  );

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-start gap-3">
        <Trophy className="h-7 w-7 text-primary mt-0.5" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Ranking Municipal</h1>
          <p className="text-sm text-muted-foreground">
            Compare turmas e escolas entre duas avaliações do município.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filtros</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SchoolYearSelect disabled={loadingFilters} />
          <div className="space-y-2">
            <Label>Estado</Label>
            <Select
              value={estado || undefined}
              onValueChange={(v) => {
                setEstado(v);
                clearResult();
              }}
              disabled={loadingFilters || loading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {estados.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Município</Label>
            <Select
              value={municipio || undefined}
              onValueChange={(v) => {
                setMunicipio(v);
                clearResult();
              }}
              disabled={!estado || loading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {municipios.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Série</Label>
            <Select
              value={serie || undefined}
              onValueChange={(v) => {
                setSerie(v);
                clearResult();
              }}
              disabled={!municipio || loading}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                {series.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Origem</Label>
            <Select value="online" disabled>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">Avalia online</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Avaliação inicial</Label>
            <Select
              value={edicaoInicialKey || undefined}
              onValueChange={(v) => {
                setEdicaoInicialKey(v);
                const next = editions.find((item) => item.key === v);
                if (sharesInstrument(next, edicaoFinal)) setEdicaoFinalKey("");
                clearResult();
              }}
              disabled={loadingEditions || editions.length === 0 || loading}
            >
              <SelectTrigger>
                <SelectValue placeholder={loadingEditions ? "Carregando…" : "Selecione"} />
              </SelectTrigger>
              <SelectContent>
                {edicaoInicialOptions.map((e) => (
                  <SelectItem key={e.key} value={e.key}>
                    {e.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Avaliação final</Label>
            <Select
              value={edicaoFinalKey || undefined}
              onValueChange={(v) => {
                setEdicaoFinalKey(v);
                clearResult();
              }}
              disabled={loadingEditions || editions.length === 0 || loading}
            >
              <SelectTrigger>
                <SelectValue placeholder={loadingEditions ? "Carregando…" : "Selecione"} />
              </SelectTrigger>
              <SelectContent>
                {edicaoFinalOptions.map((e) => (
                  <SelectItem key={e.key} value={e.key}>
                    {e.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <AlunosFiltroSelect
            value={alunos}
            onChange={(v) => {
              setAlunos(v);
              clearResult();
            }}
            disabled={loading}
          />
          {(sameEdition || ordemInvalida) && (
            <div className="md:col-span-2 xl:col-span-3 text-sm text-destructive">
              {sameEdition
                ? "A avaliação inicial e a final não podem ser a mesma."
                : MSG_ORDEM_AVALIACOES}
            </div>
          )}
          <div className="flex items-end gap-2 md:col-span-2 xl:col-span-3">
            <Button onClick={onGerar} disabled={!canGenerate || loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Play className="h-4 w-4 mr-2" />}
              Gerar ranking
            </Button>
            <Button variant="outline" onClick={onPdf} disabled={!data || exporting || loading}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
              Baixar PDF
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <RankingLoadingState message="Gerando ranking municipal…" variant="table" />
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!generated && !loading && (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Escolha os filtros e clique em Gerar ranking.
          </CardContent>
        </Card>
      )}

      {empty && (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum resultado para este recorte.
          </CardContent>
        </Card>
      )}

      {data && !loading && (
        <div className="space-y-6">
          {cab && (
            <div className="text-sm text-muted-foreground">
              {cab.municipio} — {cab.uf} · {cab.serie} · {cab.ano} · {cab.disciplinas} · {cab.origem_label} ·{" "}
              {cab.alunos_label}
              <div className="mt-1">
                {cab.avaliacao_inicial} → {cab.avaliacao_final}
              </div>
            </div>
          )}

          {cons && (
            <Card>
              <CardContent className="py-4 text-sm">
                <strong>
                  {cons.n_escolas} escolas · {cons.n_turmas} turmas
                </strong>
                {" · "}
                matrículas {cons.matriculados_1} → {cons.matriculados_2}
                {" · "}
                completos {cons.completos_1} → {cons.completos_2}
                {cons.saldo_completos !== undefined
                  ? ` (saldo ${cons.saldo_completos >= 0 ? "+" : ""}${cons.saldo_completos})`
                  : ""}
                {" · "}
                taxas {formatRankingDecimal(cons.taxa_1) === "—" ? "—" : `${formatRankingDecimal(cons.taxa_1)}%`} → {formatRankingDecimal(cons.taxa_2) === "—" ? "—" : `${formatRankingDecimal(cons.taxa_2)}%`} (
                {formatRankingSigned(cons.var_participacao_pp, " p.p.")})
                {" · "}
                nota do município {formatRankingDecimal(cons.nota_municipio_1)} → {formatRankingDecimal(cons.nota_municipio_2)} (
                <span className={deltaClass(cons.var_nota_pct)}>{formatRankingSigned(cons.var_nota_pct, "%")}</span>)
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Turmas</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Pos.</th>
                    <th className="p-2">Escola</th>
                    <th className="p-2">Série / Turma</th>
                    <th className="p-2">Professores</th>
                    <th className="p-2">Part. 1º</th>
                    <th className="p-2">Part. 2º</th>
                    <th className="p-2">Var. part.</th>
                    <th className="p-2">Nota 1º</th>
                    <th className="p-2">Nota 2º</th>
                    <th className="p-2">Var. nota</th>
                  </tr>
                </thead>
                <tbody>
                  {turmas.map((r) => (
                    <tr key={r.class_id || `${r.escola}-${r.turma}`} className="border-b align-top">
                      <td className="p-2 font-medium">{r.posicao ?? "—"}</td>
                      <td className="p-2">{r.escola}</td>
                      <td className="p-2">{r.serie_turma || `${r.serie} / ${r.turma}`}</td>
                      <td className="p-2">{(r.professores || []).join(", ") || "—"}</td>
                      <td className="p-2 whitespace-nowrap">
                        <PartLines taxa={r.taxa_1} completos={r.completos_1} matriculados={r.matriculados_1} />
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <PartLines taxa={r.taxa_2} completos={r.completos_2} matriculados={r.matriculados_2} />
                      </td>
                      <td className={`p-2 ${deltaClass(r.var_participacao_pp)}`}>
                        {formatRankingSigned(r.var_participacao_pp, " p.p.")}
                      </td>
                      <td className="p-2">{formatRankingDecimal(r.nota_1)}</td>
                      <td className="p-2 font-semibold text-violet-700">{formatRankingDecimal(r.nota_2)}</td>
                      <td className={`p-2 ${deltaClass(r.var_nota_pct)}`}>{formatRankingSigned(r.var_nota_pct, "%")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Escolas</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="p-2">Pos.</th>
                    <th className="p-2">Escola</th>
                    <th className="p-2">Turmas</th>
                    <th className="p-2">Part. 1º</th>
                    <th className="p-2">Part. 2º</th>
                    <th className="p-2">Var. part.</th>
                    <th className="p-2">Nota 1º</th>
                    <th className="p-2">Nota 2º</th>
                    <th className="p-2">Var. nota</th>
                  </tr>
                </thead>
                <tbody>
                  {escolas.map((e) => (
                    <tr key={e.school_id || e.escola} className="border-b align-top">
                      <td className="p-2 font-medium">{e.posicao ?? "—"}</td>
                      <td className="p-2">{e.escola}</td>
                      <td className="p-2">{(e.turmas_letras || []).join(", ")}</td>
                      <td className="p-2 whitespace-nowrap">
                        <PartLines taxa={e.taxa_1} completos={e.completos_1} matriculados={e.matriculados_1} />
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <PartLines taxa={e.taxa_2} completos={e.completos_2} matriculados={e.matriculados_2} />
                      </td>
                      <td className={`p-2 ${deltaClass(e.var_participacao_pp)}`}>
                        {formatRankingSigned(e.var_participacao_pp, " p.p.")}
                      </td>
                      <td className="p-2">{formatRankingDecimal(e.nota_1)}</td>
                      <td className="p-2 font-semibold text-violet-700">{formatRankingDecimal(e.nota_2)}</td>
                      <td className={`p-2 ${deltaClass(e.var_nota_pct)}`}>{formatRankingSigned(e.var_nota_pct, "%")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
