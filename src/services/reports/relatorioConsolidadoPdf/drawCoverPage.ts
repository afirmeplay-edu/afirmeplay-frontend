import type { jsPDF } from 'jspdf';
import type { PdfImageAsset } from '@/utils/pdfCityBranding';
import { drawMunicipalLogoTopCenter } from '@/utils/pdfCityBranding';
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

function joinPtList(items: string[], maxItems = 8): string {
  const list = items.map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return '—';
  if (list.length <= maxItems) {
    if (list.length === 1) return list[0];
    if (list.length === 2) return `${list[0]} e ${list[1]}`;
    return `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}`;
  }
  const shown = list.slice(0, maxItems);
  const rest = list.length - maxItems;
  return `${shown.join(', ')} e +${rest}`;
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

function buildScopeRows(scope: RelatorioConsolidadoCoverScope): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [];

  if (scope.tituloAvaliacao) {
    rows.push({ label: 'Título', value: scope.tituloAvaliacao });
  }

  rows.push({
    label: scope.avaliacoes.length > 1 ? 'Avaliações' : 'Avaliação',
    value: joinPtList(scope.avaliacoes, 6),
  });

  if (scope.municipioNome) {
    rows.push({ label: 'Município', value: scope.municipioNome });
  }

  rows.push({
    label: 'Escopo',
    value: scope.isEscopoRede ? 'Municipal (rede)' : 'Escola',
  });

  if (scope.isEscopoRede) {
    rows.push({
      label: 'Escolas',
      value:
        scope.escolas.length > 0
          ? joinPtList(scope.escolas, 10)
          : 'Todas as escolas do município',
    });
  } else if (scope.escolas.length > 0) {
    rows.push({
      label: scope.escolas.length > 1 ? 'Escolas' : 'Escola',
      value: joinPtList(scope.escolas, 6),
    });
  }

  if (scope.series.length > 0) {
    rows.push({
      label: scope.series.length > 1 ? 'Séries' : 'Série',
      value: joinPtList(scope.series, 12),
    });
  }

  return rows;
}

function drawScopeBlock(
  doc: jsPDF,
  pageW: number,
  startY: number,
  maxBottomY: number,
  scope: RelatorioConsolidadoCoverScope
): number {
  const { primary, textDark, textGray, pillBg, lineMuted } = RELATORIO_CONSOLIDADO_PDF_COLORS;
  const rows = buildScopeRows(scope);
  if (!rows.length) return startY;

  const boxX = 28;
  const boxW = pageW - 56;
  const padX = 8;
  const padY = 6;
  const labelW = 28;
  const valueW = boxW - padX * 2 - labelW - 2;
  const lineH = 3.8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  let contentH = 5;
  const measured: Array<{ label: string; lines: string[] }> = [];
  for (const row of rows) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const lines = doc.splitTextToSize(sanitizePdfText(row.value), valueW) as string[];
    measured.push({ label: row.label, lines });
    contentH += Math.max(1, lines.length) * lineH + 2.2;
  }
  contentH += padY;

  const available = maxBottomY - startY;
  if (contentH + padY > available) {
    // Compacta: reduz linhas extras mantendo o bloco visível.
    while (measured.length > 3 && contentH + padY > available) {
      measured.pop();
      contentH = 5 + padY;
      for (const row of measured) {
        contentH += Math.max(1, row.lines.length) * lineH + 2.2;
      }
    }
  }

  const boxH = Math.min(available - 2, contentH + padY);
  if (boxH < 22) return startY;

  doc.setFillColor(...pillBg);
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(boxX, startY, boxW, boxH, 3, 3, 'F');
  } else {
    doc.rect(boxX, startY, boxW, boxH, 'F');
  }

  doc.setFillColor(...primary);
  doc.rect(boxX, startY, 2.2, boxH, 'F');

  let y = startY + padY + 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...primary);
  doc.text('ESCOPO IMPRESSO', boxX + padX, y);
  y += 5;

  doc.setDrawColor(...lineMuted);
  doc.setLineWidth(0.25);
  doc.line(boxX + padX, y, boxX + boxW - padX, y);
  y += 4.5;

  for (const row of measured) {
    if (y + lineH > startY + boxH - 3) break;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...primary);
    doc.text(`${row.label}:`, boxX + padX, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...textDark);
    const maxLines = Math.max(
      1,
      Math.floor((startY + boxH - 3 - y) / lineH)
    );
    const lines = row.lines.slice(0, maxLines);
    doc.text(lines, boxX + padX + labelW, y);
    y += lines.length * lineH + 2.2;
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

  const scope = formatCoverUpper(params.scopeLabel || 'REDE');
  const pillW = Math.min(pageW - 48, Math.max(72, doc.getTextWidth(scope) + 28));
  const pillH = 14;
  const pillX = (pageW - pillW) / 2;

  doc.setFillColor(...pillBg);
  if (typeof doc.roundedRect === 'function') {
    doc.roundedRect(pillX, y, pillW, pillH, 3.5, 3.5, 'F');
  } else {
    doc.rect(pillX, y, pillW, pillH, 'F');
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...textDark);
  doc.text(scope, centerX, y + pillH / 2 + 1.2, { align: 'center', baseline: 'middle' });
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
