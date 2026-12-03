import type { jsPDF } from 'jspdf';

/**
 * Normaliza texto para Helvetica/WinAnsi do jsPDF.
 * Evita glifos corrompidos (aspas curvas, travessões, acentos decompostos, etc.).
 */
export function sanitizePdfText(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\u2014|\u2013|\u2212/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/\u00A0|\u202F|\u2007/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/[≥≧]/g, '>=')
    .replace(/[≤≦]/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/•/g, '-')
    .replace(/[^\t\n\r\x20-\x7E\xA0-\xFF]/g, '');
}

/** Garante Helvetica antes de medir/desenhar texto (evita estado residual de tabelas/gráficos). */
export function ensurePdfBodyFont(
  doc: jsPDF,
  style: 'normal' | 'bold' = 'normal',
  fontSize = 8.2
): void {
  doc.setFont('helvetica', style);
  doc.setFontSize(fontSize);
}
