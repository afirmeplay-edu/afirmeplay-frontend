import type { jsPDF } from 'jspdf';
import type { PdfImageAsset } from '@/utils/pdfCityBranding';
import { drawMunicipalLogoTopCenter } from '@/utils/pdfCityBranding';
import {
  formatCoverClassValue,
  formatCoverEvaluationValue,
  formatCoverSchoolValue,
  formatCoverSeriesValue,
} from '@/services/reports/coverIdentificationBlock';
import { labelResultadosAlunosFiltro } from '@/constants/resultadosAlunosFiltro';
import { sanitizePdfText } from './pdfText';

/** Paleta alinhada aos relatórios institucionais do projeto. */
export const RELATORIO_CONSOLIDADO_PDF_COLORS = {
  primary: [124, 62, 237] as [number, number, number],
  primaryLight: [233, 213, 255] as [number, number, number],
  decor: [245, 243, 255] as [number, number, number],
  textDark: [17, 24, 39] as [number, number, number],
  textGray: [107, 114, 128] as [number, number, number],
  pillBg: [243, 244, 246] as [number, number, number],
  lineMuted: [209, 213, 219] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
};

export type RelatorioConsolidadoCoverScope = {
  /** Título customizado informado na UI (opcional). */
  tituloAvaliacao?: string;
  /** Títulos das avaliações/gabaritos selecionados. */
  avaliacoes: string[];
  municipioNome: string;
  isEscopoRede: boolean;
  /** Nomes das escolas do recorte. */
  escolas: string[];
  /** Séries do consolidado. */
  series: string[];
  /** "all" = todas as turmas (sem filtro de turma neste relatório). */
  turmas?: string[] | 'all';
  /** Valor bruto do filtro de alunos (regular / adap / etc.), quando existir. */
  alunos?: string;
  /** Label do filtro Alunos, se aplicável. */
  alunosLabel?: string;
};

export type RelatorioConsolidadoCoverParams = {
  /** Nome da prefeitura / instituição (vazio = não exibir). */
  institutionName?: string;
  /** REDE ou nome da escola. */
  scopeLabel: string;
  year?: number;
  logo: PdfImageAsset | null;
  /** Detalhes do escopo impresso abaixo do pill. */
  scope?: RelatorioConsolidadoCoverScope;
};

function formatCoverUpper(value: string): string {
  return value.trim().toLocaleUpperCase('pt-BR');
}

function drawDecorativeArcs(doc: jsPDF, pageW: number, pageH: number): void {
  const { decor } = RELATORIO_CONSOLIDADO_PDF_COLORS;
  doc.setFillColor(...decor);
  doc.circle(pageW + 12, -18, 72, 'F');
  doc.circle(-14, pageH + 22, 58, 'F');
}

function drawLogoCard(
  doc: jsPDF,
  pageW: number,
  y: number,
  logo: PdfImageAsset
): number {
  const maxW = 58;
  const maxH = 30;
  let lw = maxW;
  let lh = (logo.ih / logo.iw) * lw;
  if (lh > maxH) {
    lh = maxH;
    lw = (logo.iw / logo.ih) * lh;
  }

  const pad = 5;
  const cardW = lw + pad * 2;
  const cardH = lh + pad * 2;
  const cardX = (pageW - cardW) / 2;

  doc.setFillColor(...RELATORIO_CONSOLIDADO_PDF_COLORS.white);
  doc.setDrawColor(236, 236, 240);
  doc.setLineWidth(0.25);
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(cardX, y, cardW, cardH, 2.5, 2.5, 'FD');
  } else {
    doc.rect(cardX, y, cardW, cardH, 'FD');
  }

  doc.addImage(logo.dataUrl, 'PNG', cardX + pad, y + pad, lw, lh);
  return y + cardH + 10;
}

type ScopeCompactFlags = {
  /** Troca a lista de avaliações por "N avaliações selecionadas". */
  avaliacoesAsCount?: boolean;
  /** Troca a lista de escolas por "N escolas selecionadas". */
  escolasAsCount?: boolean;
};

