import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  RelatorioTurmaEscola,
  RelatorioTurmaNivelLabel,
  RelatorioTurmaPdfLabels,
} from '@/types/relatorio-turma';
import {
  STANDARD_PDF_COLORS,
  STANDARD_PDF_MARGIN,
  buildStandardPdfFileName,
  drawStandardPageNumbers,
  drawStandardReportCover,
  getLastAutoTableFinalY,
  loadStandardPdfBranding,
  standardAutoTableStyles,
} from '@/services/reports/standardReportPdfLayout';

const C = STANDARD_PDF_COLORS;
const MARGIN = STANDARD_PDF_MARGIN;

function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Mesma escala visual do frontend (reportTagStyles): vermelho, amarelo, verde claro, verde escuro. */
function nivelFillRgb(nivel: RelatorioTurmaNivelLabel | null | undefined): [number, number, number] {
  switch (nivel) {
    case 'Abaixo do Básico':
      return [220, 38, 38]; // red-600
    case 'Básico':
      return [234, 179, 8]; // yellow-500
    case 'Adequado':
      return [22, 163, 74]; // green-600
    case 'Avançado':
      return [22, 101, 52]; // green-800
    default:
      return C.textGray;
  }
}

function nivelTextRgb(nivel: RelatorioTurmaNivelLabel | null | undefined): [number, number, number] {
  // Amarelo do Básico precisa de texto escuro; demais níveis usam branco.
  return nivel === 'Básico' ? [113, 63, 18] : [255, 255, 255];
}

function drawSchoolHeader(doc: jsPDF, escola: RelatorioTurmaEscola, y: number): number {
  const pageW = doc.internal.pageSize.getWidth();
  const boxH = 16;

  doc.setFillColor(...C.bgLight);
  doc.setDrawColor(...C.borderLight);
  doc.setLineWidth(0.35);
  doc.rect(MARGIN, y, pageW - MARGIN * 2, boxH, 'FD');
  doc.setFillColor(...C.primary);
  doc.rect(MARGIN, y, 2.5, boxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...C.textDark);
  const title = (escola.escolaNome || 'Escola').toUpperCase();
  const titleLines = doc.splitTextToSize(title, pageW - MARGIN * 2 - 8) as string[];
  doc.text(titleLines[0] || 'ESCOLA', MARGIN + 5, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...C.textGray);
  const subtitle = `${escola.totalTurmas} ${escola.totalTurmas === 1 ? 'turma' : 'turmas'}${
    escola.municipioNome ? ` · ${escola.municipioNome}` : ''
  }`;
  doc.text(subtitle, MARGIN + 5, y + 12.5);

  return y + boxH + 5;
}

function drawKpis(doc: jsPDF, escola: RelatorioTurmaEscola, y: number): number {
  const pageW = doc.internal.pageSize.getWidth();
  const gap = 3;
  const cardW = (pageW - MARGIN * 2 - gap * 3) / 4;
  const hasBadge = Boolean(escola.nivelProficiencia);
  const cardH = hasBadge ? 26 : 20;

  const items: Array<{
    label: string;
    value: string;
    sub: string;
    badge?: RelatorioTurmaNivelLabel | null;
  }> = [
    {
      label: 'MÉDIA GERAL LP',
      value: formatNumber(escola.mediaLP),
      sub: 'Língua Portuguesa',
    },
    {
      label: 'MÉDIA GERAL MAT',
      value: formatNumber(escola.mediaMAT),
      sub: 'Matemática',
    },
    {
      label: 'MÉDIA GERAL',
      value: formatNumber(escola.mediaGeral),
      sub: 'Todas Disciplinas',
    },
    {
      label: 'PROFICIÊNCIA MÉDIA',
      value: formatNumber(escola.mediaProficiencia, 0),
      sub: 'Nível da escola',
      badge: escola.nivelProficiencia,
    },
  ];

  items.forEach((item, idx) => {
    const x = MARGIN + idx * (cardW + gap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...C.borderLight);
    doc.setLineWidth(0.3);
    doc.rect(x, y, cardW, cardH, 'FD');

    doc.setFillColor(...C.primary);
    doc.circle(x + 4.5, y + 5, 1.6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...C.textGray);
    doc.text(item.label, x + 8, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...C.textDark);
    doc.text(item.value, x + 3, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(...C.textGray);
    doc.text(item.sub, x + 3, y + 17.5);

    if (item.badge) {
      doc.setFillColor(...nivelFillRgb(item.badge));
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5);
      const badgeW = Math.min(cardW - 6, doc.getTextWidth(item.badge) + 4);
      doc.roundedRect(x + 3, y + 19.2, badgeW, 3.8, 0.8, 0.8, 'F');
      doc.setTextColor(...nivelTextRgb(item.badge));
      doc.text(item.badge, x + 5, y + 21.8);
    }
  });

  return y + cardH + 6;
}

