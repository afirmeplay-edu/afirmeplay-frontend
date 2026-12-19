import type { RelatorioConsolidado } from '@/types/relatorio-consolidado';
import { escolasDoRelatorio } from '@/utils/reports/professoresResponsaveis';
import type { RelatorioConsolidadoCoverScope } from './drawCoverPage';

function isEscopoRedeFiltro(escola: string | undefined): boolean {
  const v = (escola ?? '').trim().toLowerCase();
  return !v || v === 'all' || v === 'todas' || v === 'rede';
}

function uniqueNonEmpty(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = (raw ?? '').trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/**
 * Monta o bloco de escopo impresso na capa a partir do relatório + título da UI.
 */
export function buildCoverScopeData(
  report: RelatorioConsolidado,
  opts: {
    scopeLabel: string;
    tituloAvaliacao?: string;
    /** Label do filtro Alunos (só online). Omitir se não existir. */
    alunosLabel?: string;
  }
): RelatorioConsolidadoCoverScope {
  const isEscopoRede = isEscopoRedeFiltro(report.filtros.escola);
  const escolaFiltroId = isEscopoRede ? 'all' : String(report.filtros.escola ?? '');
  const escolas = escolasDoRelatorio(report, escolaFiltroId, opts.scopeLabel).map((e) => e.nome);

  const alunosRaw = (report.filtros as { alunos?: string }).alunos;

  return {
    tituloAvaliacao: opts.tituloAvaliacao?.trim() || undefined,
    avaliacoes: uniqueNonEmpty(report.itens_selecionados?.map((item) => item.titulo)),
    municipioNome: (report.filtros.municipio_nome ?? '').trim(),
    isEscopoRede,
    escolas,
    series: uniqueNonEmpty(report.series_colunas?.map((s) => s.serie_nome)),
    /** Relatório Geral não filtra turma — escopo implícito. */
    turmas: 'all',
    alunos: typeof alunosRaw === 'string' && alunosRaw.trim() ? alunosRaw.trim() : undefined,
    alunosLabel: opts.alunosLabel?.trim() || undefined,
  };
}
