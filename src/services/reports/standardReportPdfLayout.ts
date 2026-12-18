import type { jsPDF } from "jspdf";
import {
  loadCityBrandingForReportPdf,
  paintLetterheadBackground,
  type PdfImageAsset,
} from "@/utils/pdfCityBranding";
import {
  drawCoverIdentificationBlock,
  measureCoverIdentificationBlock,
  type CoverIdentificationRow,
} from "@/services/reports/coverIdentificationBlock";

type Rgb = [number, number, number];

export const STANDARD_PDF_COLORS: Record<
  "primary" | "textDark" | "textGray" | "borderLight" | "bgLight" | "white",
  Rgb
> = {
  primary: [124, 62, 237],
  textDark: [31, 41, 55],
  textGray: [107, 114, 128],
  borderLight: [229, 231, 235],
  bgLight: [250, 250, 250],
  white: [255, 255, 255],
};

export const STANDARD_PDF_MARGIN = 15;

export type StandardPdfBranding = {
  logo: PdfImageAsset | null;
  letterhead: PdfImageAsset | null;
};

export async function loadStandardPdfBranding(
  cityId: string | null | undefined
): Promise<StandardPdfBranding> {
  try {
    return await loadCityBrandingForReportPdf(cityId);
  } catch {
    return { logo: null, letterhead: null };
  }
}

export type StandardCoverParams = {
  title: string;
  subtitle?: string;
  /** Se omitido ou vazio, o card "RESUMO" não é desenhado. */
  summaryRows?: Array<[string, string]>;
  filterRows?: Array<[string, string]>;
  note?: string;
  branding: StandardPdfBranding;
};

/** Capa padrão dos relatórios (faixa roxa + logo + card de resumo), igual ao relatório de usuários. */
export function drawStandardReportCover(doc: jsPDF, params: StandardCoverParams): void {
  const C = STANDARD_PDF_COLORS;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const centerX = pageW / 2;
  const { logo, letterhead } = params.branding;

  let logoW = 0;
  let logoH = 0;
  let logoBottom = 28;
  if (logo?.dataUrl && logo.iw > 0 && logo.ih > 0) {
    logoW = 38;
    logoH = (logo.ih * logoW) / logo.iw;
    if (logoH > 18) {
      logoW = (logoW * 18) / logoH;
      logoH = 18;
    }
    logoBottom = 7 + logoH;
  }

  const titleY = Math.max(logoBottom + 5, 39);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  const subtitleLines = params.subtitle
    ? (doc.splitTextToSize(params.subtitle.toUpperCase(), pageW - 34) as string[])
    : [];
  const subtitleLineH = 5;
  const generatedAtY =
    subtitleLines.length > 0
      ? titleY + 8 + (subtitleLines.length - 1) * subtitleLineH + 7
      : titleY + 8;
  const bandH = Math.max(58, generatedAtY + 6);

  if (letterhead) {
    paintLetterheadBackground(doc, letterhead, pageW, pageH);
  } else {
    doc.setFillColor(...C.white);
    doc.rect(0, 0, pageW, pageH, "F");
  }
  doc.setFillColor(...C.primary);
  doc.rect(0, 0, pageW, bandH, "F");

  if (logo?.dataUrl && logoW > 0 && logoH > 0) {
    doc.addImage(logo.dataUrl, "PNG", centerX - logoW / 2, 7, logoW, logoH);
  } else {
    doc.setFontSize(18);
    doc.setTextColor(...C.white);
    doc.setFont("helvetica", "bold");
    doc.text("AFIRME PLAY", centerX, 22, { align: "center" });
  }

  doc.setTextColor(...C.white);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(params.title.toUpperCase(), centerX, titleY, { align: "center" });
  if (subtitleLines.length > 0) {
    doc.setFontSize(12);
    doc.text(subtitleLines, centerX, titleY + 8, { align: "center", lineHeightFactor: 1.15 });
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...C.borderLight);
  doc.text(`Gerado em ${new Date().toLocaleDateString("pt-BR")}`, centerX, generatedAtY, {
    align: "center",
  });

  const cardW = pageW - 40;
  const cardX = (pageW - cardW) / 2;
  const accentW = 4;
  const lx = cardX + accentW + 10;
  const labelW = 62;
  const vx = lx + labelW + 4;
  const valueMaxW = cardX + cardW - vx - 6;

  const drawCard = (heading: string, rows: CoverIdentificationRow[], top: number): number => {
    const pageH = doc.internal.pageSize.getHeight();
    const maxContentH = Math.max(28, pageH - top - 28);
    const measured = measureCoverIdentificationBlock({
      doc,
      valueMaxWidth: valueMaxW,
      rows,
      fontSize: 10.5,
      minFontSize: 7,
      maxHeight: maxContentH - 24,
      rowGap: 1.5,
    });
    const cardH = 22 + measured.contentHeight + 2;

    doc.setFillColor(...C.bgLight);
    doc.rect(cardX, top, cardW, cardH, "F");
    doc.setFillColor(...C.primary);
    doc.rect(cardX, top, accentW, cardH, "F");
    doc.setDrawColor(...C.borderLight);
    doc.setLineWidth(0.4);
    doc.rect(cardX, top, cardW, cardH, "S");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...C.primary);
    doc.text(heading, cardX + accentW + (cardW - accentW) / 2, top + 10, { align: "center" });
    doc.setDrawColor(...C.borderLight);
    doc.setLineWidth(0.3);
    doc.line(cardX + accentW + 4, top + 14, cardX + cardW - 4, top + 14);

    drawCoverIdentificationBlock({
      doc,
      labelX: lx,
      valueX: vx,
      startY: top + 22,
      measured,
      labelColor: C.primary,
      valueColor: C.textDark,
    });
    return top + cardH;
  };

  let y = bandH + 10;
  if (params.summaryRows && params.summaryRows.length > 0) {
    y = drawCard("RESUMO", params.summaryRows, y);
    y += 8;
  }
  if (params.filterRows && params.filterRows.length > 0) {
    y = drawCard("FILTROS APLICADOS", params.filterRows, y);
  }

  if (params.note) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...C.textGray);
    doc.text(doc.splitTextToSize(params.note, cardW - 18) as string[], cardX + 9, y + 10);
  }
}

