import { jsPDF } from 'jspdf';
import { toDataURL } from 'qrcode';
import {
  downloadBlob,
  generateZipBlob,
  sanitizePathSegment,
} from '@/services/reports/hierarchicalDownload';
import type {
  FormationCertificateEvent,
  FormationParticipant,
  FormationTopic,
} from '@/types/formation-certificates';
import {
  SEMED_LIMOEIRO_DESIGN,
  fillFormationTokens,
  formatFormationHours,
  resolveFormationPresentation,
  semedArtworkUrl,
  semedBackHeading,
  semedBodyText,
} from './semedLimoeiroDesign';

const SEMED_BODY_MAX_CQW = 1.55;
const SEMED_BODY_MIN_CQW = 1.05;

export type FormationBatchDownloadResult = {
  total: number;
  downloaded: number;
  missingNames: string[];
  bodyOverflow: boolean;
};

function drawFront(
  doc: jsPDF,
  event: FormationCertificateEvent,
  participant: FormationParticipant,
  width: number,
  height: number
) {
  doc.setFillColor(6, 54, 109);
  doc.rect(0, 0, width, height, 'F');
  doc.setFillColor(220, 174, 76);
  doc.rect(0, 0, width, 10, 'F');
  doc.rect(0, height - 10, width, 10, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(event.title || 'Certificado de Formação Continuada', width / 2, 28, { align: 'center' });

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.text('Secretaria Municipal de Educação', width / 2, 38, { align: 'center' });

  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(220, 174, 76);
  doc.text('CERTIFICADO', width / 2, 58, { align: 'center' });

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(participant.name, width / 2, 78, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  const body = fillFormationTokens(event.certificateText || '', event);
  const lines = doc.splitTextToSize(body, width - 40);
  doc.text(lines, width / 2, 92, { align: 'center' });

  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  doc.setFont('helvetica', 'bold');
  doc.text(`Carga horária total: ${hours} horas`, width / 2, 120, { align: 'center' });

  if (event.issuedText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(event.issuedText, width / 2, 132, { align: 'center' });
  }

  doc.setDrawColor(220, 174, 76);
  doc.line(width / 2 - 40, height - 35, width / 2 + 40, height - 35);
  doc.setFontSize(10);
  doc.text(event.signerRole || 'Secretário Municipal de Educação', width / 2, height - 28, {
    align: 'center',
  });

  doc.setFontSize(8);
  doc.text(`Código: ${participant.certificateCode}`, width / 2, height - 16, { align: 'center' });
}

function drawBack(
  doc: jsPDF,
  event: FormationCertificateEvent,
  participant: FormationParticipant,
  width: number,
  height: number
) {
  doc.setFillColor(245, 248, 252);
  doc.rect(0, 0, width, height, 'F');
  doc.setFillColor(6, 54, 109);
  doc.rect(0, 0, width, 18, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Temáticas e cargas horárias', width / 2, 12, { align: 'center' });

  doc.setTextColor(18, 40, 73);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const subtitle = event.subtitle || `PARA ${event.audience || 'PARTICIPANTES'}`;
  doc.text(doc.splitTextToSize(subtitle, width - 30), width / 2, 28, { align: 'center' });

  let y = 42;
  doc.setFont('helvetica', 'bold');
  doc.text('Encontro', 20, y);
  doc.text('Carga horária', width - 45, y);
  y += 4;
  doc.setDrawColor(200, 210, 225);
  doc.line(18, y, width - 18, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  (event.topics || []).forEach((topic: FormationTopic, index: number) => {
    if (y > height - 30) return;
    const textLines = doc.splitTextToSize(`${index + 1}. ${topic.text}`, width - 70);
    doc.text(textLines, 20, y);
    doc.text(`${Number(topic.hours || 0)} h`, width - 30, y, { align: 'right' });
    y += Math.max(8, textLines.length * 5 + 2);
  });

  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  doc.setFont('helvetica', 'bold');
  doc.text(`Total: ${hours} horas`, width - 20, height - 20, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`${participant.name} · ${participant.certificateCode}`, 20, height - 20);
}

let artworkDataUrl: Promise<string> | null = null;

function loadArtwork(): Promise<string> {
  if (!artworkDataUrl) {
    artworkDataUrl = fetch(semedArtworkUrl())
      .then((response) => {
        if (!response.ok) throw new Error('Não foi possível carregar a arte do certificado.');
        return response.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          })
      );
  }
  return artworkDataUrl;
}

function asLines(value: string | string[]): string[] {
  return Array.isArray(value) ? value : [value];
}

function validationLink(verifyUrl: string, code: string) {
  const base = verifyUrl.trim().replace(/\/$/, '');
  if (!base) return '';
  if (base.endsWith(code)) return base;
  return `${base}/${encodeURIComponent(code)}`;
}

const MM_PER_PT = 25.4 / 72;

/** Mesma proporção da pré-visualização (3:2), centralizada na A4. */
function semedSheet(pageW: number, pageH: number) {
  const ratio = 3 / 2;
  let w = pageW;
  let h = w / ratio;
  if (h > pageH) {
    h = pageH;
    w = h * ratio;
  }
  return { x: (pageW - w) / 2, y: (pageH - h) / 2, w, h };
}

function fontPtFromCqw(cqw: number, sheetW: number) {
  return ((cqw / 100) * sheetW) / MM_PER_PT;
}

/** Baseline a partir do topo da line box, no mesmo critério do CSS. */
function baselineInLineBox(lineTop: number, fontPt: number, lineHeight: number) {
  const fontMm = fontPt * MM_PER_PT;
  return lineTop + fontMm * ((lineHeight - 1) / 2 + 0.8);
}

function drawLine(
  doc: jsPDF,
  text: string,
  centerX: number,
  lineTop: number,
  fontPt: number,
  lineHeight: number
) {
  doc.setFontSize(fontPt);
  doc.text(text, centerX, baselineInLineBox(lineTop, fontPt, lineHeight), { align: 'center' });
}

async function drawSemed(
  doc: jsPDF,
  event: FormationCertificateEvent,
  participant: FormationParticipant,
  pageW: number,
  pageH: number
): Promise<boolean> {
  const presentation = resolveFormationPresentation(event);
  const sheet = semedSheet(pageW, pageH);
  const artwork = await loadArtwork();

  doc.setFillColor(244, 247, 251);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.addImage(artwork, 'JPEG', sheet.x, sheet.y, sheet.w, sheet.h);

  const xOf = (pct: number) => sheet.x + sheet.w * pct;
  const yOf = (pct: number) => sheet.y + sheet.h * pct;
  const centerX = xOf(0.5);

  doc.setFillColor(244, 247, 251);
  doc.rect(xOf(0.07), yOf(0.52), sheet.w * 0.86, sheet.h * 0.145, 'F');

  const nameBoxTop = yOf(0.41);
  const nameBoxH = sheet.h * 0.11;
  const nameMaxW = sheet.w * 0.72;
  const introLh = 1.2;
  const nameLh = 1.25;
  let namePt = fontPtFromCqw(2.7, sheet.w);
  doc.setFont('times', 'bold');
  doc.setFontSize(namePt);
  let nameLines = asLines(
    doc.splitTextToSize(participant.name || 'Nome do participante', nameMaxW)
  ).slice(0, 2);
  if (nameLines.length > 1) {
    namePt = fontPtFromCqw(2.2, sheet.w);
    doc.setFontSize(namePt);
    nameLines = asLines(
      doc.splitTextToSize(participant.name || 'Nome do participante', nameMaxW)
    ).slice(0, 2);
  }
  const introPt = fontPtFromCqw(1.35, sheet.w);
  const stack: Array<{ text: string; pt: number; lh: number; font: 'times' | 'helvetica'; style: 'bold' | 'italic' | 'normal' }> = [];
  if (presentation.showIntro) {
    stack.push({ text: 'Certificamos que', pt: introPt, lh: introLh, font: 'times', style: 'italic' });
  }
  nameLines.forEach((line) => {
    stack.push({ text: line, pt: namePt, lh: nameLh, font: 'times', style: 'bold' });
  });
  const nameStackH = stack.reduce((sum, line) => sum + line.pt * MM_PER_PT * line.lh, 0);
  let cursor = nameBoxTop + Math.max(0, (nameBoxH - nameStackH) / 2);
  stack.forEach((line) => {
    doc.setFont(line.font, line.style);
    doc.setTextColor(line.style === 'bold' ? 11 : 20, line.style === 'bold' ? 31 : 39, line.style === 'bold' ? 92 : 94);
    drawLine(doc, line.text, centerX, cursor, line.pt, line.lh);
    cursor += line.pt * MM_PER_PT * line.lh;
  });

  const bodyMaxW = sheet.w * 0.76;
  const bodyTop = yOf(0.524);
  const bodyH = sheet.h * 0.135;
  const bodyLh = 1.45;
  const bodySource = semedBodyText(event);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(31, 47, 92);
  let bodyCqw = SEMED_BODY_MAX_CQW;
  let bodyPt = fontPtFromCqw(bodyCqw, sheet.w);
  let bodyLines = asLines(doc.splitTextToSize(bodySource, bodyMaxW));
  let bodyFits = false;
  while (bodyCqw >= SEMED_BODY_MIN_CQW - 0.001) {
    bodyPt = fontPtFromCqw(bodyCqw, sheet.w);
    doc.setFontSize(bodyPt);
    bodyLines = asLines(doc.splitTextToSize(bodySource, bodyMaxW));
    const needed = bodyLines.length * bodyPt * MM_PER_PT * bodyLh;
    if (needed <= bodyH) {
      bodyFits = true;
      break;
    }
    bodyCqw -= 0.05;
  }
  if (!bodyFits) {
    bodyPt = fontPtFromCqw(SEMED_BODY_MIN_CQW, sheet.w);
    doc.setFontSize(bodyPt);
    bodyLines = asLines(doc.splitTextToSize(bodySource, bodyMaxW));
    const maxLines = Math.max(1, Math.floor(bodyH / (bodyPt * MM_PER_PT * bodyLh)));
    bodyLines = bodyLines.slice(0, maxLines);
  }
  const bodyStackH = bodyLines.length * bodyPt * MM_PER_PT * bodyLh;
  cursor = bodyTop + Math.max(0, (bodyH - bodyStackH) / 2);
  bodyLines.forEach((line) => {
    drawLine(doc, line, centerX, cursor, bodyPt, bodyLh);
    cursor += bodyPt * MM_PER_PT * bodyLh;
  });

  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  const hoursPt = fontPtFromCqw(1.7, sheet.w);
  const hoursFontMm = hoursPt * MM_PER_PT;
  const hoursBoxTop = yOf(0.674);
  const hoursBoxH = sheet.h * 0.065;
  const hoursLineTop = hoursBoxTop + (hoursBoxH - hoursFontMm) / 2;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 92);
  doc.setFontSize(hoursPt);
  doc.text(
    `${formatFormationHours(hours)} horas`,
    xOf(0.605),
    baselineInLineBox(hoursLineTop, hoursPt, 1)
  );

  const footerLines: Array<{ text: string; cqw: number; bold?: boolean }> = [];
  if (event.signerRole) footerLines.push({ text: event.signerRole, cqw: 1.35, bold: true });
  if (event.issuedText) footerLines.push({ text: event.issuedText, cqw: 1.15 });
  footerLines.push({ text: `Código: ${participant.certificateCode}`, cqw: 1 });
  cursor = yOf(0.802);
  const footerLh = 1.2;
  footerLines.forEach((line) => {
    const pt = fontPtFromCqw(line.cqw, sheet.w);
    doc.setFont('helvetica', line.bold ? 'bold' : 'normal');
    doc.setTextColor(line.bold ? 11 : 31, line.bold ? 31 : 47, line.bold ? 92 : 92);
    drawLine(doc, line.text, centerX, cursor, pt, footerLh);
    cursor += pt * MM_PER_PT * footerLh + sheet.h * 0.004;
  });

  const link = event.verifyUrl ? validationLink(event.verifyUrl, participant.certificateCode) : '';
  if (link) {
    const qr = await toDataURL(link, { margin: 0, width: 256 });
    const size = sheet.w * 0.072;
    doc.addImage(qr, 'PNG', xOf(0.11), yOf(0.79), size, size);
  }

  return !bodyFits;
}

function drawSemedBack(
  doc: jsPDF,
  event: FormationCertificateEvent,
  participant: FormationParticipant,
  pageW: number,
  pageH: number
) {
  const sheet = semedSheet(pageW, pageH);
  const heading = semedBackHeading(event);
  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  const inset = Math.min(sheet.w, sheet.h) * 0.022;
  const left = sheet.x + sheet.w * 0.08;
  const right = sheet.x + sheet.w * 0.92;

  doc.setFillColor(244, 247, 251);
  doc.rect(0, 0, pageW, pageH, 'F');
  doc.rect(sheet.x, sheet.y, sheet.w, sheet.h, 'F');

  doc.setDrawColor(212, 160, 23);
  doc.setLineWidth(0.5);
  doc.rect(sheet.x + inset, sheet.y + inset, sheet.w - inset * 2, sheet.h - inset * 2);

  const headerH = sheet.h * 0.11;
  doc.setFillColor(11, 31, 92);
  doc.rect(sheet.x + inset, sheet.y + inset, sheet.w - inset * 2, headerH, 'F');
  doc.setTextColor(245, 200, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontPtFromCqw(2, sheet.w));
  doc.text('TEMÁTICAS E CARGAS HORÁRIAS', sheet.x + sheet.w / 2, sheet.y + inset + headerH * 0.62, {
    align: 'center',
  });

  let y = sheet.y + inset + headerH + sheet.h * 0.055;
  doc.setTextColor(20, 39, 94);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontPtFromCqw(1.35, sheet.w));
  const headingLines = asLines(doc.splitTextToSize(heading, sheet.w * 0.8));
  doc.text(headingLines, sheet.x + sheet.w / 2, y, { align: 'center' });
  y += headingLines.length * 5.5 + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontPtFromCqw(1.4, sheet.w));
  doc.setTextColor(11, 31, 92);
  doc.text('Encontro', left, y);
  doc.text('Carga horária', right, y, { align: 'right' });
  y += 2.2;
  doc.setDrawColor(212, 160, 23);
  doc.setLineWidth(0.35);
  doc.line(left, y, right, y);
  y += 6.5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(31, 47, 92);
  doc.setFontSize(fontPtFromCqw(1.3, sheet.w));
  const footerY = sheet.y + sheet.h * 0.86;
  (event.topics || []).forEach((topic, index) => {
    if (y > footerY - 8) return;
    const lines = asLines(doc.splitTextToSize(`${index + 1}. ${topic.text}`, sheet.w * 0.68));
    doc.text(lines, left, y);
    doc.text(`${formatFormationHours(Number(topic.hours || 0))} h`, right, y, { align: 'right' });
    y += Math.max(6.5, lines.length * 5);
  });

  doc.setDrawColor(212, 160, 23);
  doc.line(left, footerY, right, footerY);
  doc.setFontSize(fontPtFromCqw(1.2, sheet.w));
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(31, 47, 92);
  doc.text(`${participant.name} · ${participant.certificateCode}`, left, footerY + 6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 31, 92);
  doc.text(`Total: ${formatFormationHours(hours)} horas`, right, footerY + 6, { align: 'right' });
}