function drawNivelCell(
  doc: jsPDF,
  data: {
    cell: { raw: unknown; x: number; y: number; width: number; height: number };
  }
) {
  const raw = String(data.cell.raw ?? '').trim();
  if (!raw || raw === '—') return;
  const nivel = raw as RelatorioTurmaNivelLabel;
  const padX = 1.2;
  const textW = doc.getTextWidth(raw);
  const boxW = Math.min(data.cell.width - padX * 2, textW + 3);
  const boxH = 4;
  const x = data.cell.x + padX;
  const y = data.cell.y + (data.cell.height - boxH) / 2;
  doc.setFillColor(...nivelFillRgb(nivel));
  doc.roundedRect(x, y, boxW, boxH, 0.8, 0.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(...nivelTextRgb(nivel));
  doc.text(raw, x + 1.5, y + 2.9);
}

export async function generateRelatorioTurmaPdf(params: {
  escolas: RelatorioTurmaEscola[];
  labels: RelatorioTurmaPdfLabels;
  cityId: string | null;
}): Promise<void> {
  const { escolas, labels, cityId } = params;
  const branding = await loadStandardPdfBranding(cityId);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const contentW = doc.internal.pageSize.getWidth() - MARGIN * 2;

  const instrumentosLabel = labels.avaliacoesLabel || 'Avaliações';
  const origem = labels.origem || 'Avaliação online';
  const seriesUnicas = Array.from(
    new Set(
      escolas.flatMap((e) => e.turmas.map((t) => String(t.serie || '').trim()).filter(Boolean))
    )
  );
  const seriesLabel =
    seriesUnicas.length === 0
      ? '—'
      : seriesUnicas.length <= 4
        ? seriesUnicas.join(', ')
        : `${seriesUnicas.length} séries`;
  drawStandardReportCover(doc, {
    title: 'Relatório por turma',
    subtitle: labels.municipio,
    filterRows: [
      ['Município', labels.municipio],
      ['Escolas', labels.escolas],
      ['Séries', seriesLabel],
      ['Alunos', labels.alunos],
      [instrumentosLabel, labels.avaliacoes],
      ['Estado', labels.estado],
      ['Origem', origem],
    ],
    note: `Um bloco por escola: médias LP/MAT/geral, proficiência e detalhe por turma (${origem}). Itens separados de 1º e 2º ano são reunidos.`,
    branding,
  });

  for (const escola of escolas) {
    doc.addPage();
    let y = MARGIN;

    y = drawSchoolHeader(doc, escola, y);

    if (escola.error) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...C.textGray);
      const lines = doc.splitTextToSize(escola.error, contentW) as string[];
      doc.text(lines, MARGIN, y);
      continue;
    }

    if (escola.avisos?.length) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...C.textGray);
      for (const aviso of escola.avisos) {
        const lines = doc.splitTextToSize(aviso, contentW) as string[];
        doc.text(lines, MARGIN, y);
        y += lines.length * 3.5 + 1;
      }
      y += 2;
    }

    y = drawKpis(doc, escola, y);

    autoTable(doc, {
      ...standardAutoTableStyles,
      startY: y,
      styles: { ...standardAutoTableStyles.styles, fontSize: 7, cellPadding: 1.4 },
      headStyles: {
        ...standardAutoTableStyles.headStyles,
        fontSize: 6.5,
        cellPadding: 1.4,
        fillColor: C.primary,
      },
      head: [
        [
          'Série',
          'Turma',
          'Nota Média LP',
          'Nota Média MAT',
          'Nota Média Geral',
          'Proficiência Média',
          'Nível de Proficiência',
        ],
      ],
      body: escola.turmas.map((t) => [
        t.serie,
        t.turma,
        formatNumber(t.notaLP),
        formatNumber(t.notaMAT),
        formatNumber(t.notaGeral),
        formatNumber(t.proficiencia, 0),
        t.nivel || '—',
      ]),
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 28 },
        2: { halign: 'right', cellWidth: 22 },
        3: { halign: 'right', cellWidth: 24 },
        4: { halign: 'right', cellWidth: 26 },
        5: { halign: 'right', cellWidth: 26 },
        6: { cellWidth: 32 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          data.cell.text = [''];
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          drawNivelCell(doc, data);
        }
      },
    });

    getLastAutoTableFinalY(doc, y);
  }

  drawStandardPageNumbers(doc);
  doc.save(buildStandardPdfFileName('relatorio_por_turma', labels.municipio));
}
