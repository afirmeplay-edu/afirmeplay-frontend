import type { ProcessedEvolutionData } from '@/components/evolution/EvolutionCharts';
import type {
  ComparisonResponse,
  EvolutionGroupsResponse,
} from '@/services/evaluation/evaluationComparisonApi';
import { EvolutionPDFLayout, type EvolutionPDFLayoutProps } from '@/components/evolution/EvolutionPDFLayout';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { loadCityBrandingForReportPdf, type PdfImageAsset, urlToPngAsset } from '@/utils/pdfCityBranding';
import {
  formatEvaluationClassNames,
  formatEvaluationGradeNames,
  sortEvaluationsByOrder,
} from '@/utils/evolution/evaluationScopeLabels';
import { formatEvolutionMetric, formatSignedEvolutionPercent } from '@/utils/evolution/formatEvolutionMetric';
import { readGeneralGradeStats } from '@/utils/evolution/evolutionSeries';
import {
  drawReportInfoCard,
  REPORT_INFO_CARD_TITLE,
} from '@/services/reports/standardReportPdfLayout';

export interface FilterInfo {
  state?: { id: string; name: string };
  municipality?: { id: string; name: string };
  school?: { id: string; name: string }; // Escola única (para compatibilidade)
  schools?: Array<{ id?: string; name: string }>; // Múltiplas escolas
  grade?: { id: string; name: string };
  class?: { id: string; name: string };
  areaTypeLabel?: string;
  periodStart?: string;
  periodEnd?: string;
  /** Label do filtro de tipo de alunos (Regular / ADAP / etc.) */
  alunos?: string;
  /** Relatório da aba Evolução por aluno */
  reportKind?: 'student';
  studentName?: string;
  studentSchoolName?: string;
  studentGradeName?: string;
  studentClassName?: string;
  /** Capa/subtítulo da aba Escola · Série · Turma */
  groupsReport?: boolean;
}

export interface EvolutionPdfOptions {
  instrumentLabel?: string;
  /** compare-groups por turma — seção Escola → Turma → tabela no PDF */
  groupsData?: EvolutionGroupsResponse | null;
}

function isStudentReport(filterInfo: FilterInfo | null | undefined): boolean {
  return filterInfo?.reportKind === 'student' || Boolean(filterInfo?.studentName?.trim());
}

/**
 * Captura uma seção individual do HTML como canvas
 * Otimizado para performance
 */
async function captureSection(
  element: HTMLElement,
  html2canvas: any,
  scale: number = 2.0
): Promise<HTMLCanvasElement> {
  // letterRendering:true cortava glifos no meio (ex.: nomes de turma).
  // Padding extra + overflow visible evitam crop na borda direita.
  const capturePadPx = 16;
  const captureWidth = Math.ceil(element.scrollWidth) + capturePadPx;
  const captureHeight = Math.ceil(element.scrollHeight) + 4;

  return await html2canvas(element, {
    scale, // Aumentado para melhor qualidade (2.0 é um bom equilíbrio)
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#ffffff',
    logging: false,
    width: captureWidth,
    height: captureHeight,
    windowWidth: captureWidth,
    windowHeight: captureHeight,
    removeContainer: true, // Remove container temporário após captura
    imageTimeout: 0, // Não esperar por imagens externas
    letterRendering: false,
    onclone: (_document: Document, cloned: HTMLElement) => {
      cloned.style.overflow = 'visible';
      cloned.style.boxSizing = 'border-box';
      cloned.style.paddingRight = `${capturePadPx}px`;
      cloned.style.maxWidth = 'none';
      cloned.querySelectorAll('h3, h4, h5, p, td, th, span').forEach((node) => {
        const el = node as HTMLElement;
        el.style.overflow = 'visible';
        el.style.textOverflow = 'clip';
        el.style.whiteSpace = el.tagName === 'TD' || el.tagName === 'TH' ? el.style.whiteSpace || 'normal' : 'normal';
        el.style.wordBreak = 'break-word';
        el.style.overflowWrap = 'anywhere';
      });
    },
    ignoreElements: (el) => {
      // Ignorar elementos que não são visíveis
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return true;
      }
      
      // Ignorar elementos de formulário que não são necessários para o PDF
      const tagName = el.tagName?.toLowerCase();
      const formElements = ['input', 'textarea', 'select', 'button', 'form'];
      if (formElements.includes(tagName)) {
        return true;
      }
      
      // Ignorar labels não associados (que causam os warnings)
      if (tagName === 'label') {
        const forAttr = (el as HTMLLabelElement).htmlFor;
        const hasInput = el.querySelector('input, textarea, select');
        if (!forAttr && !hasInput) {
          return true;
        }
      }
      
      // Ignorar elementos com role de formulário que não são visíveis no PDF
      const role = el.getAttribute('role');
      if (role === 'textbox' || role === 'combobox' || role === 'button') {
        return true;
      }
      
      return false;
    },
  });
}

/**
 * Adiciona uma seção ao PDF, criando nova página se necessário
 * Retorna a nova posição Y após adicionar a seção
 */