function withPresentation(event: FormationCertificateEvent): FormationCertificateEvent {
  const presentation = resolveFormationPresentation(event);
  return {
    ...event,
    design: presentation.design,
    subtitle: presentation.subtitle,
    showCertificationIntro: presentation.showIntro,
  };
}

function formationParticipantFileStem(name: string): string {
  const safe = sanitizePathSegment(name, 'participante').replace(/\s+/g, '_');
  return safe || 'participante';
}

function uniqueFormationPdfFileName(name: string, usedCounts: Map<string, number>): string {
  const stem = formationParticipantFileStem(name);
  const next = (usedCounts.get(stem) || 0) + 1;
  usedCounts.set(stem, next);
  return next === 1
    ? `certificado_formacao_${stem}.pdf`
    : `certificado_formacao_${stem}_${next}.pdf`;
}

function formationZipFileName(event: FormationCertificateEvent): string {
  const title = sanitizePathSegment(event.title || 'formacao', 'formacao').replace(/\s+/g, '_');
  const date = new Date().toISOString().slice(0, 10);
  return `certificados_formacao_${title}_${date}.zip`;
}

async function buildFormationCertificatePdf(
  event: FormationCertificateEvent,
  participant: FormationParticipant
): Promise<{ blob: Blob; bodyOverflow: boolean }> {
  const view = withPresentation(event);
  const width = 297;
  const height = 210;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let bodyOverflow = false;
  if (view.design === SEMED_LIMOEIRO_DESIGN) {
    bodyOverflow = await drawSemed(doc, view, participant, width, height);
    doc.addPage();
    drawSemedBack(doc, view, participant, width, height);
  } else {
    drawFront(doc, view, participant, width, height);
    doc.addPage();
    drawBack(doc, view, participant, width, height);
  }
  return { blob: doc.output('blob'), bodyOverflow };
}

