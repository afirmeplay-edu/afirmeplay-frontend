export interface ImportedFormationParticipant {
  name: string;
  externalRef?: string;
}

export interface FormationParticipantsImportResult {
  participants: ImportedFormationParticipant[];
  source: string;
}

interface SheetGrid {
  name: string;
  rows: string[][];
}

const EXPLICIT_NAME_HEADERS = new Set([
  'nome',
  'name',
  'participante',
  'certificando',
  'nome completo',
]);

const REF_HEADERS = new Set([
  'matricula',
  'externalref',
  'ref',
  'registro',
  'codigo',
  'inscricao',
]);

const SUBJECT_OR_LABEL =
  /\b(regime|contrat\w*|terceiriz\w*|funcao|disciplina|disciplinas|professor|pagina|secretaria|prefeitura|aluno|docente|tradutor|interprete|atendimento|psicopedagog\w*|english|language|spanish|basic|teste|zona|urbana|cep|rua|coluna\d*|lingua|portugues|matematica|ciencia|ciencias|historia|geografia|educacao|fisica|ensino|religioso|ingles|empreendedora|bncc|aee|desistente|escola|curso|turma|fic|pre)\b/;

const WEEKDAY =
  /\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/;

const NAME_PARTICLE = /^(da|de|do|dos|das|e|y)$/i;

function cleanCell(value: string): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeParticipantKey(value: string): string {
  return cleanCell(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function significantWords(name: string): string[] {
  return name
    .split(' ')
    .filter((word) => /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*$/.test(word))
    .filter((word) => !NAME_PARTICLE.test(word));
}

export function looksLikePersonName(raw: string): boolean {
  const name = cleanCell(raw);
  if (name.length < 5 || name.length > 80) return false;
  if (/\d/.test(name)) return false;
  if (/[,;@/\\]/.test(name)) return false;
  if ((name.match(/[.-]/g) || []).length >= 2) return false;
  const key = normalizeParticipantKey(name);
  if (WEEKDAY.test(key) || SUBJECT_OR_LABEL.test(key)) return false;
  return significantWords(name).length >= 2;
}

function splitRegistration(raw: string): { name: string; externalRef?: string } {
  const text = cleanCell(raw);
  const match = text.match(/^(\d+)\s+(.+)$/);
  if (!match) return { name: text };
  return { externalRef: match[1], name: cleanCell(match[2]) };
}

function dedupe(items: ImportedFormationParticipant[]): ImportedFormationParticipant[] {
  const seen = new Set<string>();
  const result: ImportedFormationParticipant[] = [];
  for (const item of items) {
    const name = cleanCell(item.name);
    const key = normalizeParticipantKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      name,
      ...(item.externalRef ? { externalRef: item.externalRef } : {}),
    });
  }
  return result;
}

function findHeader(rows: string[][], headers: Set<string>): { rowIndex: number; column: number } | null {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const cells = rows[rowIndex].map((cell) => normalizeParticipantKey(cell));
    const column = cells.findIndex((cell) => headers.has(cell));
    if (column >= 0) return { rowIndex, column };
  }
  return null;
}

function extractExplicit(rows: string[][]): ImportedFormationParticipant[] {
  const nameHeader = findHeader(rows, EXPLICIT_NAME_HEADERS);
  if (!nameHeader) return [];

  let refColumn = -1;
  const headerCells = rows[nameHeader.rowIndex].map((cell) => normalizeParticipantKey(cell));
  refColumn = headerCells.findIndex((cell) => REF_HEADERS.has(cell));

  const items: ImportedFormationParticipant[] = [];
  for (let index = nameHeader.rowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index];
    const rawName = cleanCell(row[nameHeader.column] || '');
    if (!rawName) continue;
    const key = normalizeParticipantKey(rawName);
    if (EXPLICIT_NAME_HEADERS.has(key) || key === 'professor') continue;
    const parsed = splitRegistration(rawName);
    if (!parsed.name || parsed.name.length < 2) continue;
    const refFromColumn = refColumn >= 0 ? cleanCell(row[refColumn] || '') : '';
    const externalRef = refFromColumn || parsed.externalRef;
    items.push({
      name: parsed.name,
      ...(externalRef ? { externalRef } : {}),
    });
  }
  return dedupe(items);
}

function extractProfessorColumn(rows: string[][]): ImportedFormationParticipant[] {
  const header = findHeader(rows, new Set(['professor']));
  if (!header) return [];

  const items: ImportedFormationParticipant[] = [];
  for (let index = header.rowIndex + 1; index < rows.length; index += 1) {
    const raw = cleanCell(rows[index][header.column] || '');
    if (!raw || normalizeParticipantKey(raw) === 'professor') continue;
    const parsed = splitRegistration(raw);
    if (!looksLikePersonName(parsed.name)) continue;
    items.push({
      name: parsed.name,
      ...(parsed.externalRef ? { externalRef: parsed.externalRef } : {}),
    });
  }
  return dedupe(items);
}