function addSectionToPDF(
  pdf: any,
  canvas: HTMLCanvasElement,
  currentY: number,
  pageHeight: number,
  marginTop: number,
  marginBottom: number,
  marginLeft: number,
  marginRight: number,
  imgWidth: number
): number {
  const usableHeight = pageHeight - marginTop - marginBottom;
  const usableWidth = imgWidth - marginLeft - marginRight;
  const imgHeight = (canvas.height * usableWidth) / canvas.width;

  let imgData: string;
  let imageFormat: string;
  try {
    imgData = canvas.toDataURL('image/png');
    imageFormat = 'PNG';
  } catch (error) {
    console.warn('Erro ao gerar PNG, usando JPEG:', error);
    imgData = canvas.toDataURL('image/jpeg', 0.95);
    imageFormat = 'JPEG';
  }

  // Seção cabe na página atual
  if (imgHeight <= usableHeight) {
    if (currentY + imgHeight > pageHeight - marginBottom) {
      pdf.addPage();
      currentY = marginTop;
    }
    // FAST = Flate no PNG embutido (sem perda visual); evita PDF enorme com scale 2.
    pdf.addImage(imgData, imageFormat, marginLeft, currentY, usableWidth, imgHeight, undefined, 'FAST');
    return currentY + imgHeight + 5;
  }

  // Seção maior que uma página: fatiar o canvas para não cortar números/legendas
  const pxPerMm = canvas.height / imgHeight;
  let srcY = 0;
  let firstSlice = true;

  while (srcY < canvas.height - 1) {
    const remainingPx = canvas.height - srcY;
    const sliceHeightMm = Math.min(usableHeight, remainingPx / pxPerMm);
    const sliceHeightPx = Math.max(1, Math.round(sliceHeightMm * pxPerMm));

    if (!firstSlice || currentY + sliceHeightMm > pageHeight - marginBottom) {
      pdf.addPage();
      currentY = marginTop;
    }

    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = sliceHeightPx;
    const ctx = sliceCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        srcY,
        canvas.width,
        sliceHeightPx,
        0,
        0,
        canvas.width,
        sliceHeightPx
      );
    }

    let sliceData: string;
    let sliceFormat: string;
    try {
      sliceData = sliceCanvas.toDataURL('image/png');
      sliceFormat = 'PNG';
    } catch {
      sliceData = sliceCanvas.toDataURL('image/jpeg', 0.95);
      sliceFormat = 'JPEG';
    }

    const drawnHeightMm = (sliceHeightPx * usableWidth) / canvas.width;
    pdf.addImage(sliceData, sliceFormat, marginLeft, currentY, usableWidth, drawnHeightMm, undefined, 'FAST');
    currentY += drawnHeightMm + 2;
    srcY += sliceHeightPx;
    firstSlice = false;

    sliceCanvas.width = 0;
    sliceCanvas.height = 0;
  }

  return currentY + 3;
}

// Paleta de cores institucional (baseada em AcertoNiveis.tsx e institutional_test_hybrid.html)
const COLORS = {
  primary: [124, 62, 237] as [number, number, number],      // #7c3aed - roxo principal
  textDark: [31, 41, 55] as [number, number, number],        // #1f2937 - preto texto
  textGray: [107, 114, 128] as [number, number, number],     // #6b7280 - cinza texto
  borderLight: [229, 231, 235] as [number, number, number],  // #e5e7eb - cinza borda
  bgLight: [250, 250, 250] as [number, number, number],      // #fafafa - fundo claro
  white: [255, 255, 255] as [number, number, number]         // branco
};

/**
 * Adiciona página de informações sobre filtros e avaliações selecionadas
 */