export async function downloadFormationCertificatePdf(
  event: FormationCertificateEvent,
  participant: FormationParticipant
): Promise<{ bodyOverflow: boolean }> {
  const { blob, bodyOverflow } = await buildFormationCertificatePdf(event, participant);
  const fileName = uniqueFormationPdfFileName(participant.name, new Map());
  downloadBlob(blob, fileName);
  return { bodyOverflow };
}

async function buildParticipantPdfWithRetry(
  event: FormationCertificateEvent,
  participant: FormationParticipant
): Promise<{ blob: Blob; bodyOverflow: boolean } | null> {
  try {
    return await buildFormationCertificatePdf(event, participant);
  } catch {
    try {
      return await buildFormationCertificatePdf(event, participant);
    } catch {
      return null;
    }
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function countFilesInZip(zipBlob: Blob): Promise<number> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(zipBlob);
  return Object.values(zip.files).filter((entry) => !entry.dir).length;
}

export async function downloadFormationCertificatesBatch(
  event: FormationCertificateEvent,
  participants: FormationParticipant[],
  onProgress?: (current: number, total: number) => void
): Promise<FormationBatchDownloadResult> {
  const total = participants.length;
  const entries: { path: string; blob: Blob }[] = [];
  const missingNames: string[] = [];
  const usedCounts = new Map<string, number>();
  let bodyOverflow = false;

  for (let index = 0; index < participants.length; index += 1) {
    const participant = participants[index];
    onProgress?.(index + 1, total);
    const built = await buildParticipantPdfWithRetry(event, participant);
    if (!built) {
      missingNames.push(participant.name);
    } else {
      if (built.bodyOverflow) bodyOverflow = true;
      entries.push({
        path: uniqueFormationPdfFileName(participant.name, usedCounts),
        blob: built.blob,
      });
    }
    await yieldToUi();
  }

  let downloaded = 0;
  if (entries.length > 0) {
    const zipBlob = await generateZipBlob(entries);
    // Contagem final pelos arquivos realmente presentes no ZIP.
    downloaded = await countFilesInZip(zipBlob);
    downloadBlob(zipBlob, formationZipFileName(event));
  }

  return {
    total,
    downloaded,
    missingNames,
    bodyOverflow,
  };
}
