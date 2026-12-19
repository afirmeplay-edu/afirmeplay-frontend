import type { jsPDF } from "jspdf";
import {
  loadCityBrandingForReportPdf,
  paintLetterheadBackground,
  type PdfImageAsset,
} from "@/utils/pdfCityBranding";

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

export const REPORT_INFO_CARD_TITLE = "INFORMAÇÕES SOBRE O RELATÓRIO";

export type ReportInfoCardRow = {
  label: string;
  value: string;
};

export type DrawReportInfoCardOptions = {
  /** Título do card. Padrão: INFORMAÇÕES SOBRE O RELATÓRIO. */
  title?: string;
  /** Largura do card. Padrão: pageW - 40. */
  cardWidth?: number;
  /** Posição X do card. Centrado se omitido. */
  cardX?: number;
  /** Fonte do corpo (pt). */
  bodyFontSize?: number;
  /** Fonte do título (pt). */
  titleFontSize?: number;
  /** Largura da coluna de rótulo (mm). */
  labelWidth?: number;
  /** Máximo de linhas por valor (0 = sem limite). */
  maxValueLines?: number;
  /** Altura base por linha (mm). */
  rowH?: number;
  /** Cor do título / rótulos. Padrão: primary. */
  accentColor?: Rgb;
  /** Altura máxima do card; corta linhas se necessário. */
  maxCardHeight?: number;
};

/**
 * Card de escopo da capa: fundo claro, borda fina e filete sob o título.
 * Sem barra lateral colorida.
 * Retorna a coordenada Y abaixo do card.
 */
export function drawReportInfoCard(
  doc: jsPDF,
  top: number,
  rows: Array<ReportInfoCardRow | [string, string]>,
  options?: DrawReportInfoCardOptions
): number {
  const C = STANDARD_PDF_COLORS;
  const pageW = doc.internal.pageSize.getWidth();
  const accent = options?.accentColor ?? C.primary;
  const title = options?.title ?? REPORT_INFO_CARD_TITLE;
  const cardW = options?.cardWidth ?? pageW - 40;
  const cardX = options?.cardX ?? (pageW - cardW) / 2;
  const bodyFontSize = options?.bodyFontSize ?? 10.5;
  const titleFontSize = options?.titleFontSize ?? 11;
  const labelW = options?.labelWidth ?? 62;
  const maxValueLines = options?.maxValueLines ?? 2;
  const rowH = options?.rowH ?? 7;
  const inset = 10;
  const lx = cardX + inset;
  const vx = lx + labelW + 4;
  const valueMaxW = cardX + cardW - vx - 6;

  const normalized = rows
    .map((row) => {
      if (Array.isArray(row)) return { label: row[0], value: row[1] ?? "—" };
      return { label: row.label, value: row.value ?? "—" };
    })
    // Mantém linhas de continuação (label só com espaços) e descarta só labels vazios de fato.
    .filter((row) => row.label.length > 0);

  doc.setFontSize(bodyFontSize);
  const wrapped = normalized.map(({ label, value }) => {
    const all = doc.splitTextToSize(String(value || "—"), valueMaxW) as string[];
    const lines =
      maxValueLines > 0 && all.length > maxValueLines
        ? (() => {
            const clipped = all.slice(0, maxValueLines);
            clipped[maxValueLines - 1] = `${clipped[maxValueLines - 1].replace(/.{0,3}$/, "")}...`;
            return clipped;
          })()
        : all;
    return { label, lines };
  });

  const contentH = wrapped.reduce(
    (acc, r) => acc + Math.max(1, r.lines.length) * (rowH - 1.5) + 1.5,
    0
  );
  let cardH = 22 + contentH + 2;
  if (options?.maxCardHeight != null) {
    cardH = Math.min(cardH, options.maxCardHeight);
  }

  doc.setFillColor(...C.bgLight);
  doc.rect(cardX, top, cardW, cardH, "F");
  doc.setDrawColor(...C.borderLight);
  doc.setLineWidth(0.4);
  doc.rect(cardX, top, cardW, cardH, "S");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(titleFontSize);
  doc.setTextColor(...accent);
  doc.text(title, cardX + cardW / 2, top + 10, { align: "center" });
  doc.setDrawColor(...C.borderLight);
  doc.setLineWidth(0.3);
  doc.line(cardX + 6, top + 14, cardX + cardW - 6, top + 14);

  let cy = top + 22;
  doc.setFontSize(bodyFontSize);
  for (const row of wrapped) {
    if (cy > top + cardH - 4) break;
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...accent);
    doc.text(row.label, lx, cy);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...C.textDark);
    const availableLines = Math.max(
      1,
      Math.floor((top + cardH - 3 - cy) / Math.max(1, rowH - 1.5))
    );
    const lines = row.lines.slice(0, availableLines);
    doc.text(lines, vx, cy, { lineHeightFactor: 1.15 });
    cy += Math.max(1, lines.length) * (rowH - 1.5) + 1.5;
  }

  return top + cardH;
}

/** Resume nomes longos: lista curta ou "N itens". */
export function summarizeReportScopeNames(
  names: Array<string | null | undefined>,
  singular: string,
  plural: string,
  maxNames = 3
): string {
  const list = names.map((n) => String(n ?? "").trim()).filter(Boolean);
  if (list.length === 0) return "—";
  if (list.length <= maxNames) {
    if (list.length === 1) return list[0];
    if (list.length === 2) return `${list[0]} e ${list[1]}`;
    return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
  }
  return `${list.length} ${list.length === 1 ? singular : plural}`;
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

/** Capa padrão dos relatórios (faixa roxa + logo + card de escopo). */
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

  let y = bandH + 10;
  if (params.summaryRows && params.summaryRows.length > 0) {
    y = drawReportInfoCard(doc, y, params.summaryRows, {
      title: "RESUMO",
      cardWidth: cardW,
      cardX,
      maxValueLines: 0,
    });
    y += 8;
  }
  if (params.filterRows && params.filterRows.length > 0) {
    y = drawReportInfoCard(doc, y, params.filterRows, {
      title: REPORT_INFO_CARD_TITLE,
      cardWidth: cardW,
      cardX,
      maxValueLines: 0,
    });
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