/**
 * Linhas do bloco ESCOPO.
 * Limites de nomes = legado joinPtList: avaliações até 6, escolas até 10 (rede) / 6 (escola), séries até 12.
 */
function buildScopeRows(
  scope: RelatorioConsolidadoCoverScope,
  compact: ScopeCompactFlags = {}
): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];

  if (scope.tituloAvaliacao) {
    rows.push({ label: 'Título', value: scope.tituloAvaliacao });
  }

  const avaliacoesValue = compact.avaliacoesAsCount
    ? scope.avaliacoes.length > 0
      ? `${scope.avaliacoes.length} avaliações selecionadas`
      : undefined
    : formatCoverEvaluationValue(scope.avaliacoes, {
        maxNames: 6,
        whenOverMax: 'list',
      });
  if (avaliacoesValue) {
    rows.push({
      label: scope.avaliacoes.length > 1 || compact.avaliacoesAsCount ? 'Avaliações' : 'Avaliação',
      value: avaliacoesValue,
    });
  }

  if (scope.municipioNome) {
    rows.push({ label: 'Município', value: scope.municipioNome });
  }

  rows.push({
    label: 'Escopo',
    value: scope.isEscopoRede ? 'Municipal (rede)' : 'Escola',
  });

  const escolasInput: string[] | 'all' | undefined = scope.isEscopoRede
    ? scope.escolas.length > 0
      ? scope.escolas
      : 'all'
    : scope.escolas.length > 0
      ? scope.escolas
      : undefined;

  const escolasValue = compact.escolasAsCount
    ? scope.escolas.length > 0
      ? `${scope.escolas.length} escolas selecionadas`
      : formatCoverSchoolValue(escolasInput)
    : formatCoverSchoolValue(escolasInput, {
        maxNames: scope.isEscopoRede ? 10 : 6,
        whenOverMax: 'list',
      });
  if (escolasValue) {
    rows.push({
      label: scope.isEscopoRede || scope.escolas.length > 1 || compact.escolasAsCount ? 'Escolas' : 'Escola',
      value: escolasValue,
    });
  }

  const seriesValue = formatCoverSeriesValue(
    scope.series.length > 0 ? scope.series : 'all',
    { maxNames: 12, whenOverMax: 'list' }
  );
  if (seriesValue) {
    rows.push({
      label: scope.series.length > 1 ? 'Séries' : 'Série',
      value: seriesValue,
    });
  }

  const turmasValue = formatCoverClassValue(scope.turmas ?? 'all');
  if (turmasValue) {
    rows.push({ label: 'Turma', value: turmasValue });
  }

  const alunosValue =
    scope.alunosLabel?.trim() ||
    (scope.alunos?.trim() ? labelResultadosAlunosFiltro(scope.alunos.trim()) : '');
  if (alunosValue) {
    rows.push({ label: 'Alunos', value: alunosValue });
  }

  return rows;
}

function measureScopeRows(
  doc: jsPDF,
  rows: Array<{ label: string; value: string }>,
  valueW: number,
  fontSize: number,
  padY: number
): { measured: Array<{ label: string; lines: string[] }>; contentH: number; lineH: number } {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  const lineH = (fontSize * 1.15 * 25.4) / 72;
  const measured: Array<{ label: string; lines: string[] }> = [];
  let contentH = 5;
  for (const row of rows) {
    const lines = doc.splitTextToSize(sanitizePdfText(row.value), valueW) as string[];
    measured.push({ label: row.label, lines });
    contentH += Math.max(1, lines.length) * lineH + 2.2;
  }
  contentH += padY;
  return { measured, contentH, lineH };
}