export function drawStandardSectionTitle(
  doc: jsPDF,
  title: string,
  y: number,
  options?: { afterGap?: number }
): number {
  const C = STANDARD_PDF_COLORS;
  const pageW = doc.internal.pageSize.getWidth();
  const fontSize = 13;
  const lineHeightFactor = 1.15;
  const lineH = (fontSize * lineHeightFactor * 25.4) / 72;
  const afterGap = options?.afterGap ?? 10;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(fontSize);
  doc.setTextColor(...C.primary);
  const lines = doc.splitTextToSize(title, pageW - STANDARD_PDF_MARGIN * 2) as string[];
  doc.text(lines, STANDARD_PDF_MARGIN, y, { lineHeightFactor });
  const lastBaselineY = y + (lines.length - 1) * lineH;
  doc.setDrawColor(...C.borderLight);
  doc.setLineWidth(0.3);
  doc.line(STANDARD_PDF_MARGIN, lastBaselineY + 2, pageW - STANDARD_PDF_MARGIN, lastBaselineY + 2);
  return lastBaselineY + afterGap;
}

export function getLastAutoTableFinalY(doc: jsPDF, fallback: number): number {
  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof finalY === "number" ? finalY + 12 : fallback;
}

/** Garante espaço mínimo antes de iniciar uma nova seção; caso contrário, quebra a página. */
export function ensureStandardSpace(doc: jsPDF, y: number, minSpace = 60): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - minSpace) {
    doc.addPage();
    return STANDARD_PDF_MARGIN;
  }
  return y;
}

/** Numeração "Página X de Y" em todas as páginas exceto a capa. */
export function drawStandardPageNumbers(doc: jsPDF): void {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  for (let page = 2; page <= total; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...STANDARD_PDF_COLORS.textGray);
    doc.text(`Página ${page} de ${total}`, pageW / 2, pageH - 8, { align: "center" });
  }
}

export function buildStandardPdfFileName(prefix: string, label?: string): string {
  const slug = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9\s\-_]/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .toLowerCase();
  const base = [slug(prefix), label ? slug(label) : ""].filter(Boolean).join("_");
  return `${base || "relatorio"}_${new Date().toISOString().slice(0, 10)}.pdf`;
}

export const standardAutoTableStyles = {
  styles: { font: "helvetica", fontSize: 9, textColor: STANDARD_PDF_COLORS.textDark },
  headStyles: { fillColor: STANDARD_PDF_COLORS.primary, textColor: STANDARD_PDF_COLORS.white },
  bodyStyles: { fillColor: STANDARD_PDF_COLORS.white },
  theme: "striped" as const,
  margin: { left: STANDARD_PDF_MARGIN, right: STANDARD_PDF_MARGIN },
};
