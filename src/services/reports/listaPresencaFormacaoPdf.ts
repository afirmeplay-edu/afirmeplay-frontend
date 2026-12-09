import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanitizeFilenamePart } from '@/components/formacao-continuada/formacaoContinuadaFormat';
import { formatDataBr, formatDuracao } from '@/types/formacao-continuada';
import type { ListaPresencaPdfInput } from '@/types/formacao-continuada';
import { downloadBlob } from '@/services/reports/hierarchicalDownload';
import { urlToPngAsset } from '@/utils/pdfCityBranding';

type JsPdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function buildFilename(formacaoTitulo: string, dataIso: string): string {
  const [y, m, d] = dataIso.split('-');
  const dataPart = y && m && d ? `${d}-${m}-${y}` : dataIso;
  return `Lista_Presenca_${sanitizeFilenamePart(formacaoTitulo)}_${dataPart}.pdf`;
}

export async function downloadListaPresencaFormacaoPdf(
  input: ListaPresencaPdfInput,
): Promise<string> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPdfWithAutoTable;
  const margin = 14;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;

  const logo = await urlToPngAsset('/LOGO-1.png');

  const drawHeaderBlock = (startY: number): number => {
    let y = startY;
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
    doc.text('Lista de presença', pageWidth / 2, y, { align: 'center' });
    y += 7;

    doc.setFontSize(11);
    doc.text(input.formacao.titulo, pageWidth / 2, y, { align: 'center' });
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(70, 70, 70);
    const meta = [input.formacao.instituicao, input.formacao.municipioLabel, input.formacao.formador]
      .filter(Boolean)
      .join(' · ');
    const metaLines = doc.splitTextToSize(meta, contentWidth);
    doc.text(metaLines, pageWidth / 2, y, { align: 'center' });
    y += metaLines.length * 4.5 + 3;

    const encontroLine = `${formatDataBr(input.encontro.data)} · ${input.encontro.tematica} · ${formatDuracao(input.encontro.duracaoMinutos)}`;
    const encLines = doc.splitTextToSize(encontroLine, contentWidth);
    doc.setTextColor(40, 40, 40);
    doc.text(encLines, pageWidth / 2, y, { align: 'center' });
    y += encLines.length * 4.5 + 4;

    return y;
  };

  const y = drawHeaderBlock(margin);

  const rows = input.profissionais.map((p, i) => [
    String(i + 1),
    p.referencia ? `${p.nome}\n${p.referencia}` : p.nome,
    '',
  ]);

  autoTable(doc, {
    startY: y,
    head: [['Nº', 'Profissional', 'Assinatura']],
    body: rows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 9,
      cellPadding: { top: 4, bottom: 4, left: 2, right: 2 },
      valign: 'middle',
      textColor: [30, 30, 30],
      lineColor: [180, 180, 180],
      lineWidth: 0.2,
      overflow: 'linebreak',
      minCellHeight: 12,
    },
    headStyles: {
      fillColor: [245, 245, 245],
      textColor: [30, 30, 30],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: contentWidth * 0.42 },
      2: { cellWidth: contentWidth * 0.48 },
    },
    margin: { left: margin, right: margin, bottom: 28 },
    rowPageBreak: 'avoid',
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        // Cabeçalho da tabela já se repete via autoTable; mantém margem superior limpa.
      }
    },
  });

  const finalY = doc.lastAutoTable?.finalY ?? y + 20;
  let footerY = finalY + 14;
  if (footerY > pageHeight - 24) {
    doc.addPage();
    footerY = margin + 10;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);
  doc.text('Responsável pela chamada: ____________________', margin, footerY);
  doc.text('Data: ___/___/______', margin, footerY + 8);

  const filename = buildFilename(input.formacao.titulo, input.encontro.data);
  const blob = doc.output('blob');
  downloadBlob(blob, filename);
  return filename;
}