function drawScopeBlock(
  doc: jsPDF,
  pageW: number,
  startY: number,
  maxBottomY: number,
  scope: RelatorioConsolidadoCoverScope
): number {
  const { primary, textDark, textGray, pillBg, lineMuted } = RELATORIO_CONSOLIDADO_PDF_COLORS;

  const boxX = 28;
  const boxW = pageW - 56;
  const padX = 8;
  const padY = 6;
  const labelW = 28;
  const valueW = boxW - padX * 2 - labelW - 2;
  const available = Math.max(24, maxBottomY - startY);
  const maxBoxH = available - 2;
  if (maxBoxH < 22) return startY;

  const minFont = 7;
  let fontSize = 8;
  let compact: ScopeCompactFlags = {};
  let rows = buildScopeRows(scope, compact);
  if (!rows.length) return startY;

  let { measured, contentH, lineH } = measureScopeRows(doc, rows, valueW, fontSize, padY);

  const fits = () => contentH + padY <= maxBoxH;

  // 1) Reduz fonte até 7 pt
  while (!fits() && fontSize > minFont) {
    fontSize = Math.max(minFont, fontSize - 0.5);
    ({ measured, contentH, lineH } = measureScopeRows(doc, rows, valueW, fontSize, padY));
  }

  // 2) Se ainda não couber: avaliações → contagem; depois escolas → contagem
  if (!fits()) {
    compact = { ...compact, avaliacoesAsCount: true };
    rows = buildScopeRows(scope, compact);
    ({ measured, contentH, lineH } = measureScopeRows(doc, rows, valueW, fontSize, padY));
  }
  if (!fits()) {
    compact = { ...compact, escolasAsCount: true };
    rows = buildScopeRows(scope, compact);
    ({ measured, contentH, lineH } = measureScopeRows(doc, rows, valueW, fontSize, padY));
  }

  // Altura do retângulo = conteúdo medido, nunca além de maxBottomY
  const boxH = Math.min(maxBoxH, contentH + padY);
  if (boxH < 22) return startY;

  doc.setFillColor(...pillBg);
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(boxX, startY, boxW, boxH, 3, 3, 'F');
  } else {
    doc.rect(boxX, startY, boxW, boxH, 'F');
  }

  doc.setFillColor(...primary);
  doc.rect(boxX, startY, 2.2, boxH, 'F');

  const contentBottom = startY + boxH - 3;
  let y = startY + padY + 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(...primary);
  doc.text('ESCOPO IMPRESSO', boxX + padX, y);
  y += 5;

  doc.setDrawColor(...lineMuted);
  doc.setLineWidth(0.25);
  doc.line(boxX + padX, y, boxX + boxW - padX, y);
  y += 4.5;

  for (const row of measured) {
    const rowH = row.lines.length * lineH + 2.2;
    if (y + rowH - 2.2 > contentBottom) break;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.max(7, fontSize - 0.5));
    doc.setTextColor(...primary);
    doc.text(`${row.label}:`, boxX + padX, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...textDark);
    const maxLines = Math.max(1, Math.floor((contentBottom - y) / lineH));
    const linesToDraw = row.lines.slice(0, maxLines);
    doc.text(linesToDraw, boxX + padX + labelW, y);
    y += linesToDraw.length * lineH + 2.2;
  }

  doc.setTextColor(...textGray);
  return startY + boxH + 6;
}

/**
 * Capa do Relatório de Avaliação Diagnóstica (layout institucional).
 */
