import { api } from "@/lib/api";
import { generateEmailFromName, generatePasswordFromName } from "@/hooks/useEmailCheck";

export type BulkStaffRole =
  | "professor"
  | "coordenador"
  | "diretor"
  | "tecadm"
  | "aplicador";

export interface BulkStaffRoleOption {
  value: BulkStaffRole;
  label: string;
  requiresSchool: boolean;
  description: string;
}

export const BULK_STAFF_ROLE_OPTIONS: BulkStaffRoleOption[] = [
  {
    value: "professor",
    label: "Professor",
    requiresSchool: true,
    description: "Cria usuário + registro de professor vinculado à escola selecionada (sem turma).",
  },
  {
    value: "coordenador",
    label: "Coordenador",
    requiresSchool: true,
    description: "Cria usuário coordenador vinculado ao município e à escola selecionada.",
  },
  {
    value: "diretor",
    label: "Diretor",
    requiresSchool: true,
    description: "Cria usuário diretor vinculado ao município e à escola selecionada.",
  },
  {
    value: "tecadm",
    label: "Técnico Administrador",
    requiresSchool: false,
    description: "Cria usuário técnico administrador vinculado apenas ao município.",
  },
  {
    value: "aplicador",
    label: "Aplicador",
    requiresSchool: false,
    description: "Cria usuário aplicador vinculado apenas ao município (com senha offline).",
  },
];

export const BULK_STAFF_ROLE_LABELS: Record<BulkStaffRole, string> = {
  professor: "Professor",
  coordenador: "Coordenador",
  diretor: "Diretor",
  tecadm: "Técnico Administrador",
  aplicador: "Aplicador",
};

