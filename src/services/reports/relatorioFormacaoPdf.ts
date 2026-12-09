import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calcularFrequenciaColetiva,
  formatIsoTimestampDateBr,
  formatIsoTimestampDateFilename,
  formatPercentPtBr,
  formatPeriodoEncontros,
  formatReferenciaProfissional,
  sanitizeFilenamePart,
} from '@/components/formacao-continuada/formacaoContinuadaFormat';
import { formatDataBr, formatDuracao } from '@/types/formacao-continuada';
import type { RelatorioImpressaoResponse } from '@/types/formacao-continuada';
import { downloadBlob } from '@/services/reports/hierarchicalDownload';
import { urlToPngAsset } from '@/utils/pdfCityBranding';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function buildFilename(formacaoTitulo: string, generatedAt: string): string {
  const datePart = formatIsoTimestampDateFilename(generatedAt);
  return `Relatorio_Frequencia_${sanitizeFilenamePart(formacaoTitulo)}_${datePart}.pdf`;
}

export async function downloadRelatorioFormacaoPdf(
  report: RelatorioImpressaoResponse,
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;

  const logo = await urlToPngAsset('/LOGO-1.png');

  let y = margin;

  if (logo?.dataUrl && logo.iw > 0 && logo.ih > 0) {
    const maxW = 42;
    const maxH = 14;
    const ratio = logo.iw / logo.ih;
    let lw = maxW;
    let lh = lw / ratio;
    if (lh > maxH) {
      lh = maxH;
      lw = lh * ratio;
    }
    doc.addImage(logo.dataUrl, 'PNG', (pageWidth - lw) / 2, y, lw, lh);
    y += lh + 6;
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('AfirmePlay', pageWidth / 2, y + 4, { align: 'center' });
    y += 12;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 30, 30);
  doc.text('Relatório de frequência', pageWidth / 2, y, { align: 'center' });
  y += 7;

  doc.setFontSize(11);
  const titleLines = doc.splitTextToSize(report.formation.title, contentWidth);
  doc.text(titleLines, pageWidth / 2, y, { align: 'center' });
  y += titleLines.length * 5 + 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 70, 70);

  const meta = [
    report.formation.institution,
    report.formation.municipality?.label || report.formation.municipality?.name,
    report.formation.trainerOrTeam,
  ]
    .filter(Boolean)
    .join(' · ');

  if (meta) {
    const metaLines = doc.splitTextToSize(meta, contentWidth);
    doc.text(metaLines, pageWidth / 2, y, { align: 'center' });
    y += metaLines.length * 4.5 + 2;
  }

  const periodo = formatPeriodoEncontros(report.meetings);
  const cargaTotal =
    report.formation.totalWorkloadFormatted ||
    formatDuracao(report.formation.totalWorkloadMinutes);
  const frequenciaColetiva = calcularFrequenciaColetiva(report.professionals);
  const minPercent = report.minAttendancePercent ?? report.formation.minAttendancePercent;

  const summaryLine = [
    periodo,
    cargaTotal,
    `Mínimo de ${formatPercentPtBr(minPercent)}`,
    `Frequência coletiva de ${formatPercentPtBr(frequenciaColetiva)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  doc.setTextColor(40, 40, 40);
  const summaryLines = doc.splitTextToSize(summaryLine, contentWidth);
  doc.text(summaryLines, pageWidth / 2, y, { align: 'center' });
  y += summaryLines.length * 4.5 + 2;

  const generatedDateBr = formatIsoTimestampDateBr(report.generatedAt);
  const noteText = `Percentuais provisórios quando há chamadas pendentes. Relatório de ${generatedDateBr}.`;
  doc.setFontSize(8.5);
  doc.setTextColor(95, 95, 95);
  const noteLines = doc.splitTextToSize(noteText, contentWidth);
  doc.text(noteLines, pageWidth / 2, y, { align: 'center' });
  y += noteLines.length * 4 + 4;

  // Tabela de profissionais
  const professionalRows = report.professionals.map((p) => {
    const ref = formatReferenciaProfissional(p.roleLabel, p.schoolNames, p.email);
    const nameCell = ref ? `${p.name}\n${ref}` : p.name;
    const hoursCell = p.completedWorkloadFormatted || formatDuracao(p.completedMinutes);
    return [
      nameCell,
      hoursCell,
      formatPercentPtBr(p.attendancePercent),
      String(p.pendingCount ?? 0),
      p.situationLabel || p.situation,
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['Profissional', 'Horas', 'Frequência', 'Pendências', 'Situação']],
    body:
      professionalRows.length > 0
        ? professionalRows
        : [['Nenhum profissional vinculado nesta formação.', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 3, bottom: 3, left: 2.5, right: 2.5 },
      valign: 'middle',
      textColor: [30, 30, 30],
      lineColor: [185, 185, 185],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [245, 245, 245],
      textColor: [30, 30, 30],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.42 },
      1: { cellWidth: contentWidth * 0.13, halign: 'right' },
      2: { cellWidth: contentWidth * 0.14, halign: 'right' },
      3: { cellWidth: contentWidth * 0.12, halign: 'center' },
      4: { cellWidth: contentWidth * 0.19 },
    },
    margin: { left: margin, right: margin, bottom: 16 },
    rowPageBreak: 'avoid',
  });

  let meetingsStartY = (doc.lastAutoTable?.finalY ?? y + 20) + 10;
  if (meetingsStartY > pageHeight - 36) {
    doc.addPage();
    meetingsStartY = margin + 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(30, 30, 30);
  doc.text('Encontros', margin, meetingsStartY);
  meetingsStartY += 4;

  const meetingRows = report.meetings.map((m) => [
    m.topic || '—',
    m.meetingDateFormatted || formatDataBr(m.meetingDate),
    m.workloadFormatted || formatDuracao(m.totalMinutes),
    String(m.participatedCount ?? 0),
    String(m.pendingCount ?? 0),
  ]);

  autoTable(doc, {
    startY: meetingsStartY,
    head: [['Temática', 'Data', 'Duração', 'Com presença', 'Pendências']],
    body:
      meetingRows.length > 0
        ? meetingRows
        : [['Nenhum encontro cadastrado nesta formação.', '', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 3, bottom: 3, left: 2.5, right: 2.5 },
      valign: 'middle',
      textColor: [30, 30, 30],
      lineColor: [185, 185, 185],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [245, 245, 245],
      textColor: [30, 30, 30],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.42 },
      1: { cellWidth: contentWidth * 0.15, halign: 'center' },
      2: { cellWidth: contentWidth * 0.15, halign: 'right' },
      3: { cellWidth: contentWidth * 0.15, halign: 'center' },
      4: { cellWidth: contentWidth * 0.13, halign: 'center' },
    },
    margin: { left: margin, right: margin, bottom: 16 },
    rowPageBreak: 'avoid',
  });

  const filename = buildFilename(report.formation.title, report.generatedAt);
  const blob = doc.output('blob');
  downloadBlob(blob, filename);
  return filename;
}
