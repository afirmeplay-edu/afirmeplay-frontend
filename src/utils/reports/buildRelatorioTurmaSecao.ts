import type { RelatorioCompleto } from '@/types/evaluation-results';
import type { RelatorioTurmaLinha, RelatorioTurmaSecao } from '@/types/relatorio-turma';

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

export function buildRelatorioTurmaSecao(params: {
  payload: RelatorioCompleto;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
}): RelatorioTurmaSecao {
  const { payload, escolaId, escolaNome, municipioNome, avaliacaoId, avaliacaoTitulo } = params;
  const meta = (payload.metadados ?? {}) as Record<string, unknown>;
  const escolaFromMeta =
    typeof meta.escola === 'string' && meta.escola.trim() ? meta.escola.trim() : escolaNome;
  const municipioFromMeta =
    typeof meta.municipio === 'string' && meta.municipio.trim()
      ? meta.municipio.trim()
      : municipioNome;
  const titulo =
    payload.avaliacao?.titulo?.trim() ||
    avaliacaoTitulo ||
    'Avaliação';

  const notaGeral = payload.nota_geral?.por_disciplina?.GERAL;
  const profGeral = payload.proficiencia?.por_disciplina?.GERAL;
  const niveisGeral = payload.niveis_aprendizagem?.GERAL;
  const participacaoGeral = payload.total_alunos?.total_geral;

  const byTurma = new Map<string, RelatorioTurmaLinha>();

  const ensure = (name: string): RelatorioTurmaLinha => {
    const key = turmaKey(name);
    let row = byTurma.get(key);
    if (!row) {
      row = {
        turma: key,
        matriculados: 0,
        avaliados: 0,
        percentual: 0,
        nota: null,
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
    row.matriculados = asCount(item.matriculados);
    row.avaliados = asCount(item.avaliados);
    row.percentual = asNumber(item.percentual) ?? 0;
    const shift = (item as { shift?: string }).shift;
    if (shift) row.shift = shift;
  }

  for (const item of notaGeral?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.nota = asNumber(item.nota);
    const shift = (item as { shift?: string }).shift;
    if (shift && !row.shift) row.shift = shift;
  }

  for (const item of profGeral?.por_turma ?? []) {
    const row = ensure(item.turma);
    row.proficiencia = asNumber(item.proficiencia);
    const shift = (item as { shift?: string }).shift;
    if (shift && !row.shift) row.shift = shift;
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

  const turmas = Array.from(byTurma.values()).sort((a, b) =>
    a.turma.localeCompare(b.turma, 'pt-BR', { numeric: true, sensitivity: 'base' })
  );

  const disciplinasExtra = Object.keys(payload.nota_geral?.por_disciplina ?? {})
    .filter((d) => d.toUpperCase() !== 'GERAL')
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const porDisciplina: RelatorioTurmaSecao['porDisciplina'] = {};
  for (const disciplina of disciplinasExtra) {
    const mapa: Record<string, { nota: number | null; proficiencia: number | null }> = {};
    for (const item of payload.nota_geral?.por_disciplina?.[disciplina]?.por_turma ?? []) {
      const key = turmaKey(item.turma);
      mapa[key] = { nota: asNumber(item.nota), proficiencia: null };
    }
    for (const item of payload.proficiencia?.por_disciplina?.[disciplina]?.por_turma ?? []) {
      const key = turmaKey(item.turma);
      const prev = mapa[key] ?? { nota: null, proficiencia: null };
      mapa[key] = { ...prev, proficiencia: asNumber(item.proficiencia) };
    }
    porDisciplina[disciplina] = mapa;
  }

  return {
    key: `${escolaId}::${avaliacaoId}`,
    escolaId,
    escolaNome: escolaFromMeta,
    municipioNome: municipioFromMeta,
    avaliacaoId,
    avaliacaoTitulo: titulo,
    mediaNotaGeral: asNumber(notaGeral?.media_geral),
    mediaProficienciaGeral: asNumber(profGeral?.media_geral),
    participacao: participacaoGeral
      ? {
          matriculados: asCount(participacaoGeral.matriculados),
          avaliados: asCount(participacaoGeral.avaliados),
          percentual: asNumber(participacaoGeral.percentual) ?? 0,
        }
      : null,
    turmas,
    disciplinasExtra,
    porDisciplina,
  };
}

export function buildRelatorioTurmaSecaoErro(params: {
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
  error: string;
}): RelatorioTurmaSecao {
  return {
    key: `${params.escolaId}::${params.avaliacaoId}`,
    escolaId: params.escolaId,
    escolaNome: params.escolaNome,
    municipioNome: params.municipioNome,
    avaliacaoId: params.avaliacaoId,
    avaliacaoTitulo: params.avaliacaoTitulo,
    error: params.error,
    mediaNotaGeral: null,
    mediaProficienciaGeral: null,
    participacao: null,
    turmas: [],
    disciplinasExtra: [],
    porDisciplina: {},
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
