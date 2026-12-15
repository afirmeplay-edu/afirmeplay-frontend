/**
 * PDF do Ranking Municipal — A4 horizontal, texto pesquisável, sem capa.
 * Recebe o payload já carregado. Não consulta a API e não altera números.
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { MunicipalTurmaEscolaRankingResponse } from "@/services/reports/rankingApi";

const PURPLE: [number, number, number] = [124, 62, 237];
const PURPLE_DARK: [number, number, number] = [88, 40, 180];
const GREEN: [number, number, number] = [22, 128, 72];
const RED: [number, number, number] = [185, 28, 28];
const GRAY: [number, number, number] = [107, 114, 128];
const HEADER_BG: [number, number, number] = [45, 30, 80];
const ROW_ALT: [number, number, number] = [248, 246, 252];
const FOOTER_BG: [number, number, number] = [243, 240, 250];

const MARGIN_X = 7;
const MARGIN_BOTTOM = 10;
/** Reserva mínima no rodapé da tabela para caber o consolidado (evita página só com consolidado). */
const CONSOLIDADO_RESERVE_MM = 22;

export type MunicipalRankingPdfAssets = {
  cityLogo?: string | null;
  brandLogo?: string | null;
};

type Cab = NonNullable<MunicipalTurmaEscolaRankingResponse["cabecalho"]>;
type Consolidado = NonNullable<MunicipalTurmaEscolaRankingResponse["consolidado"]>;

/** Helvetica do jsPDF não cobre setas/traços tipográficos — normaliza sem apagar quebras de linha. */
export function pdfSafeText(value: unknown): string {
  return String(value ?? "")
    .replace(/\u2192|\u21D2|\u2794|\u279C/g, "para")
    .replace(/\u2190|\u21D0/g, "de")
    .replace(/[—–−]/g, "-")
    .replace(/[·•]/g, "-")
    .replace(/\u00A0/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/^\n+|\n+$/g, "");
}

export function formatRankingDecimal(value: unknown, digits = 2): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(digits).replace(".", ",");
}

export function formatRankingSigned(value: unknown, suffix: string): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "—";
  const body = Math.abs(n).toFixed(2).replace(".", ",");
  if (n > 0) return `+${body}${suffix}`;
  if (n < 0) return `-${body}${suffix}`;
  return `${body}${suffix}`;
}

export function rankingDeltaTone(value: unknown): "up" | "down" | "flat" | "missing" {
  if (value === null || value === undefined || value === "") return "missing";
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "missing";
  if (n > 0) return "up";
  if (n < 0) return "down";
  return "flat";
}

function deltaColor(value: unknown): [number, number, number] {
  const tone = rankingDeltaTone(value);
  if (tone === "up") return GREEN;
  if (tone === "down") return RED;
  return GRAY;
}

/** Duas linhas: taxa (1 casa) e "completos de matriculados". Sem recalcular a taxa. */
export function formatParticipationCell(
  taxa: unknown,
  completos: unknown,
  matriculados: unknown
): string {
  const rate = formatRankingDecimal(taxa, 1);
  const hasCounts =
    completos !== null &&
    completos !== undefined &&
    completos !== "" &&
    matriculados !== null &&
    matriculados !== undefined &&
    matriculados !== "";
  if (rate === "—" && !hasCounts) return "—";
  const counts = hasCounts ? `${completos} de ${matriculados}` : "—";
  return `${rate === "—" ? "—" : `${rate}%`}\n${counts}`;
}

export function formatMatriculadosCell(m1: unknown, m2: unknown): string {
  const a = m1 === null || m1 === undefined || m1 === "" ? null : String(m1);
  const b = m2 === null || m2 === undefined || m2 === "" ? null : String(m2);
  if (a === null && b === null) return "—";
  if (a !== null && (b === null || a === b)) return a;
  if (a === null) return b as string;
  // Diferentes: ordem das avaliações (1ª / 2ª). Iguais: um só número.
  return `${a} / ${b}`;
}

function imageFormat(src: string): "PNG" | "JPEG" | "WEBP" {
  const head = src.slice(0, 40).toLowerCase();
  if (head.includes("image/jpeg") || head.includes("image/jpg")) return "JPEG";
  if (head.includes("image/webp")) return "WEBP";
  return "PNG";
}