function addFiltersInfoPage(
  pdf: any,
  pageWidth: number,
  pageHeight: number,
  filterInfo: FilterInfo | null,
  evaluationNames: string[],
  processedData: ProcessedEvolutionData | null,
  ico?: { dataUrl: string; iw: number; ih: number } | null,
  instrumentLabel = 'avaliações'
): void {
  pdf.setFillColor(...COLORS.white);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');

  const margin = 15;
  const centerX = pageWidth / 2;
  const BAND_H = 20;

  // Cabeçalho compacto
  pdf.setFillColor(...COLORS.primary);
  pdf.rect(0, 0, pageWidth, BAND_H, 'F');
  if (ico?.dataUrl && ico.iw > 0 && ico.ih > 0) {
    const icoH = 14;
    const icoW = (ico.iw * icoH) / ico.ih;
    pdf.addImage(ico.dataUrl, 'PNG', margin, (BAND_H - icoH) / 2, icoW, icoH);
  } else {
    pdf.setFontSize(8);
    pdf.setTextColor(...COLORS.white);
    pdf.setFont('helvetica', 'bold');
    pdf.text('AFIRME PLAY', margin, BAND_H / 2 + 2);
  }
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(...COLORS.white);
  pdf.text('INFORMAÇÕES DO RELATÓRIO', pageWidth - margin, BAND_H / 2 + 2, { align: 'right' });

  let currentY = BAND_H + 10;

  // Card de filtros
  const cardW = pageWidth - margin * 2;
  const cardX = margin;
  const filterLines: Array<{ label: string; value: string }> = [];
  const studentReport = isStudentReport(filterInfo);

  if (studentReport && filterInfo?.studentName?.trim()) {
    filterLines.push({ label: 'ALUNO', value: filterInfo.studentName.trim() });
  }
  const studentSchool =
    filterInfo?.studentSchoolName?.trim() ||
    (filterInfo?.school?.name ? filterInfo.school.name : undefined);
  if (studentReport && studentSchool) {
    filterLines.push({ label: 'ESCOLA', value: studentSchool });
  }
  const studentGrade = filterInfo?.studentGradeName?.trim() || filterInfo?.grade?.name;
  const studentClass = filterInfo?.studentClassName?.trim() || filterInfo?.class?.name;
  if (studentReport && studentGrade) {
    filterLines.push({ label: 'SÉRIE', value: studentGrade });
  }
  if (studentReport && studentClass) {
    filterLines.push({ label: 'TURMA', value: studentClass });
  }

  if (filterInfo?.areaTypeLabel) filterLines.push({ label: 'TIPO DE ÁREA', value: filterInfo.areaTypeLabel });
  if (filterInfo?.state?.name) filterLines.push({ label: 'ESTADO', value: filterInfo.state.name });
  if (filterInfo?.municipality?.name) filterLines.push({ label: 'MUNICÍPIO', value: filterInfo.municipality.name });
  const schoolsToDisplay = filterInfo?.schools && filterInfo.schools.length > 0
    ? filterInfo.schools
    : filterInfo?.school
      ? [filterInfo.school]
      : [];
  if (!studentReport) {
    if (schoolsToDisplay.length === 1) {
      filterLines.push({ label: 'ESCOLA', value: schoolsToDisplay[0].name });
    } else if (schoolsToDisplay.length > 1) {
      filterLines.push({ label: 'ESCOLAS', value: `${schoolsToDisplay.length} escolas selecionadas` });
    } else {
      filterLines.push({ label: 'ESCOLAS', value: 'Todas' });
    }
    filterLines.push({ label: 'SÉRIE', value: filterInfo?.grade?.name || 'Todas' });
    if (filterInfo?.class?.name) filterLines.push({ label: 'TURMA', value: filterInfo.class.name });
  }
  if (filterInfo?.alunos?.trim()) {
    filterLines.push({ label: 'ALUNOS', value: filterInfo.alunos.trim() });
  }
  if (filterInfo?.periodStart || filterInfo?.periodEnd) {
    filterLines.push({ label: 'PERÍODO', value: `${filterInfo.periodStart || '—'} → ${filterInfo.periodEnd || '—'}` });
  }

  const evalLabel = evaluationNames?.length ? `${evaluationNames.length} ${instrumentLabel}` : `Nenhuma ${instrumentLabel.slice(0, -1)} selecionada`;
  filterLines.push({ label: instrumentLabel === 'gabaritos' ? 'GABARITOS' : 'AVALIAÇÕES', value: evalLabel });

  if (studentReport && evaluationNames.length > 0) {
    filterLines.push({
      label: 'TÍTULOS',
      value: evaluationNames.map((name, index) => `${index + 1}. ${name}`).join('\n'),
    });
  }

  currentY =
    drawReportInfoCard(pdf, currentY, filterLines, {
      title: REPORT_INFO_CARD_TITLE,
      cardWidth: cardW,
      cardX,
      labelWidth: 38,
      bodyFontSize: 9,
      titleFontSize: 10,
      rowH: 6,
      maxValueLines: 0,
    }) + 12;

  // Seção de Análise Estatística / Análise de Evolução
  if (processedData) {
    // Calcular estatísticas gerais
    const generalStats = readGeneralGradeStats(processedData.generalData || []);

    if (generalStats) {
      // Título da seção
      pdf.setFontSize(14);
      pdf.setTextColor(...COLORS.primary);
      pdf.setFont('helvetica', 'bold');
      pdf.text(
        processedData.seriesDiferentes ? 'COMPARAÇÃO ENTRE SÉRIES - GERAL' : 'ANÁLISE DE EVOLUÇÃO GERAL',
        margin,
        currentY
      );

      currentY += 15;

      // Layout em grid 2x2 para os cards
      const cardWidth = (pageWidth - 2 * margin - 10) / 2; // 2 colunas com gap de 10mm
      const cardHeight = 35;
      const cardGap = 10;
      const leftColX = margin;
      const rightColX = margin + cardWidth + cardGap;

      // Card 1: Média Geral
      pdf.setFillColor(...COLORS.bgLight);
      pdf.rect(leftColX, currentY, cardWidth, cardHeight, 'F');
      pdf.setDrawColor(...COLORS.borderLight);
      pdf.setLineWidth(0.5);
      pdf.rect(leftColX, currentY, cardWidth, cardHeight, 'S');
      
      pdf.setFontSize(9);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text('Média Geral', leftColX + 8, currentY + 8);
      
      pdf.setFontSize(16);
      pdf.setTextColor(...COLORS.textDark);
      pdf.setFont('helvetica', 'bold');
      pdf.text(formatEvolutionMetric(generalStats.media, 'nota'), leftColX + 8, currentY + 18);
      
      pdf.setFontSize(8);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text('pontos', leftColX + 8, currentY + 25);

      // Variação Total
      pdf.setFillColor(...COLORS.bgLight);
      pdf.rect(rightColX, currentY, cardWidth, cardHeight, 'F');
      pdf.setDrawColor(...COLORS.borderLight);
      pdf.setLineWidth(0.5);
      pdf.rect(rightColX, currentY, cardWidth, cardHeight, 'S');
      
      pdf.setFontSize(9);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text(processedData.seriesDiferentes ? 'Diferença Total' : 'Variação Total', rightColX + 8, currentY + 8);
      
      const variacaoColor =
        generalStats.variacaoTotal != null && generalStats.variacaoTotal > 0
          ? [16, 185, 129]
          : generalStats.variacaoTotal != null && generalStats.variacaoTotal < 0
            ? [239, 68, 68]
            : COLORS.textGray;
      pdf.setFontSize(16);
      pdf.setTextColor(variacaoColor[0], variacaoColor[1], variacaoColor[2]);
      pdf.setFont('helvetica', 'bold');
      pdf.text(
        formatSignedEvolutionPercent(generalStats.variacaoTotal).replace('\u2212', '-'),
        rightColX + 8,
        currentY + 18
      );
      
      pdf.setFontSize(8);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text('período', rightColX + 8, currentY + 25);

      currentY += cardHeight + 10;

      // Total de Avaliações
      pdf.setFillColor(...COLORS.bgLight);
      pdf.rect(leftColX, currentY, cardWidth, cardHeight, 'F');
      pdf.setDrawColor(...COLORS.borderLight);
      pdf.setLineWidth(0.5);
      pdf.rect(leftColX, currentY, cardWidth, cardHeight, 'S');
      
      pdf.setFontSize(9);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text('Total de Avaliações', leftColX + 8, currentY + 8);
      
      pdf.setFontSize(16);
      pdf.setTextColor(...COLORS.textDark);
      pdf.setFont('helvetica', 'bold');
      pdf.text(`${generalStats.totalAvaliacoes}`, leftColX + 8, currentY + 18);
      
      pdf.setFontSize(8);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      pdf.text('avaliações', leftColX + 8, currentY + 25);
    }
  }
}