function extractNameList(rows: string[][]): ImportedFormationParticipant[] {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  if (!width) return [];

  const columns = Array.from({ length: width }, (_, column) => {
    let nonEmpty = 0;
    const names: string[] = [];
    for (const row of rows) {
      const value = cleanCell(row[column] || '');
      if (!value) continue;
      nonEmpty += 1;
      if (looksLikePersonName(value)) names.push(value);
    }
    return { column, nonEmpty, names };
  });

  const best = columns.reduce((current, candidate) =>
    candidate.names.length > current.names.length ? candidate : current
  );
  if (!best || best.names.length === 0 || best.nonEmpty === 0) return [];

  const purity = best.names.length / best.nonEmpty;
  const otherMax = columns.reduce(
    (max, column) => (column.column === best.column ? max : Math.max(max, column.nonEmpty)),
    0
  );
  if (purity < 0.8 || best.names.length < otherMax) return [];
  return dedupe(best.names.map((name) => ({ name })));
}

function prefersNameList(sheetName: string): boolean {
  const key = normalizeParticipantKey(sheetName);
  return /chamada|forma|participant|certific|lista/.test(key);
}

export function parseFormationParticipantSheets(sheets: SheetGrid[]): FormationParticipantsImportResult {
  const explicit = sheets
    .map((sheet) => ({ sheet, participants: extractExplicit(sheet.rows) }))
    .filter((item) => item.participants.length > 0);

  if (explicit.length > 0) {
    const names = explicit.map((item) => item.sheet.name).join(', ');
    return {
      participants: dedupe(explicit.flatMap((item) => item.participants)),
      source: `coluna nome (${names})`,
    };
  }

  const lists = sheets
    .map((sheet) => ({ sheet, participants: extractNameList(sheet.rows) }))
    .filter((item) => item.participants.length > 0);
  const preferredLists = lists.filter((item) => prefersNameList(item.sheet.name));
  const chosenLists = preferredLists.length > 0 ? preferredLists : lists;

  if (chosenLists.length > 0) {
    const names = chosenLists.map((item) => item.sheet.name.trim()).join(', ');
    return {
      participants: dedupe(chosenLists.flatMap((item) => item.participants)),
      source: `lista de nomes (${names})`,
    };
  }

  const professors = sheets
    .map((sheet) => ({ sheet, participants: extractProfessorColumn(sheet.rows) }))
    .filter((item) => item.participants.length > 0);

  if (professors.length > 0) {
    const names = professors.map((item) => item.sheet.name.trim()).join(', ');
    return {
      participants: dedupe(professors.flatMap((item) => item.participants)),
      source: `coluna Professor (${names})`,
    };
  }

  throw new Error(
    'Nenhum participante encontrado. Use a coluna nome, uma lista de nomes ou a coluna Professor.'
  );
}

function parseDelimitedText(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] || '';
  const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === delimiter) {
      row.push(cell);
      cell = '';
      continue;
    }
    if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += char;
  }

  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

async function readWorkbookSheets(file: File): Promise<SheetGrid[]> {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  if (extension === 'csv' || file.type.includes('csv')) {
    const text = await file.text();
    return [{ name: 'CSV', rows: parseDelimitedText(text) }];
  }

  const XLSX = await import('xlsx');
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    return {
      name,
      rows: matrix.map((row) =>
        (Array.isArray(row) ? row : []).map((cell) => cleanCell(String(cell ?? '')))
      ),
    };
  });
}

export async function parseFormationParticipantsFile(
  file: File
): Promise<FormationParticipantsImportResult> {
  const sheets = await readWorkbookSheets(file);
  if (!sheets.length) {
    throw new Error('A planilha não possui abas válidas.');
  }
  return parseFormationParticipantSheets(sheets);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.URL.revokeObjectURL(url);
}

const TEMPLATE_ROWS = [
  ['nome', 'matricula'],
  ['Maria da Silva', '12345'],
  ['João Pereira', '67890'],
];

export function downloadFormationParticipantsCsvTemplate(): void {
  const content = `\uFEFF${TEMPLATE_ROWS.map((row) => row.join(';')).join('\n')}\n`;
  downloadBlob(new Blob([content], { type: 'text/csv;charset=utf-8;' }), 'modelo_participantes_certificado.csv');
}

export async function downloadFormationParticipantsXlsxTemplate(): Promise<void> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet(TEMPLATE_ROWS);
  sheet['!cols'] = [{ wch: 32 }, { wch: 16 }];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Participantes');
  XLSX.writeFile(workbook, 'modelo_participantes_certificado.xlsx');
}
