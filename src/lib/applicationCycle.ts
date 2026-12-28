/** Ano letivo do ciclo de aplicação (America/Sao_Paulo). */

export const SCHOOL_YEAR_STORAGE_KEY = "afirmeplay.schoolYear";
export const SCHOOL_YEAR_CHANGED_EVENT = "afirmeplay:school-year";

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

export function currentSchoolYear(now: Date = new Date()): number {
  try {
    const year = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
      }).format(now)
    );
    if (Number.isInteger(year) && year >= MIN_YEAR && year <= MAX_YEAR) return year;
  } catch {
    // fallback abaixo
  }
  return now.getFullYear();
}

export function parseSchoolYear(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const year = Number(String(raw).trim());
  if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) return null;
  return year;
}

export function getSelectedSchoolYear(): number {
  try {
    const stored = parseSchoolYear(localStorage.getItem(SCHOOL_YEAR_STORAGE_KEY));
    if (stored != null) return stored;
  } catch {
    // ignore
  }
  return currentSchoolYear();
}

export function setSelectedSchoolYear(year: number): void {
  const parsed = parseSchoolYear(year) ?? currentSchoolYear();
  try {
    localStorage.setItem(SCHOOL_YEAR_STORAGE_KEY, String(parsed));
  } catch {
    // ignore
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SCHOOL_YEAR_CHANGED_EVENT, { detail: parsed }));
  }
}

export function schoolYearOptions(center: number = currentSchoolYear()): number[] {
  const years: number[] = [];
  for (let year = center - 5; year <= center + 1; year += 1) {
    if (year >= MIN_YEAR && year <= MAX_YEAR) years.push(year);
  }
  return years;
}

export function formatCycleTitle(title: string, year?: number | null): string {
  const base = String(title || "").trim() || "Avaliação";
  const resolved = parseSchoolYear(year) ?? getSelectedSchoolYear();
  if (base.endsWith(` · ${resolved}`)) return base;
  return `${base} · ${resolved}`;
}

export function withConfirmDelete<T extends Record<string, unknown> | undefined>(
  config?: T
): T & { params: Record<string, unknown> } {
  const params = {
    ...((config as { params?: Record<string, unknown> } | undefined)?.params ?? {}),
    confirm: true,
  };
  return { ...(config ?? ({} as T)), params };
}

export function cycleQuery(year: number = getSelectedSchoolYear()): { ano: number } {
  return { ano: year };
}

type AxiosLikeConfig = {
  method?: string;
  url?: string;
  params?: unknown;
  data?: unknown;
};

function requestPath(url: string): string {
  const withoutQuery = url.split("?")[0] ?? url;
  return withoutQuery.replace(/^https?:\/\/[^/]+/i, "");
}

function hasNamedParam(config: AxiosLikeConfig, names: string[]): boolean {
  const params = config.params;
  if (params && typeof params === "object") {
    const record = params as Record<string, unknown>;
    if (names.some((name) => record[name] != null)) return true;
  }
  const url = String(config.url || "");
  return names.some((name) => new RegExp(`(?:\\?|&)${name}=`).test(url));
}

function hasAnoParam(config: AxiosLikeConfig): boolean {
  return hasNamedParam(config, ["ano", "year", "application_id", "ano_letivo", "anoLetivo"]);
}

function isUnifiedReportPath(path: string): boolean {
  return path.includes("/unified-report");
}

function shouldAttachSchoolYear(url: string): boolean {
  const path = requestPath(url);
  if (isUnifiedReportPath(path)) return false;
  if (path.includes("/evaluation-results")) return true;
  if (path.includes("/ranking/")) return true;
  if (path.includes("/participation-report")) return true;
  if (path.includes("/relatorio-consolidado") || path.includes("/reports/consolidado") || path.includes("/relatorio-geral")) return true;
  if (path.includes("/niveis-proficiencia")) return true;
  if (path.includes("/skills-map") || path.includes("/mapa-habilidades") || path.includes("/mapa-questoes")) return true;
  if (path.includes("/boletim-aluno")) return true;
  if (path.includes("/tempo-prova")) return true;
  if (path.includes("/comparative-report")) return true;
  if (path.includes("/forms/") || path === "/forms") return true;
  if (path.includes("/answer-sheets/opcoes-filtros-results")) return true;
  if (path.includes("/answer-sheets/resultados")) return true;
  if (path.includes("/answer-sheets/opcoes-filtros")) return true;
  if (path.includes("/answer-sheets/compare")) return true;
  if (path.includes("/answer-sheets/evolucao")) return true;
  if (path.includes("/answer-sheets/relatorio")) return true;
  if (path.includes("/answer-sheets/generate")) return true;
  if (path.includes("/answer-sheets/gabarito/") && path.includes("/download")) return true;
  if (path === "/answer-sheets/gabaritos" || path === "/answer-sheets/gabaritos/") return true;
  if (path.includes("/test/compare")) return true;
  if (path.includes("/test/evolution")) return true;
  if (/\/test\/[^/]+\/classes\/?$/.test(path)) return true;
  if (path.includes("/physical-tests/")) return true;
  if (path.includes("/logistics/")) return true;
  if (path.includes("/lista-frequencia")) return true;
  if (path.includes("/habilidade-gabarito")) return true;
  if (path.includes("/grades/evaluation/")) return true;
  if (path.includes("/student-answers/")) return true;
  return false;
}