/**
 * Adiciona capa ao PDF no padrão de AcertoNiveis.tsx
 */
async function addCoverPage(
  pdf: any,
  pageWidth: number,
  pageHeight: number,
  evaluationNames: string[],
  comparisonData: ComparisonResponse | null,
  filterInfo: FilterInfo | null,
  logoAsset: PdfImageAsset | null,
  instrumentLabel = 'avaliações'
): Promise<void> {
  // Garantir fundo branco limpo
  pdf.setFillColor(...COLORS.white);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');
  
  const centerX = pageWidth / 2;
  const BAND_H = 58;

  // Faixa superior roxa
  pdf.setFillColor(...COLORS.primary);
  pdf.rect(0, 0, pageWidth, BAND_H, 'F');

  // Logo na faixa
  let logoBottomInBand = 0;
  if (logoAsset?.dataUrl && logoAsset.iw > 0 && logoAsset.ih > 0) {
    const desiredLogoWidth = 38;
    const desiredLogoHeight = (logoAsset.ih * desiredLogoWidth) / logoAsset.iw;
    pdf.addImage(logoAsset.dataUrl, 'PNG', centerX - desiredLogoWidth / 2, 7, desiredLogoWidth, desiredLogoHeight);
    logoBottomInBand = 7 + desiredLogoHeight;
  } else {
    pdf.setFontSize(18);
    pdf.setTextColor(...COLORS.white);
    pdf.setFont('helvetica', 'bold');
    pdf.text('AFIRME PLAY', centerX, 22, { align: 'center' });
    logoBottomInBand = 28;
  }

  // Título na faixa
  const titleY = Math.max(logoBottomInBand + 5, BAND_H - 17);
  pdf.setTextColor(...COLORS.white);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.text(
    comparisonData?.series_diferentes ? 'COMPARAÇÃO ENTRE SÉRIES' : 'ANÁLISE DE EVOLUÇÃO',
    centerX,
    titleY,
    { align: 'center' }
  );
  pdf.setFontSize(11);
  const subtitle = isStudentReport(filterInfo)
    ? 'RELATÓRIO INDIVIDUAL DO ALUNO'
    : filterInfo?.groupsReport
      ? 'RELATÓRIO POR ESCOLA E TURMA'
      : 'RELATÓRIO DE COMPARAÇÃO DE AVALIAÇÕES';
  pdf.text(subtitle, centerX, titleY + 8, { align: 'center' });

  let y = BAND_H + 13;

  if (isStudentReport(filterInfo) && filterInfo?.studentName?.trim()) {
    pdf.setFontSize(15);
    pdf.setTextColor(...COLORS.textDark);
    pdf.setFont('helvetica', 'bold');
    pdf.text(filterInfo.studentName.trim().toUpperCase(), centerX, y, { align: 'center' });
    y += 8;

    const identParts: string[] = [];
    const escola =
      filterInfo.studentSchoolName?.trim() || filterInfo.school?.name?.trim();
    if (escola) identParts.push(escola);
    const serie = filterInfo.studentGradeName?.trim() || filterInfo.grade?.name?.trim();
    const turma = filterInfo.studentClassName?.trim() || filterInfo.class?.name?.trim();
    if (serie) identParts.push(`Série ${serie}`);
    if (turma) identParts.push(`Turma ${turma}`);
    if (identParts.length > 0) {
      pdf.setFontSize(10);
      pdf.setTextColor(...COLORS.textGray);
      pdf.setFont('helvetica', 'normal');
      const identLines = pdf.splitTextToSize(identParts.join('  •  '), pageWidth - 40);
      pdf.text(identLines, centerX, y, { align: 'center' });
      y += identLines.length * 5 + 6;
    } else {
      y += 4;
    }
  }

  // Município - Estado (extrair de filterInfo)
  const municipio = filterInfo?.municipality?.name || 'MUNICÍPIO';
  const estado = filterInfo?.state?.name || 'ALAGOAS';
  
  pdf.setFontSize(14);
  pdf.setTextColor(...COLORS.primary);
  pdf.setFont('helvetica', 'bold');
  const locationText = `${municipio.toUpperCase()} - ${estado.toUpperCase()}`;
  pdf.text(locationText, centerX, y, { align: 'center' });

  y += 8;

  // Secretaria
  pdf.setFontSize(11);
  pdf.setTextColor(...COLORS.textGray);
  pdf.setFont('helvetica', 'normal');
  pdf.text('SECRETARIA MUNICIPAL DE EDUCAÇÃO', centerX, y, { align: 'center' });

  y += 20;

  const cardWidth = pageWidth - 80;
  const cardX = (pageWidth - cardWidth) / 2;
  const coverRows: Array<{ label: string; value: string }> = [];

  if (isStudentReport(filterInfo) && filterInfo?.studentName?.trim()) {
    coverRows.push({ label: 'ALUNO', value: filterInfo.studentName.trim() });
  }
  const coverSchool =
    filterInfo?.studentSchoolName?.trim() || filterInfo?.school?.name?.trim();
  if (isStudentReport(filterInfo) && coverSchool) {
    coverRows.push({ label: 'ESCOLA', value: coverSchool.toUpperCase() });
  }
  const coverGrade = filterInfo?.studentGradeName?.trim() || filterInfo?.grade?.name;
  const coverClass = filterInfo?.studentClassName?.trim() || filterInfo?.class?.name;
  if (isStudentReport(filterInfo) && coverGrade) {
    coverRows.push({ label: 'SÉRIE', value: coverGrade });
  }
  if (isStudentReport(filterInfo) && coverClass) {
    coverRows.push({ label: 'TURMA', value: coverClass });
  }

  if (filterInfo?.state || filterInfo?.municipality) {
    const estadoMunicipioText =
      filterInfo.state && filterInfo.municipality
        ? `${estado} | Município: ${municipio}`
        : filterInfo.state
          ? estado
          : municipio;
    coverRows.push({ label: 'ESTADO', value: estadoMunicipioText });
  }

  const schoolsToDisplay =
    filterInfo?.schools && filterInfo.schools.length > 0
      ? filterInfo.schools
      : filterInfo?.school
        ? [filterInfo.school]
        : [];
  if (!isStudentReport(filterInfo) && schoolsToDisplay.length > 0) {
    coverRows.push({
      label: schoolsToDisplay.length > 1 ? 'ESCOLAS' : 'ESCOLA',
      value:
        schoolsToDisplay.length === 1
          ? schoolsToDisplay[0].name.toUpperCase()
          : `${schoolsToDisplay.length} Escolas`,
    });
  }
  if (!isStudentReport(filterInfo) && filterInfo?.grade) {
    coverRows.push({ label: 'SÉRIE', value: filterInfo.grade.name });
  }
  if (!isStudentReport(filterInfo) && filterInfo?.class) {
    coverRows.push({ label: 'TURMA', value: filterInfo.class.name });
  }
  if (filterInfo?.alunos?.trim()) {
    coverRows.push({ label: 'ALUNOS', value: filterInfo.alunos.trim() });
  }
  coverRows.push({
    label: instrumentLabel === 'gabaritos' ? 'TOTAL DE GABARITOS' : 'TOTAL DE AVALIAÇÕES',
    value: String(evaluationNames.length),
  });
  if (comparisonData) {
    const totalComparisons =
      comparisonData.total_comparisons ||
      (evaluationNames.length > 1 ? evaluationNames.length - 1 : 0);
    coverRows.push({ label: 'COMPARAÇÕES REALIZADAS', value: String(totalComparisons) });
  }

  drawReportInfoCard(pdf, y, coverRows, {
    title: REPORT_INFO_CARD_TITLE,
    cardWidth,
    cardX,
    labelWidth: 50,
    bodyFontSize: 9,
    titleFontSize: 13,
    rowH: 7,
    maxValueLines: 0,
  });
}

