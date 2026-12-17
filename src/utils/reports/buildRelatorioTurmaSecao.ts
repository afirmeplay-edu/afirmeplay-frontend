import {
  getProficiencyLevel,
  getProficiencyLevelLabel,
  type ProficiencyLevel,
} from '@/components/evaluations/results/utils/proficiency';
import type { RelatorioCompleto } from '@/types/evaluation-results';
import type {
  RelatorioTurmaEscola,
  RelatorioTurmaLinha,
  RelatorioTurmaNivelLabel,
} from '@/types/relatorio-turma';
import { normalizeRelatorioCompletoForAnaliseUI } from '@/utils/report/relatorioCompletoNormalize';

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value.replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asCount(value: unknown): number {
  const n = asNumber(value);
  return n == null ? 0 : Math.max(0, Math.round(n));
}

function turmaKey(name: unknown): string {
  return String(name ?? '').trim() || 'Turma';
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function nomeDisciplinaEhPortugues(nome: string | undefined): boolean {
  const n = normalizeText(nome ?? '');
  if (!n) return false;
  if (
    n.includes('ingles') ||
    n.includes('espanhol') ||
    n.includes('frances') ||
    n.includes('lingua estrangeira')
  ) {
    return false;
  }
  return (
    n.includes('portugues') ||
    n.includes('lingua portuguesa') ||
    n.includes('lingua port') ||
    (n.includes('lingua') && n.includes('materna')) ||
    (n.includes('linguagens') && !n.includes('matematica')) ||
    n.includes('letramento') ||
    n.includes('alfabetizacao') ||
    n.includes('redacao') ||
    n.includes('literacia')
  );
}

function nomeDisciplinaEhMatematica(nome: string | undefined): boolean {
  return normalizeText(nome ?? '').includes('matematica');
}

function formatTurmaLabel(turma: string, shift?: string): string {
  const name = turmaKey(turma);
  const turno = (shift ?? '').trim();
  if (!turno) return name;
  const nameNorm = normalizeText(name);
  const turnoNorm = normalizeText(turno);
  if (nameNorm.includes(turnoNorm)) return name;
  return `${name} ${turno}`.trim();
}

function resolveSeries(payload: RelatorioCompleto): string[] {
  const fromAvaliacao = payload.avaliacao?.series;
  const fromMeta = (payload.metadados as { series?: unknown } | undefined)?.series;
  const raw = Array.isArray(fromAvaliacao)
    ? fromAvaliacao
    : Array.isArray(fromMeta)
      ? fromMeta
      : [];
  return raw
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);
}

function resolveSerieLabel(series: string[], avaliacaoTitulo: string): string {
  if (series.length === 1) return series[0];
  if (series.length > 1) return series.join(', ');
  return avaliacaoTitulo || '—';
}

/** Série exatamente 1º Ano ou 2º Ano (não EM, não intervalo). */
function isSeriePrimeiroOuSegundoAno(serie: string): boolean {
  const n = normalizeText(serie).replace(/\s+/g, ' ');
  if (/\bem\b/.test(n) || n.includes('ensino medio') || /\beja\b/.test(n)) return false;
  if (n.includes(' ao ') || /\d\s*[-–]\s*\d/.test(n)) return false;
  return /^(1|2)[ºo°]?\s*ano$/.test(n);
}

type DiscKind = 'LP' | 'MAT' | 'BOTH' | 'OTHER';

function resolveDiscKind(disciplinas: string[]): DiscKind {
  const filtered = disciplinas.map((d) => d.trim()).filter(Boolean);
  if (filtered.length === 0) return 'OTHER';
  const onlyLp = filtered.every(nomeDisciplinaEhPortugues);
  const onlyMat = filtered.every(nomeDisciplinaEhMatematica);
  if (onlyLp && !onlyMat) return 'LP';
  if (onlyMat && !onlyLp) return 'MAT';
  const hasLp = filtered.some(nomeDisciplinaEhPortugues);
  const hasMat = filtered.some(nomeDisciplinaEhMatematica);
  if (hasLp && hasMat) return 'BOTH';
  if (hasLp) return 'LP';
  if (hasMat) return 'MAT';
  return 'OTHER';
}

