import type { jsPDF } from "jspdf";

/** Par rótulo/valor do bloco de identificação da capa. */
export type CoverIdentificationRow = [label: string, value: string];

export type MeasureCoverIdentificationParams = {
  doc: jsPDF;
  /** Largura máxima do valor (mm). */
  valueMaxWidth: number;
  rows: CoverIdentificationRow[];
  /** Fonte inicial do corpo (pt). Default 10. */
  fontSize?: number;
  /** Fonte mínima ao encolher (pt). Default 7. */
  minFontSize?: number;
  /** Altura máxima do conteúdo das linhas (mm). Se ultrapassar, reduz a fonte. */
  maxHeight?: number;
  /** Fator de altura de linha do jsPDF. Default 1.15. */
  lineHeightFactor?: number;
  /** Espaço extra entre campos (mm). Default 1.5. */
  rowGap?: number;
};

export type MeasuredCoverIdentification = {
  fontSize: number;
  lineHeightFactor: number;
  rowGap: number;
  wrapped: Array<{ label: string; lines: string[] }>;
  /** Altura total do conteúdo (linhas + gaps), sem título do card. */
  contentHeight: number;
  /** Altura de uma linha de texto na fonte escolhida (mm). */
  lineStep: number;
};

function wrapRows(
  doc: jsPDF,
  rows: CoverIdentificationRow[],
  valueMaxWidth: number,
  fontSize: number
): Array<{ label: string; lines: string[] }> {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(fontSize);
  return rows.map(([label, value]) => {
    const text = (value ?? "").trim() || "—";
    const lines = doc.splitTextToSize(text, valueMaxWidth) as string[];
    return { label, lines: lines.length > 0 ? lines : ["—"] };
  });
}

function contentHeightOf(
  wrapped: Array<{ label: string; lines: string[] }>,
  lineStep: number,
  rowGap: number
): number {
  return wrapped.reduce(
    (acc, row) => acc + Math.max(1, row.lines.length) * lineStep + rowGap,
    0
  );
}

/**
 * Mede o bloco de identificação após quebra de linha.
 * Se `maxHeight` for informado e o conteúdo não couber, reduz a fonte até `minFontSize`.
 */
export function measureCoverIdentificationBlock(
  params: MeasureCoverIdentificationParams
): MeasuredCoverIdentification {
  const {
    doc,
    valueMaxWidth,
    rows,
    fontSize: startFont = 10,
    minFontSize = 7,
    maxHeight,
    lineHeightFactor = 1.15,
    rowGap = 1.5,
  } = params;

  let fontSize = startFont;
  let wrapped = wrapRows(doc, rows, valueMaxWidth, fontSize);
  let lineStep = (fontSize * lineHeightFactor * 25.4) / 72;
  let contentHeight = contentHeightOf(wrapped, lineStep, rowGap);

  if (typeof maxHeight === "number" && maxHeight > 0) {
    while (contentHeight > maxHeight && fontSize > minFontSize) {
      fontSize = Math.max(minFontSize, fontSize - 0.5);
      wrapped = wrapRows(doc, rows, valueMaxWidth, fontSize);
      lineStep = (fontSize * lineHeightFactor * 25.4) / 72;
      contentHeight = contentHeightOf(wrapped, lineStep, rowGap);
    }
  }

  return {
    fontSize,
    lineHeightFactor,
    rowGap,
    wrapped,
    contentHeight,
    lineStep,
  };
}

export type DrawCoverIdentificationParams = {
  doc: jsPDF;
  /** X do rótulo (mm). */
  labelX: number;
  /** X do valor (mm). */
  valueX: number;
  /** Baseline Y da primeira linha (mm). */
  startY: number;
  measured: MeasuredCoverIdentification;
  labelColor?: [number, number, number];
  valueColor?: [number, number, number];
};

/**
 * Desenha o bloco já medido. Retorna o Y após a última linha (+ último gap implícito removido).
 */
export function drawCoverIdentificationBlock(
  params: DrawCoverIdentificationParams
): number {
  const {
    doc,
    labelX,
    valueX,
    startY,
    measured,
    labelColor = [124, 62, 237],
    valueColor = [31, 41, 55],
  } = params;

  const { fontSize, lineHeightFactor, rowGap, wrapped, lineStep } = measured;
  let y = startY;

  doc.setFontSize(fontSize);
  for (const row of wrapped) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...labelColor);
    doc.text(row.label, labelX, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...valueColor);
    doc.text(row.lines, valueX, y, { lineHeightFactor });
    y += Math.max(1, row.lines.length) * lineStep + rowGap;
  }

  return y;
}