/** Lê largura/altura de PNG ou JPEG em data URL (sem depender do DOM). */
function imageNaturalSize(src: string): { w: number; h: number } | null {
  try {
    const comma = src.indexOf(",");
    if (comma < 0) return null;
    const b64 = src.slice(comma + 1);
    const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    // PNG: IHDR em offset 16
    if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
      const w = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
      const h = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
      if (w > 0 && h > 0) return { w, h };
    }
    // JPEG SOF0/SOF2
    if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let i = 2;
      while (i + 9 < bytes.length) {
        if (bytes[i] !== 0xff) break;
        const marker = bytes[i + 1];
        const len = (bytes[i + 2] << 8) | bytes[i + 3];
        if (marker === 0xc0 || marker === 0xc2) {
          const h = (bytes[i + 5] << 8) | bytes[i + 6];
          const w = (bytes[i + 7] << 8) | bytes[i + 8];
          if (w > 0 && h > 0) return { w, h };
          break;
        }
        i += 2 + len;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Desenha a imagem cabendo na caixa sem esticar (object-fit: contain). */
function paintLogoContain(
  doc: jsPDF,
  src: string | null | undefined,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  if (!src) return;
  try {
    const nat = imageNaturalSize(src);
    let drawW = boxW;
    let drawH = boxH;
    if (nat && nat.w > 0 && nat.h > 0) {
      const scale = Math.min(boxW / nat.w, boxH / nat.h);
      drawW = nat.w * scale;
      drawH = nat.h * scale;
    }
    const x = boxX + (boxW - drawW) / 2;
    const y = boxY + (boxH - drawH) / 2;
    doc.addImage(src, imageFormat(src), x, y, drawW, drawH);
  } catch {
    /* logo opcional */
  }
}

function emissionDateLabel(now = new Date()): string {
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function metaLines(cab: Cab): string[] {
  const place = [cab.municipio, cab.uf].filter(Boolean).join(" - ");
  const meta = [
    `Série: ${cab.serie || "-"}`,
    `Ano: ${cab.ano ?? "-"}`,
    cab.disciplinas || "",
    cab.alunos_label || "",
    cab.origem_label || "",
  ]
    .filter(Boolean)
    .join(" | ");
  const a1 = pdfSafeText(cab.avaliacao_inicial || "-");
  const a2 = pdfSafeText(cab.avaliacao_final || "-");
  return [
    pdfSafeText(place),
    pdfSafeText(meta),
    pdfSafeText(`1ª avaliação: ${a1}`),
    pdfSafeText(`2ª avaliação: ${a2}`),
  ].filter(Boolean);
}

function measureHeader(doc: jsPDF, pageTitle: string, cab: Cab): number {
  const pageW = doc.internal.pageSize.getWidth();
  const textW = pageW - 64;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  let lines = 0;
  for (const line of metaLines(cab)) {
    lines += (doc.splitTextToSize(line, textW) as string[]).length;
  }
  void pageTitle;
  // título + subtítulo + metas compactas
  return Math.max(24, 15 + lines * 2.9 + 2);
}

function paintHeader(
  doc: jsPDF,
  pageTitle: string,
  cab: Cab,
  assets: MunicipalRankingPdfAssets | undefined,
  headerH: number
) {
  const pageW = doc.internal.pageSize.getWidth();
  // Brasão: caixa 16×12 mm, proporção original (contain).
  paintLogoContain(doc, assets?.cityLogo, MARGIN_X, 3.5, 16, 12);
  // Logo AfirmePlay: caixa com altura visual próxima ao brasão (12 mm).
  // A imagem já deve vir com margens aparadas (loadLightBrandLogoDataUrl).
  paintLogoContain(doc, assets?.brandLogo, pageW - MARGIN_X - 30, 3.2, 30, 12);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...PURPLE_DARK);
  doc.text("AFIRMEPLAY | RANKING MUNICIPAL POR TURMA E POR ESCOLA", pageW / 2, 8.5, {
    align: "center",
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...GRAY);
  doc.text(pdfSafeText(pageTitle), pageW / 2, 12.5, { align: "center" });

  doc.setFontSize(6.5);
  doc.setTextColor(55, 65, 81);
  const textW = pageW - 64;
  let y = 16;
  for (const line of metaLines(cab)) {
    const parts = doc.splitTextToSize(line, textW) as string[];
    doc.text(parts, pageW / 2, y, { align: "center" });
    y += parts.length * 2.9;
  }
  void headerH;
}

function semNotaCompact(
  label: string,
  rows: Array<{ escola?: string; turma?: string }> | undefined
): string {
  if (!rows || rows.length === 0) return "";
  const names = rows.map((row) => {
    const escola = pdfSafeText(row.escola || "-");
    const turma = pdfSafeText(row.turma || "-");
    return `${escola} / ${turma}`;
  });
  return `${label}: ${names.join("; ")}`;
}

export function municipalConsolidadoLines(data: MunicipalTurmaEscolaRankingResponse): string[] {
  const c: Consolidado = data.consolidado || {};
  const serie = pdfSafeText(data.cabecalho?.serie || data.serie_nome || "-");
  const saldo =
    c.saldo_completos === null || c.saldo_completos === undefined
      ? "-"
      : Number(c.saldo_completos) > 0
        ? `+${c.saldo_completos}`
        : String(c.saldo_completos);
  const taxa1 = formatRankingDecimal(c.taxa_1, 1);
  const taxa2 = formatRankingDecimal(c.taxa_2, 1);
  const line1 = pdfSafeText(
    `Consolidação municipal - ${serie}: ${c.n_escolas ?? "—"} escolas - ${c.n_turmas ?? "—"} turmas - ` +
      `Matrículas: ${c.matriculados_1 ?? "—"} para ${c.matriculados_2 ?? "—"} - ` +
      `completos ${c.completos_1 ?? "—"} para ${c.completos_2 ?? "—"} (saldo ${saldo})`
  );
  const line2 = pdfSafeText(
    `Participação ${taxa1 === "—" ? "—" : `${taxa1}%`} para ${taxa2 === "—" ? "—" : `${taxa2}%`} ` +
      `(${formatRankingSigned(c.var_participacao_pp, " p.p.")}) - ` +
      `Nota do município: ${formatRankingDecimal(c.nota_municipio_1)} para ${formatRankingDecimal(c.nota_municipio_2)} ` +
      `(${formatRankingSigned(c.var_nota_pct, "%")})`
  );
  const extras = [
    semNotaCompact("Sem nota na 1ª avaliação", c.turmas_sem_nota_inicial),
    semNotaCompact("Sem nota na 2ª avaliação", c.turmas_sem_nota_final),
  ].filter(Boolean);
  const lines = [line1, line2];
  if (extras.length) lines.push(pdfSafeText(extras.join(" | ")));
  return lines;
}

function measureConsolidadoBox(doc: jsPDF, lines: string[]): number {
  const pageW = doc.internal.pageSize.getWidth();
  const innerW = pageW - MARGIN_X * 2 - 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  const wrapped = lines.flatMap((line) => doc.splitTextToSize(line, innerW) as string[]);
  return wrapped.length * 3.1 + 4;
}

function drawConsolidadoBlock(doc: jsPDF, startY: number, lines: string[]): number {
  const pageW = doc.internal.pageSize.getWidth();
  const innerW = pageW - MARGIN_X * 2 - 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(6.5);
  const wrapped = lines.flatMap((line) => doc.splitTextToSize(line, innerW) as string[]);
  const boxH = wrapped.length * 3.1 + 4;
  const y = startY + 2;
  doc.setFillColor(...FOOTER_BG);
  doc.setDrawColor(220, 215, 230);
  doc.rect(MARGIN_X, y, pageW - MARGIN_X * 2, boxH, "FD");
  doc.setTextColor(55, 65, 81);
  let ty = y + 3.5;
  for (const line of wrapped) {
    doc.text(line, MARGIN_X + 3, ty);
    ty += 3.1;
  }
  return y + boxH;
}

function stampPageChrome(doc: jsPDF, cab: Cab, emittedAt: string) {
  const total = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const place = pdfSafeText([cab.municipio, cab.uf].filter(Boolean).join("/"));
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.2);
    doc.setTextColor(...GRAY);
    doc.text(`Fonte: AfirmePlay | Emitido em ${emittedAt}`, MARGIN_X, pageH - 3.5);
    doc.text(
      `${place || "Ranking Municipal"} | Página ${i} de ${total}`,
      pageW - MARGIN_X,
      pageH - 3.5,
      { align: "right" }
    );
  }
}

const TURMA_HEAD = [
  "Pos.",
  "Escola",
  "Série/Turma",
  "Professor(es)",
  "Participação 1º",
  "Participação 2º",
  "Var. part. (p.p.)",
  "Nota 1º",
  "Nota 2º",
  "Var. nota",
];

const ESCOLA_HEAD = [
  "Pos.",
  "Escola",
  "Turmas",
  "Matriculados",
  "Participação 1º",
  "Participação 2º",
  "Var. part. (p.p.)",
  "Nota 1º",
  "Nota 2º",
  "Var. nota",
];

function drawRankingTable(
  doc: jsPDF,
  opts: {
    pageTitle: string;
    cab: Cab;
    assets?: MunicipalRankingPdfAssets;
    head: string[];
    body: string[][];
    widths: number[];
    deltaCols: number[];
    notaFinalCol: number;
    leftCols?: number[];
    deltaValues: Array<Array<unknown>>;
    headerH: number;
    bottomReserve: number;
  }
) {
  const paint = () => paintHeader(doc, opts.pageTitle, opts.cab, opts.assets, opts.headerH);
  const tableWidth = doc.internal.pageSize.getWidth() - MARGIN_X * 2;
  const widthSum = opts.widths.reduce((a, b) => a + b, 0) || 1;
  const scaledWidths = opts.widths.map((w) => (w / widthSum) * tableWidth);
  autoTable(doc, {
    startY: opts.headerH,
    margin: {
      top: opts.headerH,
      left: MARGIN_X,
      right: MARGIN_X,
      bottom: MARGIN_BOTTOM + opts.bottomReserve,
    },
    tableWidth,
    head: [opts.head],
    body: opts.body.length > 0 ? opts.body : [["—", "Nenhum registro neste recorte.", "", "", "", "", "", "", "", ""]],
    styles: {
      fontSize: 6.2,
      cellPadding: 1.05,
      valign: "middle",
      overflow: "linebreak",
      textColor: [31, 41, 55],
      lineColor: [220, 215, 230],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: HEADER_BG,
      textColor: 255,
      fontStyle: "bold",
      halign: "center",
      fontSize: 6,
    },
    alternateRowStyles: { fillColor: ROW_ALT },
    columnStyles: Object.fromEntries(
      scaledWidths.map((cellWidth, index) => [
        index,
        { cellWidth, halign: (opts.leftCols || [1, 3]).includes(index) ? "left" : "center" },
      ])
    ),
    showHead: "everyPage",
    rowPageBreak: "avoid",
    willDrawPage: () => {
      paint();
    },
    didParseCell: (hook) => {
      if (hook.section !== "body" || opts.body.length === 0) return;
      const row = opts.deltaValues[hook.row.index];
      if (!row) return;
      if (hook.column.index === 0) {
        hook.cell.styles.fontStyle = "bold";
        hook.cell.styles.textColor = PURPLE_DARK;
      }
      if (hook.column.index === opts.notaFinalCol) {
        const missing = pdfSafeText(hook.cell.raw || "") === "-";
        hook.cell.styles.textColor = missing ? GRAY : PURPLE;
        hook.cell.styles.fontStyle = "bold";
      }
      const deltaAt = opts.deltaCols.indexOf(hook.column.index);
      if (deltaAt >= 0) {
        hook.cell.styles.textColor = deltaColor(row[deltaAt]);
        hook.cell.styles.fontStyle =
          rankingDeltaTone(row[deltaAt]) === "flat" || rankingDeltaTone(row[deltaAt]) === "missing"
            ? "normal"
            : "bold";
      }
    },
  });
}

/**
 * Se o consolidado ainda não couber (caso extremo), abre página nova e
 * reimprime as 3 últimas linhas da tabela junto com o consolidado.
 */
function ensureConsolidadoNotOrphan(
  doc: jsPDF,
  opts: {
    pageTitle: string;
    cab: Cab;
    assets?: MunicipalRankingPdfAssets;
    head: string[];
    body: string[][];
    widths: number[];
    deltaCols: number[];
    notaFinalCol: number;
    leftCols?: number[];
    deltaValues: Array<Array<unknown>>;
    headerH: number;
    consolidadoLines: string[];
    afterTableY: number;
  }
) {
  const pageH = doc.internal.pageSize.getHeight();
  const boxH = measureConsolidadoBox(doc, opts.consolidadoLines);
  if (opts.afterTableY + 2 + boxH <= pageH - MARGIN_BOTTOM) {
    drawConsolidadoBlock(doc, opts.afterTableY, opts.consolidadoLines);
    return;
  }

  // Página só com consolidado: leva as 3 últimas linhas da tabela.
  const tail = opts.body.slice(-3);
  const tailDeltas = opts.deltaValues.slice(-3);
  doc.addPage();
  drawRankingTable(doc, {
    pageTitle: `${opts.pageTitle} (continuação)`,
    cab: opts.cab,
    assets: opts.assets,
    head: opts.head,
    body: tail.length > 0 ? tail : opts.body,
    widths: opts.widths,
    deltaCols: opts.deltaCols,
    notaFinalCol: opts.notaFinalCol,
    leftCols: opts.leftCols,
    deltaValues: tailDeltas.length > 0 ? tailDeltas : opts.deltaValues,
    headerH: opts.headerH,
    bottomReserve: Math.max(CONSOLIDADO_RESERVE_MM, boxH + 2),
  });
  const y = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || opts.headerH;
  drawConsolidadoBlock(doc, y, opts.consolidadoLines);
}

export function buildMunicipalRankingPdf(
  data: MunicipalTurmaEscolaRankingResponse,
  assets?: MunicipalRankingPdfAssets
): jsPDF {
  const cab: Cab = data.cabecalho || {};
  const emittedAt = emissionDateLabel();
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  doc.setProperties({
    title: `Ranking Municipal - ${cab.municipio || ""} - ${cab.serie || ""}`,
    author: "AfirmePlay",
    creator: "AfirmePlay",
  });

  const serieLabel = pdfSafeText(cab.serie || data.serie_nome || "").trim();
  const turmaTitle = serieLabel
    ? `Ranking das turmas - ${serieLabel}`
    : "Ranking das turmas";
  const headerH = measureHeader(doc, turmaTitle, cab);
  const consolidadoLines = municipalConsolidadoLines(data);
  const consolidadoH = measureConsolidadoBox(doc, consolidadoLines);
  const bottomReserve = Math.max(CONSOLIDADO_RESERVE_MM, consolidadoH + 2);

  const turmas = data.ranking_turmas || [];
  const turmaBody = turmas.map((row) => [
    row.posicao === null || row.posicao === undefined ? "—" : String(row.posicao),
    pdfSafeText(row.escola || "—"),
    pdfSafeText(
      [row.serie_turma || [row.serie, row.turma].filter(Boolean).join(" / ") || "—", row.turno || ""]
        .filter(Boolean)
        .join("\n")
    ),
    pdfSafeText((row.professores || []).map((name) => String(name || "").trim()).filter(Boolean).join("\n") || "—"),
    pdfSafeText(formatParticipationCell(row.taxa_1, row.completos_1, row.matriculados_1)),
    pdfSafeText(formatParticipationCell(row.taxa_2, row.completos_2, row.matriculados_2)),
    pdfSafeText(formatRankingSigned(row.var_participacao_pp, " p.p.")),
    pdfSafeText(formatRankingDecimal(row.nota_1)),
    pdfSafeText(formatRankingDecimal(row.nota_2)),
    pdfSafeText(formatRankingSigned(row.var_nota_pct, "%")),
  ]);
  const turmaDeltas = turmas.map((row) => [row.var_participacao_pp, row.var_nota_pct]);

  // Última coluna mais estreita; espaço extra em Escola e Professor(es).
  // Largura útil A4 paisagem ~283 mm (297 - margens 7+7).
  const turmaWidths = [10, 78, 20, 56, 22, 22, 18, 14, 15, 14];

  drawRankingTable(doc, {
    pageTitle: turmaTitle,
    cab,
    assets,
    head: TURMA_HEAD,
    body: turmaBody,
    widths: turmaWidths,
    deltaCols: [6, 9],
    notaFinalCol: 8,
    leftCols: [1, 3],
    deltaValues: turmaDeltas,
    headerH,
    bottomReserve,
  });

  const afterTurmas = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || headerH;
  ensureConsolidadoNotOrphan(doc, {
    pageTitle: turmaTitle,
    cab,
    assets,
    head: TURMA_HEAD,
    body: turmaBody,
    widths: turmaWidths,
    deltaCols: [6, 9],
    notaFinalCol: 8,
    leftCols: [1, 3],
    deltaValues: turmaDeltas,
    headerH,
    consolidadoLines,
    afterTableY: afterTurmas,
  });

  doc.addPage();
  const escolaTitle = serieLabel
    ? `Ranking municipal das escolas - ${serieLabel}`
    : "Ranking municipal das escolas";
  const escolas = data.ranking_escolas || [];
  const escolaBody = escolas.map((row) => [
    row.posicao === null || row.posicao === undefined ? "—" : String(row.posicao),
    pdfSafeText(row.escola || "—"),
    pdfSafeText((row.turmas_letras || []).join(", ") || "—"),
    pdfSafeText(formatMatriculadosCell(row.matriculados_1, row.matriculados_2)),
    pdfSafeText(formatParticipationCell(row.taxa_1, row.completos_1, row.matriculados_1)),
    pdfSafeText(formatParticipationCell(row.taxa_2, row.completos_2, row.matriculados_2)),
    pdfSafeText(formatRankingSigned(row.var_participacao_pp, " p.p.")),
    pdfSafeText(formatRankingDecimal(row.nota_1)),
    pdfSafeText(formatRankingDecimal(row.nota_2)),
    pdfSafeText(formatRankingSigned(row.var_nota_pct, "%")),
  ]);
  const escolaDeltas = escolas.map((row) => [row.var_participacao_pp, row.var_nota_pct]);
  const escolaWidths = [10, 90, 20, 20, 22, 22, 18, 14, 15, 14];

  drawRankingTable(doc, {
    pageTitle: escolaTitle,
    cab,
    assets,
    head: ESCOLA_HEAD,
    body: escolaBody,
    widths: escolaWidths,
    deltaCols: [6, 9],
    notaFinalCol: 8,
    leftCols: [1],
    deltaValues: escolaDeltas,
    headerH,
    bottomReserve,
  });

  const afterEscolas = (doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || headerH;
  ensureConsolidadoNotOrphan(doc, {
    pageTitle: escolaTitle,
    cab,
    assets,
    head: ESCOLA_HEAD,
    body: escolaBody,
    widths: escolaWidths,
    deltaCols: [6, 9],
    notaFinalCol: 8,
    leftCols: [1],
    deltaValues: escolaDeltas,
    headerH,
    consolidadoLines,
    afterTableY: afterEscolas,
  });

  stampPageChrome(doc, cab, emittedAt);
  return doc;
}

/**
 * Remove margem vazia (branco/transparente) da logo sem alterar o arquivo original.
 * Só roda no browser (Image + canvas); se falhar, devolve a data URL intacta.
 */
export async function trimLogoEmptyMargins(dataUrl: string): Promise<string> {
  if (typeof document === "undefined" || typeof Image === "undefined") return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = dataUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return dataUrl;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a < 20) continue;
        if (r > 245 && g > 245 && b > 245) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return dataUrl;
    const pad = 2;
    const x0 = Math.max(0, minX - pad);
    const y0 = Math.max(0, minY - pad);
    const cw = Math.min(w - x0, maxX - minX + 1 + pad * 2);
    const ch = Math.min(h - y0, maxY - minY + 1 + pad * 2);
    if (cw >= w * 0.98 && ch >= h * 0.98) return dataUrl;
    const out = document.createElement("canvas");
    out.width = cw;
    out.height = ch;
    const octx = out.getContext("2d");
    if (!octx) return dataUrl;
    octx.drawImage(canvas, x0, y0, cw, ch, 0, 0, cw, ch);
    return out.toDataURL("image/png");
  } catch {
    return dataUrl;
  }
}