function findDiscKey(
  porDisciplina: Record<string, unknown> | undefined,
  match: (nome: string) => boolean
): string | null {
  if (!porDisciplina) return null;
  for (const key of Object.keys(porDisciplina)) {
    if (key.toUpperCase() === 'GERAL') continue;
    if (match(key)) return key;
  }
  return null;
}

function nivelFromCounts(counts: {
  abaixo_do_basico: number;
  basico: number;
  adequado: number;
  avancado: number;
}): RelatorioTurmaNivelLabel | null {
  const entries: Array<{ label: RelatorioTurmaNivelLabel; value: number }> = [
    { label: 'Abaixo do Básico', value: counts.abaixo_do_basico },
    { label: 'Básico', value: counts.basico },
    { label: 'Adequado', value: counts.adequado },
    { label: 'Avançado', value: counts.avancado },
  ];
  const total = entries.reduce((s, e) => s + e.value, 0);
  if (total <= 0) return null;
  // Empate → faixa mais baixa (ordem já está da mais baixa à mais alta).
  let best = entries[0];
  for (const e of entries) {
    if (e.value > best.value) best = e;
  }
  return best.label;
}

function nivelFromProficiencia(
  proficiencia: number | null,
  serie: string
): RelatorioTurmaNivelLabel | null {
  if (proficiencia == null || Number.isNaN(proficiencia)) return null;
  const level: ProficiencyLevel = getProficiencyLevel(proficiencia, serie, 'GERAL');
  return getProficiencyLevelLabel(level) as RelatorioTurmaNivelLabel;
}