export function drawRelatorioConsolidadoCoverPage(
  doc: jsPDF,
  params: RelatorioConsolidadoCoverParams
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const centerX = pageW / 2;
  const { primary, primaryLight, textDark, textGray, pillBg, lineMuted } =
    RELATORIO_CONSOLIDADO_PDF_COLORS;

  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  drawDecorativeArcs(doc, pageW, pageH);

  const topBarH = 7;
  doc.setFillColor(...primary);
  doc.rect(0, 0, pageW, topBarH, 'F');

  const hasScope = Boolean(params.scope);
  let y = topBarH + (hasScope ? 14 : 22);

  if (params.logo) {
    y = drawLogoCard(doc, pageW, y, params.logo);
    if (hasScope) y -= 2;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...primary);
    doc.text('AFIRME PLAY', centerX, y + 8, { align: 'center' });
    y += hasScope ? 18 : 22;
  }

  const institution = formatCoverUpper(params.institutionName ?? '');
  if (institution) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...textGray);
    const instLines = doc.splitTextToSize(institution, pageW - 36) as string[];
    doc.text(instLines, centerX, y, { align: 'center' });
    y += instLines.length * 4.8 + (hasScope ? 6 : 10);
  } else {
    y += 4;
  }

  const accentW = 32;
  doc.setFillColor(...primary);
  doc.rect(centerX - accentW / 2, y, accentW, 1.4, 'F');
  y += hasScope ? 12 : 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...textDark);
  doc.text('RELATÓRIO DE AVALIAÇÃO', centerX, y, { align: 'center' });
  y += 11;

  doc.setFontSize(17);
  doc.setTextColor(...primary);
  doc.text('DIAGNÓSTICA', centerX, y, { align: 'center' });
  y += hasScope ? 12 : 18;

  // Pill do escopo — multi-linha, sem cortar o nome da escola
  const scope = formatCoverUpper(params.scopeLabel || 'REDE');
  const pillMaxW = pageW - 48;
  let pillFont = 12;
  const pillMinFont = 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(pillFont);
  let scopeLines = doc.splitTextToSize(scope, pillMaxW - 16) as string[];
  while (scopeLines.length > 3 && pillFont > pillMinFont) {
    pillFont = Math.max(pillMinFont, pillFont - 0.5);
    doc.setFontSize(pillFont);
    scopeLines = doc.splitTextToSize(scope, pillMaxW - 16) as string[];
  }
  const pillLineH = (pillFont * 1.15 * 25.4) / 72;
  const pillPadY = 4;
  const pillH = Math.max(14, scopeLines.length * pillLineH + pillPadY * 2);
  const longestLineW = Math.max(
    ...scopeLines.map((ln) => doc.getTextWidth(ln)),
    40
  );
  const pillW = Math.min(pillMaxW, Math.max(72, longestLineW + 28));
  const pillX = (pageW - pillW) / 2;

  doc.setFillColor(...pillBg);
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(pillX, y, pillW, pillH, 3.5, 3.5, 'F');
  } else {
    doc.rect(pillX, y, pillW, pillH, 'F');
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(pillFont);
  doc.setTextColor(...textDark);
  const pillTextY = y + pillPadY + pillLineH * 0.75;
  doc.text(scopeLines, centerX, pillTextY, { align: 'center', lineHeightFactor: 1.15 });
  y += pillH + (hasScope ? 10 : 14);

  const year = String(params.year ?? new Date().getFullYear());
  const yearY = pageH - 32;
  const scopeMaxBottom = yearY - 10;

  if (params.scope) {
    drawScopeBlock(doc, pageW, y, scopeMaxBottom, params.scope);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...textDark);
  const yearW = doc.getTextWidth(year);
  const gap = 10;

  doc.setDrawColor(...lineMuted);
  doc.setLineWidth(0.35);
  doc.line(42, yearY, centerX - yearW / 2 - gap, yearY);
  doc.line(centerX + yearW / 2 + gap, yearY, pageW - 42, yearY);
  doc.text(year, centerX, yearY, { align: 'center', baseline: 'middle' });

  const bottomBarH = 7;
  doc.setFillColor(...primaryLight);
  doc.rect(0, pageH - bottomBarH, pageW, bottomBarH, 'F');
}

/** Desenha logo centralizado sem card (uso em páginas internas futuras). */
export function drawRelatorioConsolidadoHeaderLogo(
  doc: jsPDF,
  pageW: number,
  y: number,
  logo: PdfImageAsset | null
): number {
  if (!logo) return y;
  return drawMunicipalLogoTopCenter(doc, pageW, y, logo, 40, 18);
}
