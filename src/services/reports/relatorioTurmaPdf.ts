import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { RelatorioTurmaPdfLabels, RelatorioTurmaSecao } from '@/types/relatorio-turma';
import {
  STANDARD_PDF_COLORS,
  STANDARD_PDF_MARGIN,
  buildStandardPdfFileName,
  drawStandardPageNumbers,
  drawStandardReportCover,
  drawStandardSectionTitle,
  ensureStandardSpace,
  getLastAutoTableFinalY,
  loadStandardPdfBranding,
  standardAutoTableStyles,
} from '@/services/reports/standardReportPdfLayout';

const C = STANDARD_PDF_COLORS;
const MARGIN = STANDARD_PDF_MARGIN;
const BAR_NOTA: [number, number, number] = [51, 101, 138];
const BAR_PROF: [number, number, number] = [117, 142, 79];

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function drawKpis(doc: jsPDF, secao: RelatorioTurmaSecao, y: number): number {
  const pageW = doc.internal.pageSize.getWidth();
  const gap = 4;
  const cardW = (pageW - MARGIN * 2 - gap * 2) / 3;
  const cardH = 16;
  const items: Array<{ label: string; value: string }> = [
    { label: 'Nota geral', value: formatNumber(secao.mediaNotaGeral) },
    { label: 'Proficiência geral', value: formatNumber(secao.mediaProficienciaGeral, 0) },
    {
      label: 'Participação',
      value: secao.participacao
        ? `${formatPercent(secao.participacao.percentual)} (${secao.participacao.avaliados}/${secao.participacao.matriculados})`
        : '—',
    },
  ];

  items.forEach((item, idx) => {
    const x = MARGIN + idx * (cardW + gap);
    doc.setFillColor(...C.bgLight);
    doc.setDrawColor(...C.borderLight);
    doc.setLineWidth(0.3);
    doc.rect(x, y, cardW, cardH, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...C.textGray);
    doc.text(item.label, x + 2.5, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...C.textDark);
    doc.text(item.value, x + 2.5, y + 12);
  });

  return y + cardH + 6;
}

function drawHorizontalBars(
  doc: jsPDF,
  title: string,
  rows: Array<{ label: string; value: number }>,
  color: [number, number, number],
  y: number,
  x: number,
  width: number
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...C.primary);
  doc.text(title, x, y);
  let cy = y + 3;
  const max = Math.max(...rows.map((r) => r.value), 1);
  const barMaxW = width - 42;

  for (const row of rows.slice(0, 12)) {
    cy += 5.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...C.textDark);
    const label = doc.splitTextToSize(row.label, 28) as string[];
    doc.text(label[0] || '—', x, cy);
    const barW = Math.max(1, (row.value / max) * barMaxW);
    doc.setFillColor(...C.borderLight);
    doc.rect(x + 30, cy - 2.8, barMaxW, 3.2, 'F');
    doc.setFillColor(...color);
    doc.rect(x + 30, cy - 2.8, barW, 3.2, 'F');
    doc.setFontSize(6);
    doc.setTextColor(...C.textGray);
    doc.text(formatNumber(row.value, row.value >= 100 ? 0 : 1), x + 30 + barMaxW + 1.5, cy);
  }

  if (rows.length > 12) {
    cy += 4;
    doc.setFontSize(6);
    doc.setTextColor(...C.textGray);
    doc.text(`+${rows.length - 12} turmas (ver tabela)`, x, cy);
  }

  return Math.max(cy + 4, y + 8);
}

function drawSectionHeader(doc: jsPDF, secao: RelatorioTurmaSecao, y: number): number {
  const pageW = doc.internal.pageSize.getWidth();
  const boxH = 18;
  y = ensureStandardSpace(doc, y, boxH + 40);
  doc.setFillColor(...C.bgLight);
  doc.setDrawColor(...C.borderLight);
  doc.setLineWidth(0.35);
  doc.rect(MARGIN, y, pageW - MARGIN * 2, boxH, 'FD');
  doc.setFillColor(...C.primary);
  doc.rect(MARGIN, y, 2.5, boxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...C.textDark);
  doc.text(secao.escolaNome || 'Escola', MARGIN + 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...C.textGray);
  doc.text(`Avaliação: ${secao.avaliacaoTitulo || '—'}`, MARGIN + 5, y + 11);
  doc.text(`Município: ${secao.municipioNome || '—'}`, MARGIN + 5, y + 15.5);
  return y + boxH + 5;
}