function avg(values: Array<number | null | undefined>): number | null {
  const nums = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function weightedAvg(
  items: Array<{ value: number | null; weight: number }>
): number | null {
  let sum = 0;
  let w = 0;
  for (const item of items) {
    if (item.value == null || !Number.isFinite(item.value) || item.weight <= 0) continue;
    sum += item.value * item.weight;
    w += item.weight;
  }
  if (w <= 0) return null;
  return sum / w;
}

type RawLinha = RelatorioTurmaLinha & {
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
  mergeable: boolean;
  discKind: DiscKind;
  /** Chave estável para casar turmas na junção. */
  mergeTurmaKey: string;
};

type FetchOk = {
  ok: true;
  payload: RelatorioCompleto;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
};

type FetchErr = {
  ok: false;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
  error: string;
};

export type RelatorioTurmaFetchResult = FetchOk | FetchErr;

function extractLinhasFromPayload(params: {
  payload: RelatorioCompleto;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
}): RawLinha[] {
  const { payload, escolaId, avaliacaoId, avaliacaoTitulo } = params;
  const meta = (payload.metadados ?? {}) as Record<string, unknown>;
  const escolaNome =
    typeof meta.escola === 'string' && meta.escola.trim()
      ? meta.escola.trim()
      : params.escolaNome;
  const municipioNome =
    typeof meta.municipio === 'string' && meta.municipio.trim()
      ? meta.municipio.trim()
      : params.municipioNome;

  const series = resolveSeries(payload);
  const serie = resolveSerieLabel(series, avaliacaoTitulo);
  const disciplinas = Array.isArray(payload.avaliacao?.disciplinas)
    ? payload.avaliacao.disciplinas
    : [];
  const discKind = resolveDiscKind(disciplinas);
  const mergeable =
    series.length === 1 &&
    isSeriePrimeiroOuSegundoAno(series[0]) &&
    (discKind === 'LP' || discKind === 'MAT');

  const notaPorDisc = payload.nota_geral?.por_disciplina ?? {};
  const profPorDisc = payload.proficiencia?.por_disciplina ?? {};
  const niveisGeral = payload.niveis_aprendizagem?.GERAL;

  const lpKey = findDiscKey(notaPorDisc, nomeDisciplinaEhPortugues);
  const matKey = findDiscKey(notaPorDisc, nomeDisciplinaEhMatematica);

  type Acc = {
    turma: string;
    shift?: string;
    avaliados: number;
    notaLP: number | null;
    notaMAT: number | null;
    notaGeral: number | null;
    proficiencia: number | null;
    abaixo_do_basico: number;
    basico: number;
    adequado: number;
    avancado: number;
  };

  const byTurma = new Map<string, Acc>();

  const ensure = (name: string): Acc => {
    const key = turmaKey(name);
    let row = byTurma.get(key);
    if (!row) {
      row = {
        turma: key,
        avaliados: 0,
        notaLP: null,
        notaMAT: null,
        notaGeral: null,
        proficiencia: null,
        abaixo_do_basico: 0,
        basico: 0,
        adequado: 0,
        avancado: 0,
      };
      byTurma.set(key, row);
    }
    return row;
  };

  for (const item of payload.total_alunos?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.avaliados = asCount(item.avaliados);
    const shift = (item as { shift?: string }).shift;
    if (shift) row.shift = shift;
  }

  for (const item of notaPorDisc.GERAL?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.notaGeral = asNumber(item.nota);
    const shift = (item as { shift?: string }).shift;
    if (shift && !row.shift) row.shift = shift;
  }

  for (const item of profPorDisc.GERAL?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.proficiencia = asNumber(item.proficiencia);
    const shift = (item as { shift?: string }).shift;
    if (shift && !row.shift) row.shift = shift;
  }

  if (lpKey) {
    for (const item of notaPorDisc[lpKey]?.por_turma ?? []) {
      const row = ensure(item.turma);
      row.notaLP = asNumber(item.nota);
    }
  }
  if (matKey) {
    for (const item of notaPorDisc[matKey]?.por_turma ?? []) {
      const row = ensure(item.turma);
      row.notaMAT = asNumber(item.nota);
    }
  }

  // Prova só LP/MAT: GERAL da disciplina vira a coluna correspondente.
  if (discKind === 'LP' && !lpKey) {
    for (const item of notaPorDisc.GERAL?.por_turma ?? []) {
      const row = ensure(item.turma);
      if (row.notaLP == null) row.notaLP = asNumber(item.nota);
    }
  }
  if (discKind === 'MAT' && !matKey) {
    for (const item of notaPorDisc.GERAL?.por_turma ?? []) {
      const row = ensure(item.turma);
      if (row.notaMAT == null) row.notaMAT = asNumber(item.nota);
    }
  }

  for (const item of niveisGeral?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.abaixo_do_basico = asCount(item.abaixo_do_basico);
    row.basico = asCount(item.basico);
    row.adequado = asCount(item.adequado);
    row.avancado = asCount(item.avancado);
    const shift = (item as { shift?: string }).shift;
    if (shift && !row.shift) row.shift = shift;
  }

  const linhas: RawLinha[] = [];
  for (const row of byTurma.values()) {
    const turmaLabel = formatTurmaLabel(row.turma, row.shift);
    const mergeTurmaKey = `${normalizeText(row.turma)}::${normalizeText(row.shift ?? '')}`;

    let notaLP = row.notaLP;
    let notaMAT = row.notaMAT;
    let notaGeral = row.notaGeral;
    let proficiencia = row.proficiencia;

    if (mergeable) {
      // Na junção, nota/prof da disciplina = valor GERAL da prova mono-disciplina.
      if (discKind === 'LP') {
        notaLP = notaLP ?? notaGeral;
        notaMAT = null;
      } else if (discKind === 'MAT') {
        notaMAT = notaMAT ?? notaGeral;
        notaLP = null;
      }
      notaGeral = avg([notaLP, notaMAT]);
      // Proficiência da prova mono-disciplina será mesclada depois.
    } else {
      if (notaGeral == null) notaGeral = avg([notaLP, notaMAT]);
    }

    const nivel = mergeable
      ? null // definido após a junção
      : nivelFromCounts({
          abaixo_do_basico: row.abaixo_do_basico,
          basico: row.basico,
          adequado: row.adequado,
          avancado: row.avancado,
        }) ?? nivelFromProficiencia(proficiencia, serie);

    linhas.push({
      serie,
      turma: turmaLabel,
      shift: row.shift,
      avaliados: row.avaliados,
      notaLP,
      notaMAT,
      notaGeral,
      proficiencia,
      nivel,
      escolaId,
      escolaNome,
      municipioNome,
      avaliacaoId,
      avaliacaoTitulo,
      mergeable,
      discKind,
      mergeTurmaKey,
    });
  }

  return linhas;
}

function mergeSeparableLinhas(linhas: RawLinha[]): RelatorioTurmaLinha[] {
  // Grupo: escola + série + turma (mergeáveis LP/MAT)
  type Bucket = {
    serie: string;
    turma: string;
    shift?: string;
    avaliados: number;
    notaLP: number | null;
    notaMAT: number | null;
    profLP: number | null;
    profMAT: number | null;
    avaliadosLP: number;
    avaliadosMAT: number;
    fontes: string[];
  };

  const buckets = new Map<string, Bucket>();
  const standalone: RelatorioTurmaLinha[] = [];
  const standaloneSeen = new Set<string>();

  for (const line of linhas) {
    if (!line.mergeable || (line.discKind !== 'LP' && line.discKind !== 'MAT')) {
      const sk = `${normalizeText(line.serie)}::${line.mergeTurmaKey}`;
      const serieLabel = standaloneSeen.has(sk)
        ? `${line.serie} (${line.avaliacaoTitulo})`
        : line.serie;
      standaloneSeen.add(sk);
      standalone.push({
        serie: serieLabel,
        turma: line.turma,
        shift: line.shift,
        avaliados: line.avaliados,
        notaLP: line.notaLP,
        notaMAT: line.notaMAT,
        notaGeral: line.notaGeral,
        proficiencia: line.proficiencia,
        nivel: line.nivel,
      });
      continue;
    }

    const key = `${line.escolaId}::${normalizeText(line.serie)}::${line.mergeTurmaKey}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        serie: line.serie,
        turma: line.turma,
        shift: line.shift,
        avaliados: 0,
        notaLP: null,
        notaMAT: null,
        profLP: null,
        profMAT: null,
        avaliadosLP: 0,
        avaliadosMAT: 0,
        fontes: [],
      };
      buckets.set(key, bucket);
    }

    // Duas provas da mesma disciplina: não sobrescreve — vira standalone com série marcada.
    if (line.discKind === 'LP' && bucket.notaLP != null) {
      standalone.push({
        serie: `${line.serie} (${line.avaliacaoTitulo})`,
        turma: line.turma,
        shift: line.shift,
        avaliados: line.avaliados,
        notaLP: line.notaLP ?? line.notaGeral,
        notaMAT: null,
        notaGeral: line.notaLP ?? line.notaGeral,
        proficiencia: line.proficiencia,
        nivel: nivelFromProficiencia(line.proficiencia, line.serie),
      });
      continue;
    }
    if (line.discKind === 'MAT' && bucket.notaMAT != null) {
      standalone.push({
        serie: `${line.serie} (${line.avaliacaoTitulo})`,
        turma: line.turma,
        shift: line.shift,
        avaliados: line.avaliados,
        notaLP: null,
        notaMAT: line.notaMAT ?? line.notaGeral,
        notaGeral: line.notaMAT ?? line.notaGeral,
        proficiencia: line.proficiencia,
        nivel: nivelFromProficiencia(line.proficiencia, line.serie),
      });
      continue;
    }

    bucket.fontes.push(line.avaliacaoId);
    if (line.discKind === 'LP') {
      bucket.notaLP = line.notaLP ?? line.notaGeral;
      bucket.profLP = line.proficiencia;
      bucket.avaliadosLP = line.avaliados;
    } else {
      bucket.notaMAT = line.notaMAT ?? line.notaGeral;
      bucket.profMAT = line.proficiencia;
      bucket.avaliadosMAT = line.avaliados;
    }
    bucket.avaliados = Math.max(bucket.avaliadosLP, bucket.avaliadosMAT, line.avaliados);
    if (!bucket.shift && line.shift) bucket.shift = line.shift;
    // Preferir rótulo de turma mais completo.
    if (line.turma.length > bucket.turma.length) bucket.turma = line.turma;
  }

  const merged: RelatorioTurmaLinha[] = [];
  for (const bucket of buckets.values()) {
    const notaGeral = avg([bucket.notaLP, bucket.notaMAT]);
    const proficiencia = avg([bucket.profLP, bucket.profMAT]);
    merged.push({
      serie: bucket.serie,
      turma: bucket.turma,
      shift: bucket.shift,
      avaliados: bucket.avaliados,
      notaLP: bucket.notaLP,
      notaMAT: bucket.notaMAT,
      notaGeral,
      proficiencia,
      nivel: nivelFromProficiencia(proficiencia, bucket.serie),
    });
  }

  return [...merged, ...standalone];
}

function sortTurmas(a: RelatorioTurmaLinha, b: RelatorioTurmaLinha): number {
  const s = a.serie.localeCompare(b.serie, 'pt-BR', { numeric: true, sensitivity: 'base' });
  if (s !== 0) return s;
  return a.turma.localeCompare(b.turma, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

function buildEscolaFromLinhas(params: {
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  turmas: RelatorioTurmaLinha[];
  avisos?: string[];
  /** Médias oficiais de uma única prova combinada (opcional). */
  mediasOficiais?: {
    mediaLP: number | null;
    mediaMAT: number | null;
    mediaGeral: number | null;
    mediaProficiencia: number | null;
    nivelProficiencia: RelatorioTurmaNivelLabel | null;
  };
}): RelatorioTurmaEscola {
  const turmas = [...params.turmas].sort(sortTurmas);

  const useOficiais =
    params.mediasOficiais &&
    turmas.length > 0 &&
    params.mediasOficiais.mediaGeral != null;

  const mediaLP = useOficiais
    ? params.mediasOficiais!.mediaLP
    : weightedAvg(turmas.map((t) => ({ value: t.notaLP, weight: t.avaliados || 1 })));
  const mediaMAT = useOficiais
    ? params.mediasOficiais!.mediaMAT
    : weightedAvg(turmas.map((t) => ({ value: t.notaMAT, weight: t.avaliados || 1 })));
  const mediaGeral = useOficiais
    ? params.mediasOficiais!.mediaGeral
    : weightedAvg(turmas.map((t) => ({ value: t.notaGeral, weight: t.avaliados || 1 })));
  const mediaProficiencia = useOficiais
    ? params.mediasOficiais!.mediaProficiencia
    : weightedAvg(turmas.map((t) => ({ value: t.proficiencia, weight: t.avaliados || 1 })));

  let nivelProficiencia: RelatorioTurmaNivelLabel | null =
    useOficiais && params.mediasOficiais!.nivelProficiencia
      ? params.mediasOficiais!.nivelProficiencia
      : null;

  if (!nivelProficiencia && mediaProficiencia != null) {
    const serieRef = turmas[0]?.serie;
    nivelProficiencia = nivelFromProficiencia(mediaProficiencia, serieRef ?? '');
  }

  // Preferir nível predominante nas linhas quando não há oficial.
  if (!useOficiais && turmas.length > 0) {
    const counts = {
      abaixo_do_basico: 0,
      basico: 0,
      adequado: 0,
      avancado: 0,
    };
    for (const t of turmas) {
      if (t.nivel === 'Abaixo do Básico') counts.abaixo_do_basico += t.avaliados || 1;
      else if (t.nivel === 'Básico') counts.basico += t.avaliados || 1;
      else if (t.nivel === 'Adequado') counts.adequado += t.avaliados || 1;
      else if (t.nivel === 'Avançado') counts.avancado += t.avaliados || 1;
    }
    const fromRows = nivelFromCounts(counts);
    if (fromRows) nivelProficiencia = fromRows;
  }

  return {
    key: params.escolaId,
    escolaId: params.escolaId,
    escolaNome: params.escolaNome,
    municipioNome: params.municipioNome,
    totalTurmas: turmas.length,
    mediaLP,
    mediaMAT,
    mediaGeral,
    mediaProficiencia,
    nivelProficiencia,
    turmas,
    avisos: params.avisos?.length ? params.avisos : undefined,
  };
}

function mediasOficiaisFromPayload(payload: RelatorioCompleto): {
  mediaLP: number | null;
  mediaMAT: number | null;
  mediaGeral: number | null;
  mediaProficiencia: number | null;
  nivelProficiencia: RelatorioTurmaNivelLabel | null;
} {
  const notaPorDisc = payload.nota_geral?.por_disciplina ?? {};
  const profPorDisc = payload.proficiencia?.por_disciplina ?? {};
  const lpKey = findDiscKey(notaPorDisc, nomeDisciplinaEhPortugues);
  const matKey = findDiscKey(notaPorDisc, nomeDisciplinaEhMatematica);
  const niveis = payload.niveis_aprendizagem?.GERAL?.geral ?? payload.niveis_aprendizagem?.GERAL?.total_geral;

  return {
    mediaLP: lpKey ? asNumber(notaPorDisc[lpKey]?.media_geral) : null,
    mediaMAT: matKey ? asNumber(notaPorDisc[matKey]?.media_geral) : null,
    mediaGeral: asNumber(notaPorDisc.GERAL?.media_geral),
    mediaProficiencia: asNumber(profPorDisc.GERAL?.media_geral),
    nivelProficiencia: niveis
      ? nivelFromCounts({
          abaixo_do_basico: asCount(niveis.abaixo_do_basico),
          basico: asCount(niveis.basico),
          adequado: asCount(niveis.adequado),
          avancado: asCount(niveis.avancado),
        })
      : null,
  };
}

/**
 * Agrupa resultados de várias avaliações × escolas em um bloco por escola,
 * juntando provas separadas de LP/MAT do 1º e 2º ano.
 */
export function buildRelatorioTurmaEscolas(
  results: RelatorioTurmaFetchResult[]
): RelatorioTurmaEscola[] {
  const byEscola = new Map<
    string,
    {
      escolaId: string;
      escolaNome: string;
      municipioNome: string;
      rawLinhas: RawLinha[];
      avisos: string[];
      payloadsCombinados: RelatorioCompleto[];
      okCount: number;
    }
  >();

  const ensureEscola = (r: {
    escolaId: string;
    escolaNome: string;
    municipioNome: string;
  }) => {
    let entry = byEscola.get(r.escolaId);
    if (!entry) {
      entry = {
        escolaId: r.escolaId,
        escolaNome: r.escolaNome,
        municipioNome: r.municipioNome,
        rawLinhas: [],
        avisos: [],
        payloadsCombinados: [],
        okCount: 0,
      };
      byEscola.set(r.escolaId, entry);
    }
    return entry;
  };

  for (const result of results) {
    const entry = ensureEscola(result);
    if (!result.ok) {
      entry.avisos.push(`${result.avaliacaoTitulo}: ${result.error}`);
      continue;
    }

    entry.okCount += 1;
    // Normaliza níveis aninhados / por_turma do cartão-resposta (e digital legado).
    const payload = normalizeRelatorioCompletoForAnaliseUI(result.payload);

    if (payload.metadados) {
      const meta = payload.metadados as Record<string, unknown>;
      if (typeof meta.escola === 'string' && meta.escola.trim()) {
        entry.escolaNome = meta.escola.trim();
      }
      if (typeof meta.municipio === 'string' && meta.municipio.trim()) {
        entry.municipioNome = meta.municipio.trim();
      }
    }

    const linhas = extractLinhasFromPayload({
      payload,
      escolaId: result.escolaId,
      escolaNome: result.escolaNome,
      municipioNome: result.municipioNome,
      avaliacaoId: result.avaliacaoId,
      avaliacaoTitulo: result.avaliacaoTitulo,
    });
    entry.rawLinhas.push(...linhas);

    const series = resolveSeries(payload);
    const disciplinas = Array.isArray(payload.avaliacao?.disciplinas)
      ? payload.avaliacao.disciplinas
      : [];
    const discKind = resolveDiscKind(disciplinas);
    const isMergeable =
      series.length === 1 &&
      isSeriePrimeiroOuSegundoAno(series[0]) &&
      (discKind === 'LP' || discKind === 'MAT');
    if (!isMergeable) {
      entry.payloadsCombinados.push(payload);
    }
  }

  const escolas: RelatorioTurmaEscola[] = [];

  for (const entry of byEscola.values()) {
    if (entry.okCount === 0) {
      escolas.push({
        key: entry.escolaId,
        escolaId: entry.escolaId,
        escolaNome: entry.escolaNome,
        municipioNome: entry.municipioNome,
        totalTurmas: 0,
        mediaLP: null,
        mediaMAT: null,
        mediaGeral: null,
        mediaProficiencia: null,
        nivelProficiencia: null,
        turmas: [],
        avisos: entry.avisos,
        error: entry.avisos[0] || 'Sem dados para esta escola.',
      });
      continue;
    }

    const turmas = mergeSeparableLinhas(entry.rawLinhas);

    // Médias oficiais só quando há exatamente uma prova combinada e nenhuma junção.
    const onlyCombined =
      entry.payloadsCombinados.length === 1 &&
      entry.rawLinhas.every((l) => !l.mergeable);

    escolas.push(
      buildEscolaFromLinhas({
        escolaId: entry.escolaId,
        escolaNome: entry.escolaNome,
        municipioNome: entry.municipioNome,
        turmas,
        avisos: entry.avisos,
        mediasOficiais: onlyCombined
          ? mediasOficiaisFromPayload(entry.payloadsCombinados[0])
          : undefined,
      })
    );
  }

  return escolas.sort((a, b) => {
    const m = a.municipioNome.localeCompare(b.municipioNome, 'pt-BR');
    if (m !== 0) return m;
    return a.escolaNome.localeCompare(b.escolaNome, 'pt-BR');
  });
}

/** @deprecated Prefer buildRelatorioTurmaEscolas — mantido para chamadas pontuais. */
export function buildRelatorioTurmaSecao(params: {
  payload: RelatorioCompleto;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
}): RelatorioTurmaEscola {
  return buildRelatorioTurmaEscolas([
    {
      ok: true,
      payload: params.payload,
      escolaId: params.escolaId,
      escolaNome: params.escolaNome,
      municipioNome: params.municipioNome,
      avaliacaoId: params.avaliacaoId,
      avaliacaoTitulo: params.avaliacaoTitulo,
    },
  ])[0];
}

export function buildRelatorioTurmaSecaoErro(params: {
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
  error: string;
}): RelatorioTurmaEscola {
  return {
    key: params.escolaId,
    escolaId: params.escolaId,
    escolaNome: params.escolaNome,
    municipioNome: params.municipioNome,
    totalTurmas: 0,
    mediaLP: null,
    mediaMAT: null,
    mediaGeral: null,
    mediaProficiencia: null,
    nivelProficiencia: null,
    turmas: [],
    avisos: [`${params.avaliacaoTitulo}: ${params.error}`],
    error: params.error,
  };
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<R>(items.length);
  let next = 0;

  const workers = Array.from({ length: limit }, async () => {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) break;
      results[index] = await mapper(items[index], index);
    }
  });

  await Promise.all(workers);
  return results;
}