export function normalizePersonName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "response" in error) {
    const data = (error as { response?: { data?: Record<string, unknown> } }).response?.data;
    if (data) {
      const message = data.erro ?? data.error ?? data.message ?? data.mensagem;
      if (typeof message === "string" && message.trim()) return message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export interface ParsedBulkNameEntry {
  rawName: string;
  normalized: string;
  isShort: boolean;
  isDuplicateInList: boolean;
}

export function parseBulkNamesInput(input: string): {
  validEntries: ParsedBulkNameEntry[];
  shortEntries: ParsedBulkNameEntry[];
  duplicateInListCount: number;
} {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const seen = new Set<string>();
  const validEntries: ParsedBulkNameEntry[] = [];
  const shortEntries: ParsedBulkNameEntry[] = [];
  let duplicateInListCount = 0;

  for (const rawName of lines) {
    const normalized = normalizePersonName(rawName);
    const isShort = rawName.length < 3;
    if (isShort) {
      shortEntries.push({
        rawName,
        normalized,
        isShort: true,
        isDuplicateInList: false,
      });
      continue;
    }

    const isDuplicateInList = seen.has(normalized);
    if (isDuplicateInList) {
      duplicateInListCount += 1;
    } else {
      seen.add(normalized);
    }

    validEntries.push({
      rawName,
      normalized,
      isShort: false,
      isDuplicateInList,
    });
  }

  return { validEntries, shortEntries, duplicateInListCount };
}

function incrementEmailCandidate(baseEmail: string, usedLower: Set<string>): string {
  const [localPart, domain] = baseEmail.split("@");
  if (!localPart || !domain) return baseEmail;

  let candidate = baseEmail;
  if (!usedLower.has(candidate.toLowerCase())) {
    return candidate;
  }

  // Se o sugerido já termina com número (ex: ms2@...), incrementa a partir dele
  const match = localPart.match(/^(.*?)(\d+)$/);
  const stem = match ? match[1] : localPart;
  let counter = match ? Number(match[2]) + 1 : 1;

  while (true) {
    candidate = `${stem}${counter}@${domain}`;
    if (!usedLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
}

/**
 * Resolve e-mail disponível via POST /users/check-email, evitando também
 * colisões com e-mails já reservados no mesmo lote.
 */
export async function resolveUniqueBatchEmail(
  name: string,
  usedLower: Set<string>
): Promise<string> {
  const baseEmail = generateEmailFromName(name);
  if (!baseEmail) {
    throw new Error("Não foi possível gerar e-mail para o nome informado.");
  }

  let candidate = baseEmail;
  try {
    const { data } = await api.post<{
      disponivel?: boolean;
      email_sugerido?: string;
    }>("/users/check-email", { email: baseEmail });

    candidate = data?.disponivel ? baseEmail : (data?.email_sugerido || baseEmail);
  } catch {
    candidate = baseEmail;
  }

  // Se o candidato já foi reservado neste lote, avança sufixo e confirma no backend
  if (usedLower.has(candidate.toLowerCase())) {
    let nextCandidate = incrementEmailCandidate(candidate, usedLower);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try {
        const { data } = await api.post<{
          disponivel?: boolean;
          email_sugerido?: string;
        }>("/users/check-email", { email: nextCandidate });

        const resolved = data?.disponivel ? nextCandidate : (data?.email_sugerido || nextCandidate);
        if (!usedLower.has(resolved.toLowerCase())) {
          candidate = resolved;
          break;
        }
        nextCandidate = incrementEmailCandidate(resolved, usedLower);
      } catch {
        candidate = nextCandidate;
        break;
      }
    }
  }

  usedLower.add(candidate.toLowerCase());
  return candidate;
}

export function buildInitialPassword(name: string): string {
  return generatePasswordFromName(name);
}

/**
 * Lê um arquivo .xlsx, .xls ou .csv e extrai os nomes da coluna "nome".
 */
export async function extractNamesFromSpreadsheet(file: File): Promise<string[]> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error("A planilha não possui abas válidas.");
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rows.length === 0) {
    throw new Error("A planilha está vazia.");
  }

  const normalizeHeader = (header: string) =>
    header
      .replace(/^\ufeff/, "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const firstRowKeys = Object.keys(rows[0]);
  const nomeKey = firstRowKeys.find((k) => {
    const norm = normalizeHeader(k);
    return norm === "nome" || norm === "nome completo" || norm === "name";
  });

  if (!nomeKey) {
    throw new Error('Coluna "nome" não encontrada na planilha. Baixe o modelo e tente novamente.');
  }

  const names = rows
    .map((row) => String(row[nomeKey] ?? "").trim())
    .filter((value) => value.length > 0);

  if (names.length === 0) {
    throw new Error('Nenhum nome preenchido na coluna "nome".');
  }

  return names;
}

export function downloadNamesCsvTemplate(): void {
  const content = "\ufeffnome\nMaria Silva\nJoão Pereira\nAna Souza\n";
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "modelo_profissionais_lote.csv";
  a.click();
  window.URL.revokeObjectURL(url);
}

export async function downloadNamesExcelTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const data = [["nome"], ["Maria Silva"], ["João Pereira"], ["Ana Souza"]];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = [{ wch: 35 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Profissionais");
  XLSX.writeFile(wb, "modelo_profissionais_lote.xlsx");
}

export interface StaffCredentialExportRow {
  nome: string;
  perfil: string;
  escola: string;
  email: string;
  senha: string;
  observacao: string;
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? "");
  if (/[",\r\n;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function downloadStaffCredentialsCsv(
  rows: StaffCredentialExportRow[],
  filenamePrefix = "credenciais_profissionais"
): void {
  const header = ["nome", "perfil", "escola", "email", "senha", "observacao"];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [r.nome, r.perfil, r.escola, r.email, r.senha, r.observacao].map(escapeCsvCell).join(",")
    ),
  ];
  const blob = new Blob(["\ufeff" + lines.join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filenamePrefix}_${getTodayIsoDate()}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
}

export async function downloadStaffCredentialsExcel(
  rows: StaffCredentialExportRow[],
  filenamePrefix = "credenciais_profissionais"
): Promise<void> {
  const XLSX = await import("xlsx");
  const aoa = [
    ["Nome", "Perfil", "Escola", "E-mail", "Senha", "Observação"],
    ...rows.map((r) => [r.nome, r.perfil, r.escola, r.email, r.senha, r.observacao]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [
    { wch: 32 },
    { wch: 24 },
    { wch: 30 },
    { wch: 30 },
    { wch: 22 },
    { wch: 46 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Credenciais");
  XLSX.writeFile(wb, `${filenamePrefix}_${getTodayIsoDate()}.xlsx`);
}