/** Junta nomes em português: "A", "A e B", "A, B e C". */
export function joinCoverNames(items: string[]): string {
  const list = items.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} e ${list[1]}`;
  return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

/**
 * Lista até `maxItems` nomes; se houver mais, anexa "e +N" (padrão legado joinPtList).
 */
export function joinCoverNamesLimited(items: string[], maxItems: number): string {
  const list = items.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return "";
  if (list.length <= maxItems) return joinCoverNames(list);
  const shown = list.slice(0, maxItems);
  const rest = list.length - maxItems;
  return `${shown.join(", ")} e +${rest}`;
}

export type CoverNameListOptions = {
  /** Quantidade máxima de nomes antes do overflow. Default 3. */
  maxNames?: number;
  /**
   * - `count`: "N escolas selecionadas" (padrão escolas/séries/turmas)
   * - `list`: primeiros maxNames + "e +N" (legado joinPtList / Consolidado)
   * - `e_mais`: "A, B e C e mais N" (padrão avaliações)
   */
  whenOverMax?: "count" | "list" | "e_mais";
};

/**
 * Escola na capa:
 * - rede / sem filtro → "Todas as escolas (rede municipal)"
 * - até maxNames (default 3) → nomes completos
 * - acima → conforme whenOverMax (default `count`)
 */
export function formatCoverSchoolValue(
  schools: string[] | "all" | null | undefined,
  options?: CoverNameListOptions
): string | undefined {
  if (schools == null) return undefined;
  if (schools === "all") return "Todas as escolas (rede municipal)";
  const list = schools.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return "Todas as escolas (rede municipal)";
  const maxNames = options?.maxNames ?? 3;
  const whenOverMax = options?.whenOverMax ?? "count";
  if (list.length <= maxNames) return joinCoverNames(list);
  if (whenOverMax === "list") return joinCoverNamesLimited(list, maxNames);
  return `${list.length} escolas selecionadas`;
}

export function formatCoverSeriesValue(
  series: string[] | "all" | null | undefined,
  options?: CoverNameListOptions
): string | undefined {
  if (series == null) return undefined;
  if (series === "all") return "Todas as séries";
  const list = series.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return "Todas as séries";
  const maxNames = options?.maxNames ?? 3;
  const whenOverMax = options?.whenOverMax ?? "count";
  if (list.length <= maxNames) return joinCoverNames(list);
  if (whenOverMax === "list") return joinCoverNamesLimited(list, maxNames);
  return `${list.length} séries selecionadas`;
}

export function formatCoverClassValue(
  classes: string[] | "all" | null | undefined,
  options?: CoverNameListOptions
): string | undefined {
  if (classes == null) return undefined;
  if (classes === "all") return "Todas as turmas";
  const list = classes.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return "Todas as turmas";
  const maxNames = options?.maxNames ?? 3;
  const whenOverMax = options?.whenOverMax ?? "count";
  if (list.length <= maxNames) return joinCoverNames(list);
  if (whenOverMax === "list") return joinCoverNamesLimited(list, maxNames);
  return `${list.length} turmas selecionadas`;
}

/**
 * Avaliações / gabaritos: até maxNames (default 3) títulos; overflow conforme whenOverMax (default `e_mais`).
 */
export function formatCoverEvaluationValue(
  titles: string[] | null | undefined,
  options?: CoverNameListOptions
): string | undefined {
  if (titles == null) return undefined;
  const list = titles.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return undefined;
  const maxNames = options?.maxNames ?? 3;
  const whenOverMax = options?.whenOverMax ?? "e_mais";
  if (list.length <= maxNames) return joinCoverNames(list);
  if (whenOverMax === "list") return joinCoverNamesLimited(list, maxNames);
  if (whenOverMax === "count") return `${list.length} avaliações selecionadas`;
  const shown = list.slice(0, maxNames);
  const rest = list.length - maxNames;
  return `${joinCoverNames(shown)} e mais ${rest}`;
}

export function formatCoverGeneratedAt(date: Date = new Date()): string {
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type BuildCoverIdentificationInput = {
  municipio?: string | null;
  /** Lista de escolas, "all" para rede, ou omitir. */
  escolas?: string[] | "all" | null;
  series?: string[] | "all" | null;
  turmas?: string[] | "all" | null;
  /** Títulos de avaliação (online) ou gabarito (cartão). */
  avaliacoes?: string[] | null;
  /** Rótulo do campo de instrumento (default "Avaliação"). */
  avaliacaoLabel?: string;
  /** Só incluir se o relatório tiver o filtro de alunos. */
  alunos?: string | null;
  /** Incluir "Gerado em" (default false — muitas capas já têm na faixa). */
  includeGeneratedAt?: boolean;
  generatedAt?: Date;
  /** Linhas extras já formatadas (ex.: Tipo de área, Data, Período). */
  extraRows?: CoverIdentificationRow[];
};

/**
 * Monta as linhas padrão. Campos ausentes são omitidos (não gera "—").
 */
export function buildCoverIdentificationRows(
  input: BuildCoverIdentificationInput
): CoverIdentificationRow[] {
  const rows: CoverIdentificationRow[] = [];

  const municipio = input.municipio?.trim();
  if (municipio) rows.push(["Município", municipio]);

  const escola = formatCoverSchoolValue(input.escolas);
  if (escola) rows.push(["Escola", escola]);

  const serie = formatCoverSeriesValue(input.series);
  if (serie) rows.push(["Série", serie]);

  const turma = formatCoverClassValue(input.turmas);
  if (turma) rows.push(["Turma", turma]);

  const avaliacao = formatCoverEvaluationValue(input.avaliacoes);
  if (avaliacao) {
    rows.push([input.avaliacaoLabel?.trim() || "Avaliação", avaliacao]);
  }

  const alunos = input.alunos?.trim();
  if (alunos) rows.push(["Alunos", alunos]);

  if (input.extraRows?.length) {
    for (const [label, value] of input.extraRows) {
      if (label?.trim() && value?.trim()) rows.push([label.trim(), value.trim()]);
    }
  }

  if (input.includeGeneratedAt) {
    rows.push(["Gerado em", formatCoverGeneratedAt(input.generatedAt)]);
  }

  return rows;
}