export async function generateRelatorioTurmaPdf(params: {
  secoes: RelatorioTurmaSecao[];
  labels: RelatorioTurmaPdfLabels;
  cityId: string | null;
}): Promise<void> {
  const { secoes, labels, cityId } = params;
  const branding = await loadStandardPdfBranding(cityId);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const contentW = pageW - MARGIN * 2;

  drawStandardReportCover(doc, {
    title: 'Relatório por turma',
    subtitle: labels.municipio,
    filterRows: [
      ['Estado', labels.estado],
      ['Município', labels.municipio],
      ['Escolas', labels.escolas],
      ['Avaliações', labels.avaliacoes],
      ['Alunos', labels.alunos],
    ],
    note: 'Indicadores compactos por turma: nota geral, proficiência geral, participação e níveis.',
    branding,
  });

  doc.addPage();
  let y = MARGIN;

  for (const secao of secoes) {
    y = drawSectionHeader(doc, secao, y);

    if (secao.error) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C.textGray);
      const lines = doc.splitTextToSize(secao.error, contentW) as string[];
      doc.text(lines, MARGIN, y);
      y += lines.length * 4 + 8;
      continue;
    }

    y = drawKpis(doc, secao, y);

    const chartRowsNota = secao.turmas
      .filter((t) => t.nota != null)
      .map((t) => ({ label: t.turma, value: t.nota as number }));
    const chartRowsProf = secao.turmas
      .filter((t) => t.proficiencia != null)
      .map((t) => ({ label: t.turma, value: t.proficiencia as number }));

    if (chartRowsNota.length || chartRowsProf.length) {
      y = ensureStandardSpace(doc, y, 45);
      const colW = (contentW - 6) / 2;
      const y1 = chartRowsNota.length
        ? drawHorizontalBars(doc, 'Nota geral por turma', chartRowsNota, BAR_NOTA, y, MARGIN, colW)
        : y;
      const y2 = chartRowsProf.length
        ? drawHorizontalBars(
            doc,
            'Proficiência geral por turma',
            chartRowsProf,
            BAR_PROF,
            y,
            MARGIN + colW + 6,
            colW
          )
        : y;
      // Pequeno respiro antes da seção Turmas
      y = Math.max(y1, y2) + 8;
    }

    y = ensureStandardSpace(doc, y, 35);
    // afterGap menor: título colado à tabela correspondente
    y = drawStandardSectionTitle(doc, 'Turmas', y, { afterGap: 4 });

    autoTable(doc, {
      ...standardAutoTableStyles,
      startY: y,
      styles: { ...standardAutoTableStyles.styles, fontSize: 7, cellPadding: 1.2 },
      headStyles: { ...standardAutoTableStyles.headStyles, fontSize: 6.5, cellPadding: 1.2 },
      head: [
        [
          'Turma',
          'Mat.',
          'Aval.',
          '%',
          'Nota',
          'Prof.',
          'A.Bás.',
          'Bás.',
          'Adeq.',
          'Avan.',
        ],
      ],
      body: secao.turmas.map((t) => [
        t.shift ? `${t.turma} (${t.shift})` : t.turma,
        String(t.matriculados),
        String(t.avaliados),
        formatPercent(t.percentual),
        formatNumber(t.nota),
        formatNumber(t.proficiencia, 0),
        String(t.abaixo_do_basico),
        String(t.basico),
        String(t.adequado),
        String(t.avancado),
      ]),
      columnStyles: {
        0: { cellWidth: 32 },
        1: { halign: 'right', cellWidth: 12 },
        2: { halign: 'right', cellWidth: 12 },
        3: { halign: 'right', cellWidth: 14 },
        4: { halign: 'right', cellWidth: 14 },
        5: { halign: 'right', cellWidth: 14 },
        6: { halign: 'right', cellWidth: 14 },
        7: { halign: 'right', cellWidth: 12 },
        8: { halign: 'right', cellWidth: 12 },
        9: { halign: 'right', cellWidth: 12 },
      },
    });
    y = getLastAutoTableFinalY(doc, y);

    if (secao.disciplinasExtra.length > 0 && secao.turmas.length > 0) {
      y = ensureStandardSpace(doc, y, 35);
      y = drawStandardSectionTitle(doc, 'Disciplinas por turma (nota / proficiência)', y, {
        afterGap: 4,
      });
      const head = ['Turma', ...secao.disciplinasExtra];
      const body = secao.turmas.map((t) => [
        t.turma,
        ...secao.disciplinasExtra.map((disc) => {
          const cell = secao.porDisciplina[disc]?.[t.turma];
          if (!cell) return '—';
          return `${formatNumber(cell.nota)} / ${formatNumber(cell.proficiencia, 0)}`;
        }),
      ]);
      autoTable(doc, {
        ...standardAutoTableStyles,
        startY: y,
        styles: { ...standardAutoTableStyles.styles, fontSize: 6.5, cellPadding: 1.1 },
        headStyles: { ...standardAutoTableStyles.headStyles, fontSize: 6, cellPadding: 1.1 },
        head: [head],
        body,
      });
      y = getLastAutoTableFinalY(doc, y);
    }

    y += 4;
  }

  drawStandardPageNumbers(doc);
  doc.save(buildStandardPdfFileName('relatorio_por_turma', labels.municipio));
}
