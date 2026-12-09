import { jsPDF } from 'jspdf';
import { toDataURL } from 'qrcode';
import type {
  FormationCertificateEvent,
  FormationParticipant,
  FormationTopic,
} from '@/types/formation-certificates';
import {
  SEMED_LIMOEIRO_DESIGN,
  formatFormationHours,
  resolveFormationPresentation,
  semedArtworkUrl,
  semedBodyText,
} from './semedLimoeiroDesign';

function fillTokens(text: string, event: FormationCertificateEvent) {
  return text
    .replaceAll('{publico}', event.audience || '')
    .replaceAll('{formador}', event.trainer || '')
    .replaceAll('{ano}', event.year || '');
}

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
  const body = fillTokens(event.certificateText || '', event);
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

async function drawSemed(
  doc: jsPDF,
  event: FormationCertificateEvent,
  participant: FormationParticipant,
  width: number,
  height: number
) {
  const presentation = resolveFormationPresentation(event);
  const artwork = await loadArtwork();
  doc.addImage(artwork, 'JPEG', 0, 0, width, height);

  doc.setFillColor(244, 247, 251);
  doc.rect(width * 0.08, height * 0.52, width * 0.84, height * 0.145, 'F');

  if (presentation.showIntro) {
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    doc.setTextColor(20, 39, 94);
    doc.text('Certificamos que', width / 2, height * 0.435, { align: 'center' });
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(11, 31, 92);
  const nameLines = asLines(
    doc.splitTextToSize(participant.name || 'Nome do participante', width * 0.7)
  ).slice(0, 2);
  doc.text(nameLines, width / 2, height * 0.455, { align: 'center' });

  doc.setTextColor(31, 47, 92);
  doc.setFont('helvetica', 'normal');
  const bodyWidth = width * 0.72;
  doc.setFontSize(12);
  let body = asLines(doc.splitTextToSize(semedBodyText(event.trainer, event.year), bodyWidth));
  if (body.length > 4) {
    doc.setFontSize(10);
    body = asLines(doc.splitTextToSize(semedBodyText(event.trainer, event.year), bodyWidth));
  }
  doc.text(body.slice(0, 5), width / 2, height * 0.548, { align: 'center', lineHeightFactor: 1.35 });

  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 31, 92);
  doc.text(`${formatFormationHours(hours)} horas`, width * 0.605, height * 0.708);

  let footerY = height * 0.835;
  if (event.signerRole) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(event.signerRole, width / 2, footerY, { align: 'center' });
    footerY += 6;
  }
  if (event.issuedText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(event.issuedText, width / 2, footerY, { align: 'center' });
    footerY += 5;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Código: ${participant.certificateCode}`, width / 2, footerY, { align: 'center' });

  const link = event.verifyUrl ? validationLink(event.verifyUrl, participant.certificateCode) : '';
  if (link) {
    const qr = await toDataURL(link, { margin: 0, width: 256 });
    const size = 18;
    doc.addImage(qr, 'PNG', width * 0.11, height * 0.79, size, size);
  }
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

export async function downloadFormationCertificatePdf(
  event: FormationCertificateEvent,
  participant: FormationParticipant
) {
  const view = withPresentation(event);
  const width = 297;
  const height = 210;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  if (view.design === SEMED_LIMOEIRO_DESIGN) {
    await drawSemed(doc, view, participant, width, height);
  } else {
    drawFront(doc, view, participant, width, height);
    doc.addPage();
    drawBack(doc, view, participant, width, height);
  }
  const safeName = participant.name.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') || 'participante';
  doc.save(`certificado_formacao_${safeName}.pdf`);
}

export async function downloadFormationCertificatesBatch(
  event: FormationCertificateEvent,
  participants: FormationParticipant[]
) {
  for (const participant of participants) {
    await downloadFormationCertificatePdf(event, participant);
  }
}