function isApplyRequest(method: string, url: string): boolean {
  if (method !== "post") return false;
  const path = requestPath(url);
  return /\/test\/[^/]+\/apply(?:-olympics)?\/?$/.test(path);
}

function mergeBodyField(config: AxiosLikeConfig, extra: Record<string, unknown>): void {
  if (config.data && typeof config.data === "object" && !Array.isArray(config.data)) {
    config.data = { ...(config.data as Record<string, unknown>), ...extra };
    return;
  }
  if (typeof config.data === "string") {
    try {
      const parsed = JSON.parse(config.data) as Record<string, unknown>;
      config.data = JSON.stringify({ ...parsed, ...extra });
      return;
    } catch {
      // segue para objeto
    }
  }
  if (config.data == null) {
    config.data = { ...extra };
  }
}

const STUDENT_APPLICATION_PREFIX = "afirmeplay.studentApplication.";

export function rememberStudentApplication(testId: string, applicationId?: string | null): void {
  if (!testId) return;
  const key = `${STUDENT_APPLICATION_PREFIX}${testId}`;
  try {
    if (applicationId) sessionStorage.setItem(key, applicationId);
    else sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function readStudentApplication(testId: string): string | undefined {
  if (!testId) return undefined;
  try {
    const fromQuery =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("application_id")
        : null;
    if (fromQuery) return fromQuery;
    return sessionStorage.getItem(`${STUDENT_APPLICATION_PREFIX}${testId}`) || undefined;
  } catch {
    return undefined;
  }
}

function needsInstrumentDeleteConfirm(method: string, url: string): boolean {
  if (method !== "delete") return false;
  const path = requestPath(url);
  if (/\/test\/[^/]+\/applications\//.test(path)) return false;
  if (/\/answer-sheets\/gabaritos\/[^/]+\/applications\//.test(path)) return false;
  if (/\/test\/[^/]+\/?$/.test(path)) return true;
  if (path === "/test" || path === "/test/") return true;
  if (/\/answer-sheets\/gabaritos\/?$/.test(path)) return true;
  if (/\/answer-sheets\/(?!gabarito\/|gabaritos\/|resultados|opcoes|compare|evolucao|jobs)[^/]+\/?$/.test(path)) {
    return true;
  }
  return false;
}

function mergeParams(config: AxiosLikeConfig, extra: Record<string, unknown>): void {
  const current =
    config.params && typeof config.params === "object"
      ? { ...(config.params as Record<string, unknown>) }
      : {};
  config.params = { ...current, ...extra };
}

function mergeBodyConfirm(config: AxiosLikeConfig): void {
  if (config.data && typeof config.data === "object" && !Array.isArray(config.data)) {
    config.data = { ...(config.data as Record<string, unknown>), confirm: true };
    return;
  }
  if (typeof config.data === "string") {
    try {
      const parsed = JSON.parse(config.data) as Record<string, unknown>;
      config.data = JSON.stringify({ ...parsed, confirm: true });
      return;
    } catch {
      // segue para objeto
    }
  }
  config.data = { confirm: true };
}

/** Anexa `ano` nas consultas de ciclo e `confirm=true` na exclusão do instrumento. */
export function applyApplicationCycleToRequest(config: AxiosLikeConfig): void {
  const method = String(config.method || "get").toLowerCase();
  const url = String(config.url || "");

  const path = requestPath(url);
  const year = getSelectedSchoolYear();

  if (isUnifiedReportPath(path) && !hasNamedParam(config, ["ano_letivo", "anoLetivo"])) {
    mergeParams(config, { ano_letivo: year });
  } else if (shouldAttachSchoolYear(url) && !hasAnoParam(config)) {
    mergeParams(config, { ano: year });
    if (
      method === "post" &&
      (path.includes("/answer-sheets/generate") ||
        path.includes("/test/compare") ||
        path.includes("/test/evolution") ||
        path.includes("/comparative-report"))
    ) {
      mergeBodyField(config, { ano: year, year });
    }
  }

  if (isApplyRequest(method, url)) {
    const year = getSelectedSchoolYear();
    const body = config.data && typeof config.data === "object" && !Array.isArray(config.data)
      ? (config.data as Record<string, unknown>)
      : {};
    if (body.year == null && body.ano == null) {
      mergeBodyField(config, { year, ano: year });
    }
  }

  if (needsInstrumentDeleteConfirm(method, url)) {
    mergeParams(config, { confirm: true });
    if (method === "delete") mergeBodyConfirm(config);
  }
}

export type TestApplicationCycle = {
  id: string;
  application_id: string;
  test_id: string;
  year: number;
  created_at?: string | null;
  updated_at?: string | null;
};

export type TestApplicationsResponse = {
  test_id: string;
  suggested_year: number;
  existing_application_for_suggested_year: TestApplicationCycle | null;
  applications: TestApplicationCycle[];
};