/**
 * Adiciona página divisória para uma categoria de gráficos (design simples e profissional)
 */
async function addCategoryDivider(
  pdf: any,
  pageWidth: number,
  pageHeight: number,
  categoryTitle: string,
  categoryDescription: string,
  filterInfo?: FilterInfo | null,
  evaluationNames?: string[],
  ico?: { dataUrl: string; iw: number; ih: number } | null,
  reportLogo?: PdfImageAsset | null,
  processedData?: ProcessedEvolutionData | null,
  instrumentLabel = 'avaliações'
): Promise<void> {
  // Garantir fundo branco
  pdf.setFillColor(...COLORS.white);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');
  
  const centerX = pageWidth / 2;
  const margin = 20;
  const BAND_H = 30;

  // Faixa superior roxa
  pdf.setFillColor(...COLORS.primary);
  pdf.rect(0, 0, pageWidth, BAND_H, 'F');

  // Ícone na faixa (preferir ico); senão logo municipal/institucional
  if (ico?.dataUrl && ico.iw > 0 && ico.ih > 0) {
    const icoH = 14;
    const icoW = (ico.iw * icoH) / ico.ih;
    pdf.addImage(ico.dataUrl, 'PNG', margin, (BAND_H - icoH) / 2, icoW, icoH);
  } else if (reportLogo?.dataUrl && reportLogo.iw > 0 && reportLogo.ih > 0) {
    const desiredLogoWidth = 22;
    const desiredLogoHeight = (reportLogo.ih * desiredLogoWidth) / reportLogo.iw;
    pdf.addImage(
      reportLogo.dataUrl,
      'PNG',
      margin,
      (BAND_H - desiredLogoHeight) / 2,
      desiredLogoWidth,
      desiredLogoHeight
    );
  }

  // Título na faixa
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(...COLORS.white);
  pdf.text(categoryTitle.toUpperCase(), pageWidth / 2, BAND_H / 2 + 2, { align: 'center' });

  let y = BAND_H + 18;

  // Descrição
  pdf.setFontSize(12);
  pdf.setTextColor(...COLORS.textDark);
  pdf.setFont('helvetica', 'bold');
  const lines = pdf.splitTextToSize(categoryDescription, pageWidth - 2 * margin);
  pdf.text(lines, centerX, y, { align: 'center' });

  y += lines.length * 6 + 10;

  const scopeEvaluations = sortEvaluationsByOrder(processedData?.evaluations ?? []);
  const cardW = pageWidth - margin * 2;
  const cardX = margin;
  const scopeRows: Array<{ label: string; value: string }> = [];
  const muni = filterInfo?.municipality?.name || '—';
  scopeRows.push({ label: 'MUNICÍPIO', value: muni });

  if (scopeEvaluations.length > 0) {
    const studentReport = isStudentReport(filterInfo ?? null);
    for (const [index, ev] of scopeEvaluations.entries()) {
      let value = `${index + 1}. ${ev.title}`;
      if (!studentReport) {
        const grades = formatEvaluationGradeNames(ev) || '—';
        const classes = formatEvaluationClassNames(ev) || '—';
        value += ` — Série: ${grades}  •  Turmas: ${classes}`;
      }
      scopeRows.push({
        label: index === 0 ? (instrumentLabel === 'gabaritos' ? 'GABARITOS' : 'AVALIAÇÕES') : ' ',
        value,
      });
    }
  } else {
    const grade = filterInfo?.grade?.name || '—';
    const turma = filterInfo?.class?.name || '—';
    const turno = (filterInfo?.class as { shift?: string } | undefined)?.shift?.trim() || '';
    scopeRows.push({
      label: 'ESCOPO',
      value: turno
        ? `Série: ${grade}  •  Turma: ${turma}  •  Turno: ${turno}`
        : `Série: ${grade}  •  Turma: ${turma}`,
    });
  }

  const evalLabel = instrumentLabel === 'gabaritos' ? 'TOTAL DE GABARITOS' : 'TOTAL DE AVALIAÇÕES';
  scopeRows.push({
    label: evalLabel,
    value: String(evaluationNames?.length ? evaluationNames.length : 0),
  });

  drawReportInfoCard(pdf, y, scopeRows, {
    title: 'RESUMO',
    cardWidth: cardW,
    cardX,
    labelWidth: 42,
    bodyFontSize: 9,
    titleFontSize: 10,
    rowH: 6.5,
    maxValueLines: 0,
  });
}