async function loadLightBrandLogoDataUrl(): Promise<string | null> {
  // Versão para fundo claro: AFIRME em azul (não usar LOGO-1-menor-escuro.png).
  for (const path of ["/LOGO-1-menor.png", "/LOGO-1.png"]) {
    try {
      const res = await fetch(path);
      if (!res.ok) continue;
      const blob = await res.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (dataUrl) return trimLogoEmptyMargins(dataUrl);
    } catch {
      /* tenta próximo */
    }
  }
  return null;
}

async function loadBrowserAssets(cityId: string): Promise<MunicipalRankingPdfAssets> {
  const branding = await import("@/utils/pdfCityBranding");
  // Logo oficial do município (GET /city/:id/branding → campo logo_url / public.city.logo_url).
  // Não usa o arte do certificado de Formação Continuada.
  const municipal = await branding.loadCityBrandingPdfAssets(cityId || null);
  const brandLogo = await loadLightBrandLogoDataUrl();
  return {
    cityLogo: municipal.logo?.dataUrl || null,
    brandLogo,
  };
}

/** Baixa o PDF no navegador a partir do payload em memória. */
export async function generateMunicipalRankingPdf(
  data: MunicipalTurmaEscolaRankingResponse,
  opts?: { fileNameBase?: string }
): Promise<void> {
  const cab = data.cabecalho || {};
  const cityId = String(cab.municipio_id || data.municipio_id || "");
  const assets = await loadBrowserAssets(cityId);
  const doc = buildMunicipalRankingPdf(data, assets);
  const base =
    opts?.fileNameBase ||
    `Ranking_Municipal_${String(cab.municipio || "municipio").replace(/\s+/g, "_")}_${String(cab.serie || "serie").replace(/\s+/g, "_")}`;
  doc.save(`${base}.pdf`);
}
