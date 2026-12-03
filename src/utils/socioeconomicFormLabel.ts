/** Monta o rótulo enriquecido do seletor de formulário socioeconômico. */

export type SocioeconomicFormLabelInput = {
  customName?: string | null;
  name?: string | null;
  gradeNames?: string[];
  schoolsCount?: number;
  responsesCompleted?: number;
  createdAt?: string | null;
};

function formatCreatedAt(createdAt?: string | null): string {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function buildSocioeconomicFormLabel(form: SocioeconomicFormLabelInput): string {
  const nome = (form.customName || form.name || '').trim() || 'Formulário';
  const series =
    form.gradeNames && form.gradeNames.length > 0 ? form.gradeNames.join(', ') : 'sem série';
  const nSchools = form.schoolsCount ?? 0;
  const nResp = form.responsesCompleted ?? 0;
  const data = formatCreatedAt(form.createdAt);
  const parts = [
    nome,
    series,
    `${nSchools} escola${nSchools === 1 ? '' : 's'}`,
    `${nResp} resposta${nResp === 1 ? '' : 's'}`,
  ];
  if (data) parts.push(data);
  return parts.join(' · ');
}

export function truncateLabel(label: string, max = 72): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}