/**
 * Adiciona rodapé em todas as páginas do PDF (padrão AcertoNiveis.tsx)
 */
function addFootersToAllPages(
  pdf: any,
  pageHeight: number,
  totalPages: number
): void {
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    
    pdf.setFontSize(8);
    pdf.setTextColor(...COLORS.textGray);
    pdf.setFont('helvetica', 'normal');
    
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 15;
    
    // Esquerda: "Afirme Play Soluções Educativas"
    pdf.text('Afirme Play Soluções Educativas', margin, pageHeight - 10);
    
    // Centro: "Página X"
    pdf.text(`Página ${i}`, pageWidth / 2, pageHeight - 10, { align: 'center' });
    
    // Direita: Data e hora formatada
    const dateTime = new Date().toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    pdf.text(dateTime, pageWidth - margin, pageHeight - 10, { align: 'right' });
  }
}

/**
 * Adiciona cabeçalho nas páginas internas (padrão AcertoNiveis.tsx)
 */
function addHeader(
  pdf: any,
  pageWidth: number,
  filterInfo: FilterInfo | null,
  sectionTitle: string,
  ico?: { dataUrl: string; iw: number; ih: number } | null
): number {
  const margin = 15;
  const centerX = pageWidth / 2;
  const BAND_H = 20;

  pdf.setFillColor(...COLORS.primary);
  pdf.rect(0, 0, pageWidth, BAND_H, 'F');

  if (ico?.dataUrl && ico.iw > 0 && ico.ih > 0) {
    const icoH = 14;
    const icoW = (ico.iw * icoH) / ico.ih;
    pdf.addImage(ico.dataUrl, 'PNG', margin, (BAND_H - icoH) / 2, icoW, icoH);
  } else {
    pdf.setFontSize(8);
    pdf.setTextColor(...COLORS.white);
    pdf.setFont('helvetica', 'bold');
    pdf.text('AFIRME PLAY', margin, BAND_H / 2 + 2);
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(...COLORS.white);
  pdf.text(sectionTitle, pageWidth - margin, BAND_H / 2 + 2, { align: 'right' });

  let y = BAND_H + 8;

  const municipio = filterInfo?.municipality?.name;
  if (municipio) {
    pdf.setFontSize(10);
    pdf.setTextColor(...COLORS.textDark);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`PREFEITURA DE ${municipio.toUpperCase()}`, centerX, y, { align: 'center' });
    y += 6;
  }

  pdf.setFontSize(8.5);
  pdf.setTextColor(...COLORS.textGray);
  pdf.setFont('helvetica', 'normal');

  const headerParts: string[] = [];

  if (isStudentReport(filterInfo) && filterInfo?.studentName?.trim()) {
    headerParts.push(`Aluno: ${filterInfo.studentName.trim()}`);
  }

  const schoolsToDisplay = filterInfo?.schools && filterInfo.schools.length > 0
    ? filterInfo.schools
    : filterInfo?.school
      ? [filterInfo.school]
      : [];

  if (schoolsToDisplay.length > 0) {
    if (schoolsToDisplay.length === 1) {
      headerParts.push(`Escola: ${schoolsToDisplay[0].name}`);
    } else {
      headerParts.push(`${schoolsToDisplay.length} Escolas`);
    }
  } else if (isStudentReport(filterInfo) && filterInfo?.studentSchoolName?.trim()) {
    headerParts.push(`Escola: ${filterInfo.studentSchoolName.trim()}`);
  }

  const headerGrade =
    filterInfo?.studentGradeName?.trim() || filterInfo?.grade?.name;
  const headerClass =
    filterInfo?.studentClassName?.trim() || filterInfo?.class?.name;

  if (headerGrade) {
    headerParts.push(`Série: ${headerGrade}`);
  }

  if (headerClass) {
    headerParts.push(`Turma: ${headerClass}`);
    if (!isStudentReport(filterInfo) && filterInfo?.class) {
      const turno = (filterInfo.class as { shift?: string }).shift?.trim();
      if (turno) headerParts.push(`Turno: ${turno}`);
    }
  }

  if (headerParts.length > 0) {
    pdf.text(headerParts.join('  •  '), centerX, y, { align: 'center', maxWidth: pageWidth - 2 * margin });
    y += 6;
  }

  pdf.setDrawColor(...COLORS.borderLight);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 5;

  return y;
}

/**
 * Gera PDF a partir do layout HTML usando html2canvas e jsPDF
 * Agora captura cada seção separadamente para evitar cortes entre páginas
 */
export async function generateEvolutionPDFFromHTML(
  processedData: ProcessedEvolutionData,
  comparisonData: ComparisonResponse | null,
  evaluationNames: string[],
  filterInfo?: FilterInfo | null,
  instrumentLabelOrOptions: string | EvolutionPdfOptions = 'avaliações'
): Promise<void> {
  const options: EvolutionPdfOptions =
    typeof instrumentLabelOrOptions === 'string'
      ? { instrumentLabel: instrumentLabelOrOptions }
      : instrumentLabelOrOptions ?? {};
  const instrumentLabel = options.instrumentLabel ?? 'avaliações';
  const groupsData = options.groupsData ?? null;
  /** Aba Escola/Série/Turma: PDF só com tabelas, sem gráficos */
  const groupsOnly = Boolean(filterInfo?.groupsReport);

  try {
    // Importar bibliotecas dinamicamente
    const html2canvas = (await import('html2canvas')).default;
    const jsPDF = (await import('jspdf')).default;

    // Criar elemento temporário para renderizar o layout
    const container = document.createElement('div');
    container.style.cssText = `
      position: absolute;
      top: -10000px;
      left: -10000px;
      width: 210mm;
      max-width: 210mm;
      overflow: visible;
      background: white;
      font-family: Arial, Helvetica, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: geometricPrecision;
      image-rendering: auto;
    `;
    document.body.appendChild(container);

    // Renderizar o componente React no container
    const root = createRoot(container);
    
    await new Promise<void>((resolve) => {
      const layoutProps: EvolutionPDFLayoutProps = {
        processedData,
        comparisonData,
        evaluationNames,
        groupsData,
        groupsOnly,
        instrumentLabel,
      };
      if (isStudentReport(filterInfo ?? null)) {
        layoutProps.reportKind = 'student';
        layoutProps.studentLabel = {
          name: filterInfo?.studentName?.trim() || 'Aluno',
          school: filterInfo?.studentSchoolName?.trim() || filterInfo?.school?.name,
          grade: filterInfo?.studentGradeName?.trim() || filterInfo?.grade?.name,
          class: filterInfo?.studentClassName?.trim() || filterInfo?.class?.name,
        };
      }

      root.render(React.createElement(EvolutionPDFLayout, layoutProps));

      const started = Date.now();
      const safetyMs = 8000;
      const tick = () => {
        const sections = container.querySelectorAll('[data-pdf-section]');
        const charts = container.querySelectorAll('[data-evolution-chart]');
        const ready = container.querySelectorAll('[data-evolution-chart][data-chart-ready="true"]');
        const chartsReady = charts.length === 0 || ready.length === charts.length;
        if (sections.length > 0 && chartsReady) {
          window.setTimeout(() => {
            const chartsNow = container.querySelectorAll('[data-evolution-chart]');
            const readyNow = container.querySelectorAll('[data-evolution-chart][data-chart-ready="true"]');
            const stillReady = chartsNow.length === 0 || readyNow.length === chartsNow.length;
            if (stillReady && chartsNow.length === charts.length) {
              resolve();
              return;
            }
            tick();
          }, 200);
          return;
        }
        if (Date.now() - started >= safetyMs) {
          console.warn('PDF da evolução: tempo esgotado aguardando os gráficos.', {
            charts: charts.length,
            ready: ready.length,
          });
          resolve();
          return;
        }
        window.setTimeout(tick, 200);
      };
      window.setTimeout(tick, 300);
    });

    // Criar PDF
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const imgWidth = 210; // A4 width in mm
    const pageHeight = 297; // A4 height in mm
    const marginTop = 15; // Margem superior
    const marginBottom = 15; // Margem inferior para rodapé
    const marginLeft = 15; // Margem esquerda
    const marginRight = 15; // Margem direita

    // Ícone para cabeçalhos internos
    const icoAsset = await urlToPngAsset('/AFIRME-PLAY-ico.png');
    const cityId = filterInfo?.municipality?.id ?? null;
    const { logo: reportLogo } = await loadCityBrandingForReportPdf(cityId);

    // Adicionar capa como primeira página
    await addCoverPage(
      pdf,
      imgWidth,
      pageHeight,
      evaluationNames,
      comparisonData,
      filterInfo || null,
      reportLogo,
      instrumentLabel
    );
    
    // Adicionar página de informações sobre filtros e avaliações
    pdf.addPage();
    addFiltersInfoPage(pdf, imgWidth, pageHeight, filterInfo || null, evaluationNames, processedData, icoAsset, instrumentLabel);
    
    // Não criar página vazia - a primeira página divisória ou gráfico criará quando necessário
    let currentY = marginTop;

    // Identificar todas as seções usando data-pdf-section
    const allSections = Array.from(container.querySelectorAll('[data-pdf-section]')) as HTMLElement[];

    // Organizar seções por categoria
    const generalSections: HTMLElement[] = [];
    const subjectSections: HTMLElement[] = [];
    const levelSections: HTMLElement[] = [];
    const groupSections: HTMLElement[] = [];
    const otherSections: HTMLElement[] = [];

    allSections.forEach((section) => {
      const sectionId = section.getAttribute('data-pdf-section') || '';
      
      if (sectionId === 'general-charts') {
        generalSections.push(section);
      } else if (sectionId.startsWith('subject-')) {
        subjectSections.push(section);
      } else if (sectionId.startsWith('level-')) {
        levelSections.push(section);
      } else if (sectionId.startsWith('group-')) {
        groupSections.push(section);
      } else {
        otherSections.push(section);
      }
    });

    // Função auxiliar para adicionar seções
    const addSectionsToPDF = async (sections: HTMLElement[]) => {
      for (const sectionElement of sections) {
        try {
          // Capturar seção individual com alta resolução
          const sectionCanvas = await captureSection(sectionElement, html2canvas, 2.0);
          
          // Verificar se o canvas foi criado corretamente
          if (!sectionCanvas || sectionCanvas.width === 0 || sectionCanvas.height === 0) {
            console.warn('Canvas inválido para seção:', sectionElement);
            continue;
          }
          
          // Adicionar ao PDF (criando nova página se necessário)
          currentY = addSectionToPDF(
            pdf,
            sectionCanvas,
            currentY,
            pageHeight,
            marginTop,
            marginBottom,
            marginLeft,
            marginRight,
            imgWidth
          );
          
          // Liberar memória do canvas após uso
          sectionCanvas.width = 0;
          sectionCanvas.height = 0;
        } catch (error) {
          console.error('Erro ao capturar seção:', error);
          // Continuar com a próxima seção mesmo se uma falhar
        }
      }
    };

    // Removido: outras seções agregadas (header/summary). Relatório por aluno inclui tabela de comparações.
    const studentReport = isStudentReport(filterInfo ?? null);
    const studentComparisonSections = otherSections.filter(
      (el) => el.getAttribute('data-pdf-section') === 'student-comparisons'
    );

    if (studentReport && studentComparisonSections.length > 0) {
      pdf.addPage();
      currentY =
        addHeader(pdf, imgWidth, filterInfo || null, 'COMPARAÇÕES ENTRE AVALIAÇÕES', icoAsset) || marginTop;
      await addSectionsToPDF(studentComparisonSections);
    }

    // Gráficos só fora da aba Escola/Série/Turma
    if (!groupsOnly && generalSections.length > 0) {
      // Criar página divisória
      pdf.addPage();
      await addCategoryDivider(
        pdf,
        imgWidth,
        pageHeight,
        'Gráficos Gerais',
        'Análise de Nota e Proficiência Geral',
        filterInfo || null,
        evaluationNames,
        icoAsset,
        reportLogo,
        processedData,
        instrumentLabel
      );
      // Criar página para os gráficos
      pdf.addPage();
      currentY = addHeader(pdf, imgWidth, filterInfo || null, 'GRÁFICOS GERAIS', icoAsset) || marginTop;
      await addSectionsToPDF(generalSections);
    }

    if (!groupsOnly && subjectSections.length > 0) {
      pdf.addPage();
      await addCategoryDivider(
        pdf,
        imgWidth,
        pageHeight,
        'Gráficos por Disciplina',
        'Análise Detalhada por Disciplina (Nota e Proficiência)',
        filterInfo || null,
        evaluationNames,
        icoAsset,
        reportLogo,
        processedData,
        instrumentLabel
      );
      pdf.addPage();
      currentY = addHeader(pdf, imgWidth, filterInfo || null, 'GRÁFICOS POR DISCIPLINA', icoAsset) || marginTop;
      await addSectionsToPDF(subjectSections);
    }

    if (!groupsOnly && levelSections.length > 0 && !studentReport) {
      pdf.addPage();
      await addCategoryDivider(
        pdf,
        imgWidth,
        pageHeight,
        'Gráficos por Nível',
        'Análise de Proficiência por Níveis de Desempenho',
        filterInfo || null,
        evaluationNames,
        icoAsset,
        reportLogo,
        processedData,
        instrumentLabel
      );
      pdf.addPage();
      currentY = addHeader(pdf, imgWidth, filterInfo || null, 'GRÁFICOS POR NÍVEL', icoAsset) || marginTop;
      await addSectionsToPDF(levelSections);
    }

    // Escola → Turma → tabela de notas por recorte (aba grupos)
    if (groupSections.length > 0 && !studentReport) {
      pdf.addPage();
      await addCategoryDivider(
        pdf,
        imgWidth,
        pageHeight,
        'Escola, Série e Turma',
        'Notas por recorte em cada turma, agrupadas por escola',
        filterInfo || null,
        evaluationNames,
        icoAsset,
        reportLogo,
        processedData,
        instrumentLabel
      );
      pdf.addPage();
      currentY =
        addHeader(pdf, imgWidth, filterInfo || null, 'NOTAS POR ESCOLA E TURMA', icoAsset) || marginTop;
      await addSectionsToPDF(groupSections);
    }

    // Remover elemento temporário
    document.body.removeChild(container);
    root.unmount();

    // Adicionar rodapé em todas as páginas
    const totalPages = pdf.getNumberOfPages();
    addFootersToAllPages(pdf, pageHeight, totalPages);

    // Salvar PDF
    const datePart = new Date().toISOString().split('T')[0];
    const studentSlug =
      filterInfo?.studentName?.trim().replace(/[^a-zA-Z0-9à-üÀ-Ü]+/gi, '-').replace(/^-|-$/g, '').slice(0, 48) ||
      '';
    const fileName = studentSlug
      ? `relatorio-evolucao-aluno-${studentSlug}-${datePart}.pdf`
      : groupsData
        ? `relatorio-evolucao-escolas-turmas-${datePart}.pdf`
        : `relatorio-evolucao-${evaluationNames.join('-').replace(/[^a-zA-Z0-9]/g, '-')}-${datePart}.pdf`;
    pdf.save(fileName);
  } catch (error) {
    console.error('Erro ao gerar PDF:', error);
    throw error;
  }
}
