import type { CSSProperties } from 'react';
import type { ProcessedEvolutionData } from './EvolutionCharts';
import type {
  ComparisonResponse,
  EvolutionGroupCard,
  EvolutionGroupsResponse,
} from '@/services/evaluation/evaluationComparisonApi';
import { EvolutionComboChart } from '@/components/evolution/EvolutionComboChart';
import {
  getEvolutionColorByIndex,
  getEvolutionProficiencyColorByIndex,
  getLevelColor,
  getProficiencyDomain,
  getSubjectColors,
  EVOLUTION_DELTA_COLORS,
  EVOLUTION_LINE_COLOR,
} from '@/utils/evolution/evolutionChartColors';
import {
  formatEvolutionMetric,
  formatSignedEvolutionPercent,
} from '@/utils/evolution/formatEvolutionMetric';
import {
  mergeEvolutionRows,
  readEvolutionComboSeries,
  readGeneralGradeStats,
  rowHasAllEvaluations,
  type EvolutionComboSeries,
} from '@/utils/evolution/evolutionSeries';
import {
  averageRecorteGrades,
  buildGroupEvaluationColumns,
  buildTeachersByClassId,
  buildVariationHeaders,
  formatTeacherNames,
  groupTurmasBySchool,
  mergeTeachers,
  sortGradeByRecorte,
} from '@/utils/evolution/evolutionGroupsRecorte';
import { getDisplayedLevelChangeLabel } from '@/utils/evolution/evolutionGroupTransition';
import {
  EVOLUTION_LEVEL_COLORS,
  EVOLUTION_LEVEL_LABELS,
  EVOLUTION_LEVEL_SOFT_INLINE,
  isEvolutionLevelLabel,
  type EvolutionLevelLabel,
} from '@/utils/evolution/evolutionLevelColors';
import type { EvolutionGroupPoint, EvolutionGroupTransition } from '@/services/evaluation/evaluationComparisonApi';

export interface EvolutionPDFLayoutProps {
  processedData: ProcessedEvolutionData;
  comparisonData: ComparisonResponse | null;
  evaluationNames: string[];
  reportKind?: 'aggregate' | 'student';
  studentLabel?: {
    name: string;
    school?: string;
    grade?: string;
    class?: string;
  };
  /** compare-groups (visualizar_por=turma|serie|escola) para seção de tabelas por grupo */
  groupsData?: EvolutionGroupsResponse | null;
  /** Aba Escola/Série/Turma: só tabelas, sem gráficos */
  groupsOnly?: boolean;
  /** Rótulo do instrumento ("avaliações" | "gabaritos") */
  instrumentLabel?: string;
}

function percentColor(percentage: number | null | undefined): string {
  if (percentage == null || Number.isNaN(Number(percentage))) return '#6b7280';
  if (percentage > 0) return '#059669';
  if (percentage < 0) return '#dc2626';
  return '#6b7280';
}

function levelHex(level: string | null | undefined): string {
  if (!isEvolutionLevelLabel(level)) return '#9CA3AF';
  return EVOLUTION_LEVEL_COLORS[level];
}

const titleNoClip: CSSProperties = {
  overflow: 'visible',
  whiteSpace: 'normal',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
  maxWidth: '100%',
};

function sortedPoints(points: EvolutionGroupPoint[] | undefined): EvolutionGroupPoint[] {
  return [...(points ?? [])].sort((a, b) => a.order - b.order);
}

function lastMeaningfulTransition(
  transitions: EvolutionGroupTransition[] | undefined
): EvolutionGroupTransition | undefined {
  return [...(transitions ?? [])]
    .reverse()
    .find((t) => t.level_changed || t.grade_pp_delta != null);
}

/** Níveis 1ª → 2ª (e demais) + comparação, abaixo da tabela de notas. */
function PdfGroupLevelEvolution({
  points,
  transitions,
  currentLevel,
}: {
  points: EvolutionGroupPoint[];
  transitions?: EvolutionGroupTransition[];
  currentLevel?: string | null;
}) {
  const ordered = sortedPoints(points);
  if (ordered.length === 0) return null;
  const last = lastMeaningfulTransition(transitions);
  const first = ordered[0];
  const second = ordered.length > 1 ? ordered[1] : null;

  return (
    <div
      style={{
        marginTop: 12,
        paddingTop: 10,
        borderTop: '1px solid #e5e7eb',
      }}
    >
      <p style={{ fontSize: 10, fontWeight: 700, color: '#374151', margin: '0 0 8px 0' }}>
        Evolução de nível
        {currentLevel ? ` · atual: ${currentLevel}` : ''}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {ordered.map((point, idx) => (
          <div key={`${point.evaluation_id}-${point.order}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ textAlign: 'center', minWidth: 72 }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  backgroundColor: levelHex(point.level),
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto',
                }}
              >
                {point.order}
              </div>
              <div style={{ fontSize: 9, color: '#4b5563', marginTop: 4, ...titleNoClip }}>
                {point.level || '—'}
              </div>
              <div style={{ fontSize: 8, color: '#9ca3af', marginTop: 2, ...titleNoClip }}>
                {point.evaluation_title || `Avaliação ${point.order}`}
              </div>
            </div>
            {idx < ordered.length - 1 ? (
              <span style={{ color: '#9ca3af', fontSize: 12, fontWeight: 700 }}>→</span>
            ) : null}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 8, fontSize: 9, color: '#4b5563', lineHeight: 1.45 }}>
        {first && second ? (
          <span>
            1ª nota {formatEvolutionMetric(first.average_grade, 'nota')}
            {first.total_students != null ? ` (${first.total_students} alunos)` : ''}
            {' · '}
            2ª nota {formatEvolutionMetric(second.average_grade, 'nota')}
            {second.total_students != null ? ` (${second.total_students} alunos)` : ''}
          </span>
        ) : null}
        {last?.level_changed ? (
          <span style={{ display: 'block', marginTop: 2 }}>
            Nível: {last.from_level} → {last.to_level}
          </span>
        ) : null}
        {last?.grade_pp_delta != null ? (
          <span style={{ display: 'block', marginTop: 2, color: percentColor(last.grade_pp_delta), fontWeight: 700 }}>
            {last.grade_pp_delta > 0 ? '+' : ''}
            {last.grade_pp_delta.toFixed(1).replace('.', ',')} p.p. na nota
          </span>
        ) : null}
      </div>
    </div>
  );
}

function groupNounForViewBy(viewBy: string | undefined): { singular: string; plural: string } {
  if (viewBy === 'escola') return { singular: 'escola', plural: 'escolas' };
  if (viewBy === 'serie') return { singular: 'série', plural: 'séries' };
  return { singular: 'turma', plural: 'turmas' };
}

/** Selo de nível (mesmo visual suave da tela; inline para o html2canvas). */
function PdfLevelBadge({ level }: { level: string | null | undefined }) {
  // Igual à tela: qualquer current_level truthy mostra selo; só some se vier vazio/null.
  if (!level) return null;
  const soft = isEvolutionLevelLabel(level)
    ? EVOLUTION_LEVEL_SOFT_INLINE[level]
    : { backgroundColor: '#f3f4f6', color: '#4b5563', borderColor: '#d1d5db' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        boxSizing: 'border-box',
        padding: '3px 8px 4px',
        borderRadius: 4,
        border: `1px solid ${soft.borderColor}`,
        backgroundColor: soft.backgroundColor,
        color: soft.color,
        fontSize: 10,
        fontWeight: 600,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
      }}
    >
      {level}
    </span>
  );
}

function PdfTitleWithLevel({
  title,
  level,
  fontSize = 13,
  marginBottom = 10,
}: {
  title: string;
  level?: string | null;
  fontSize?: number;
  marginBottom?: number;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        margin: `0 0 ${marginBottom}px 0`,
        minWidth: 0,
      }}
    >
      <h4
        style={{
          fontSize,
          fontWeight: 'bold',
          color: '#1f2937',
          margin: 0,
          minWidth: 0,
          flex: '1 1 auto',
          ...titleNoClip,
        }}
      >
        {title}
      </h4>
      <PdfLevelBadge level={level} />
    </div>
  );
}

function PdfLevelChangeLabel({
  transitions,
}: {
  transitions?: EvolutionGroupCard['transitions'] | null;
}) {
  const label = getDisplayedLevelChangeLabel(transitions);
  if (!label) return null;
  return (
    <p
      style={{
        display: 'inline-block',
        margin: '0 0 10px 0',
        padding: '2px 8px 3px',
        border: '1px solid #e5e7eb',
        borderRadius: 4,
        fontSize: 10,
        color: '#374151',
        lineHeight: 1.2,
      }}
    >
      {label}
    </p>
  );
}

function PdfSummaryByLevel({
  summaryByLevel,
  viewBy,
}: {
  summaryByLevel: Record<string, number> | undefined;
  viewBy: string | undefined;
}) {
  if (!summaryByLevel) return null;
  const noun = groupNounForViewBy(viewBy);

  return (
    <div
      data-pdf-section="group-summary-by-level"
      style={{
        display: 'flex',
        gap: 8,
        marginBottom: 12,
        marginTop: 4,
        pageBreakInside: 'avoid',
      }}
    >
      {EVOLUTION_LEVEL_LABELS.map((level: EvolutionLevelLabel) => {
        const soft = EVOLUTION_LEVEL_SOFT_INLINE[level];
        const count = summaryByLevel[level] ?? 0;
        return (
          <div
            key={level}
            style={{
              flex: 1,
              minWidth: 0,
              boxSizing: 'border-box',
              padding: '8px 10px',
              borderRadius: 6,
              border: `1px solid ${soft.borderColor}`,
              backgroundColor: soft.backgroundColor,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: EVOLUTION_LEVEL_COLORS[level],
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 600,
                  color: soft.color,
                  lineHeight: 1.2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {level}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 18,
                fontWeight: 700,
                color: soft.color,
                lineHeight: 1.1,
              }}
            >
              {count}
            </p>
            <p style={{ margin: '2px 0 0 0', fontSize: 8, color: '#6b7280', lineHeight: 1.2 }}>
              {count === 1 ? noun.singular : noun.plural} no nível atual
            </p>
          </div>
        );
      })}
    </div>
  );
}

function PdfGroupRecorteTable({
  rowKeyPrefix,
  points,
  gradeByRecorte,
  evaluations,
  columnPrefix = 'Avaliação',
}: {
  rowKeyPrefix: string;
  points: EvolutionGroupCard['points'];
  gradeByRecorte?: EvolutionGroupCard['grade_by_recorte'];
  evaluations: EvolutionGroupsResponse['evaluations'];
  columnPrefix?: string;
}) {
  const rows = sortGradeByRecorte(gradeByRecorte ?? []);
  const columns = buildGroupEvaluationColumns({ points }, evaluations, columnPrefix);
  const variationCols = buildVariationHeaders(columns.map((column) => column.order));
  if (rows.length === 0 || columns.length < 2) return null;

  const th: CSSProperties = {
    border: '1px solid #e5e7eb',
    padding: '8px 6px',
    textAlign: 'center',
    backgroundColor: '#f3f4f6',
    fontWeight: 'bold',
    fontSize: 10,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflow: 'visible',
  };
  const td: CSSProperties = {
    border: '1px solid #e5e7eb',
    padding: '8px 6px',
    textAlign: 'center',
    fontSize: 11,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflow: 'visible',
  };

  return (
    <div style={{ overflow: 'visible', width: '100%' }}>
      <p style={{ fontSize: 10, color: '#6b7280', margin: '0 0 8px 0' }}>
        Nota na escala de 0 a 10 · variação relativa (%)
      </p>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 11,
          color: '#1f2937',
          tableLayout: 'fixed',
        }}
      >
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left', width: '22%' }}>Recorte</th>
            {columns.map((column) => (
              <th key={`h-${rowKeyPrefix}-${column.order}`} style={th}>
                {column.title}
              </th>
            ))}
            <th style={th}>Média</th>
            {variationCols.map((pair) => (
              <th key={`hv-${rowKeyPrefix}-${pair.from}-${pair.to}`} style={th}>
                {pair.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const valueByOrder = new Map(
              (row.values ?? []).map((value) => [value.order, value.average_grade])
            );
            const transitionByPair = new Map(
              (row.transitions ?? []).map((transition) => [
                `${transition.from_order}-${transition.to_order}`,
                transition.evolution,
              ])
            );
            const media = averageRecorteGrades(
              columns.map((column) => valueByOrder.get(column.order) ?? null)
            );
            return (
              <tr key={`${rowKeyPrefix}-${row.recorte}-${row.is_geral ? 'g' : row.subject_id ?? 'x'}`}>
                <td
                  style={{
                    ...td,
                    textAlign: 'left',
                    fontWeight: row.is_geral ? 'bold' : 500,
                  }}
                >
                  {row.recorte}
                </td>
                {columns.map((column) => (
                  <td key={`g-${rowKeyPrefix}-${row.recorte}-${column.order}`} style={td}>
                    {formatEvolutionMetric(valueByOrder.get(column.order) ?? null, 'nota')}
                  </td>
                ))}
                <td style={{ ...td, fontWeight: 'bold' }}>
                  {formatEvolutionMetric(media, 'nota')}
                </td>
                {variationCols.map((pair) => {
                  const evolution = transitionByPair.get(`${pair.from}-${pair.to}`) ?? null;
                  const percentage = evolution?.percentage ?? null;
                  return (
                    <td
                      key={`v-${rowKeyPrefix}-${row.recorte}-${pair.from}-${pair.to}`}
                      style={{ ...td, color: percentColor(percentage), fontWeight: 'bold' }}
                    >
                      {formatSignedEvolutionPercent(percentage)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type RankingRow = {
  key: string;
  label: string;
  schoolName: string;
  grade1: number | null;
  grade2: number | null;
  students1: number | null;
  students2: number | null;
  level1: string | null;
  level2: string | null;
  gradeDelta: number | null;
};

function buildRankingRows(
  schools: ReturnType<typeof groupTurmasBySchool>
): RankingRow[] {
  const rows: RankingRow[] = [];
  for (const school of schools) {
    for (const turma of school.turmas) {
      if (turma.requer_filtro_serie && turma.by_serie?.length) {
        for (const serie of turma.by_serie) {
          const ordered = sortedPoints(serie.points);
          const first = ordered[0];
          const second = ordered.length > 1 ? ordered[1] : null;
          const last = lastMeaningfulTransition(serie.transitions);
          rows.push({
            key: `${turma.id}-${serie.serie_id ?? serie.serie_name}`,
            label: `${serie.serie_name} · ${school.schoolName}`,
            schoolName: school.schoolName,
            grade1: first?.average_grade ?? null,
            grade2: second?.average_grade ?? null,
            students1: first?.total_students ?? null,
            students2: second?.total_students ?? null,
            level1: first?.level ?? null,
            level2: second?.level ?? first?.level ?? null,
            gradeDelta: last?.grade_pp_delta ?? null,
          });
        }
        continue;
      }
      const ordered = sortedPoints(turma.points);
      const first = ordered[0];
      const second = ordered.length > 1 ? ordered[1] : null;
      const last = lastMeaningfulTransition(turma.transitions);
      const turmaLabel = [turma.grade_name, turma.name || turma.class_name]
        .filter(Boolean)
        .join(' · ');
      rows.push({
        key: turma.id,
        label: turmaLabel || turma.name || 'Turma',
        schoolName: school.schoolName,
        grade1: first?.average_grade ?? null,
        grade2: second?.average_grade ?? null,
        students1: first?.total_students ?? null,
        students2: second?.total_students ?? null,
        level1: first?.level ?? null,
        level2: second?.level ?? first?.level ?? null,
        gradeDelta: last?.grade_pp_delta ?? null,
      });
    }
  }
  return rows.sort((a, b) => {
    const av = b.grade2 ?? b.grade1 ?? -1;
    const bv = a.grade2 ?? a.grade1 ?? -1;
    return av - bv;
  });
}

function PdfGroupsRankingSummary({
  schools,
}: {
  schools: ReturnType<typeof groupTurmasBySchool>;
}) {
  const ranking = buildRankingRows(schools);
  if (ranking.length === 0) return null;

  const th: CSSProperties = {
    border: '1px solid #e5e7eb',
    padding: '7px 5px',
    textAlign: 'center',
    backgroundColor: '#f3f4f6',
    fontWeight: 'bold',
    fontSize: 9,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflow: 'visible',
  };
  const td: CSSProperties = {
    border: '1px solid #e5e7eb',
    padding: '7px 5px',
    textAlign: 'center',
    fontSize: 9,
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    overflow: 'visible',
  };

  return (
    <div data-pdf-section="groups-ranking" style={{ marginBottom: 18, pageBreakInside: 'avoid' }}>
      <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 10, color: '#1f2937', marginTop: 0 }}>
        Ranking resumido
      </h2>
      <p style={{ fontSize: 9, color: '#6b7280', margin: '0 0 8px 0' }}>
        1ª e 2ª notas, alunos e evolução de nível (ordenado pela 2ª nota).
      </p>
      <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', color: '#1f2937' }}>
        <thead>
          <tr>
            <th style={{ ...th, width: '6%' }}>#</th>
            <th style={{ ...th, textAlign: 'left', width: '28%' }}>Turma / Série</th>
            <th style={th}>1ª nota</th>
            <th style={th}>2ª nota</th>
            <th style={th}>Alunos 1ª</th>
            <th style={th}>Alunos 2ª</th>
            <th style={th}>Nível</th>
            <th style={th}>Δ p.p.</th>
          </tr>
        </thead>
        <tbody>
          {ranking.map((row, idx) => (
            <tr key={row.key}>
              <td style={td}>{idx + 1}</td>
              <td style={{ ...td, textAlign: 'left', fontWeight: 600 }}>
                <div style={titleNoClip}>{row.label}</div>
                <div style={{ fontSize: 8, color: '#6b7280', marginTop: 2, ...titleNoClip }}>
                  {row.schoolName}
                </div>
              </td>
              <td style={td}>{formatEvolutionMetric(row.grade1, 'nota')}</td>
              <td style={td}>{formatEvolutionMetric(row.grade2, 'nota')}</td>
              <td style={td}>{row.students1 ?? '—'}</td>
              <td style={td}>{row.students2 ?? '—'}</td>
              <td style={{ ...td, fontSize: 8 }}>
                {(row.level1 || '—') + (row.level2 && row.level2 !== row.level1 ? ` → ${row.level2}` : '')}
              </td>
              <td style={{ ...td, color: percentColor(row.gradeDelta), fontWeight: 700 }}>
                {row.gradeDelta == null
                  ? '—'
                  : `${row.gradeDelta > 0 ? '+' : ''}${row.gradeDelta.toFixed(1).replace('.', ',')}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const chartBoxStyle = {
  width: 720,
  height: 260,
} as const;

function PdfMetricChart({
  title,
  metric,
  series,
  yDomain,
  yAxisName,
  seriesName,
}: {
  title: string;
  metric: 'nota' | 'proficiencia' | 'quantidade';
  series: EvolutionComboSeries;
  yDomain?: [number, number];
  yAxisName?: string;
  seriesName: string;
}) {
  if (series.values.length === 0) return null;
  return (
    <div style={{ marginBottom: 16, pageBreakInside: 'avoid' }}>
      <h3 style={{ fontSize: 11, fontWeight: 'bold', margin: '0 0 6px', color: '#374151', lineHeight: 1.2 }}>
        {title}
      </h3>
      <div style={chartBoxStyle}>
        <EvolutionComboChart
          mode="pdf"
          metric={metric}
          evaluationNames={series.evaluationNames}
          values={series.values}
          variations={series.variations}
          colors={series.colors}
          yDomain={yDomain}
          yAxisName={yAxisName}
          seriesName={seriesName}
        />
      </div>
      <div
        style={{
          marginTop: 8,
          padding: '8px 12px',
          backgroundColor: '#f9fafb',
          border: '1px solid #e5e7eb',
          borderRadius: 4,
          fontSize: 9,
          color: '#374151',
          lineHeight: 1.5,
        }}
      >
        <span style={{ marginRight: 12 }}>
          <strong>Barras e linha:</strong> {seriesName} em cada avaliação (linha {EVOLUTION_LINE_COLOR})
        </span>
        <span style={{ color: EVOLUTION_DELTA_COLORS.up, fontWeight: 700, marginRight: 8 }}>+X%</span>
        <span style={{ marginRight: 12 }}>alta</span>
        <span style={{ color: EVOLUTION_DELTA_COLORS.down, fontWeight: 700, marginRight: 8 }}>−X%</span>
        <span style={{ marginRight: 12 }}>queda</span>
        <span style={{ color: EVOLUTION_DELTA_COLORS.flat, fontWeight: 700, marginRight: 8 }}>0,0%</span>
        <span>estável</span>
      </div>
    </div>
  );
}

export const EvolutionPDFLayout = ({
  processedData,
  comparisonData,
  evaluationNames,
  reportKind = 'aggregate',
  studentLabel,
  groupsData = null,
  groupsOnly = false,
  instrumentLabel = 'avaliações',
}: EvolutionPDFLayoutProps) => {
  const isStudentReport = reportKind === 'student';
  const groupColumnPrefix = instrumentLabel === 'gabaritos' ? 'Gabarito' : 'Avaliação';
  const groupViewBy = groupsData?.view_by ?? 'turma';
  const generalStats = readGeneralGradeStats(processedData.generalData || []);
  const generalNota = readEvolutionComboSeries(
    mergeEvolutionRows(processedData.generalData || [])[0],
    evaluationNames,
    getEvolutionColorByIndex
  );
  const generalProf = readEvolutionComboSeries(
    mergeEvolutionRows(processedData.proficiencyData || [])[0],
    evaluationNames,
    getEvolutionProficiencyColorByIndex
  );

  const subjects = groupsOnly
    ? []
    : Object.entries(processedData.subjectData || {}).filter(([, rows]) =>
        rowHasAllEvaluations(mergeEvolutionRows(rows)[0], evaluationNames.length)
      );
  const levels = groupsOnly
    ? []
    : Object.entries(processedData.levelsData || {}).filter(([, rows]) =>
        rowHasAllEvaluations(mergeEvolutionRows(rows)[0], evaluationNames.length)
      );
  const schoolsWithTurmas = groupTurmasBySchool(groupsData?.groups ?? []);
  const groupEvaluations = groupsData?.evaluations ?? [];
  const teachersByClassId = buildTeachersByClassId(comparisonData);

  const variationColor =
    generalStats?.variacaoTotal == null
      ? '#1f2937'
      : generalStats.variacaoTotal > 0
        ? '#10b981'
        : generalStats.variacaoTotal < 0
          ? '#ef4444'
          : '#1f2937';

  return (
    <div
      className="evolution-pdf-layout"
      style={{
        width: '210mm',
        minHeight: '297mm',
        backgroundColor: '#ffffff',
        padding: 0,
        fontFamily: 'Arial, Helvetica, sans-serif',
        color: '#000000',
        boxSizing: 'border-box',
      }}
    >
      <div
        data-pdf-section="header"
        style={{ marginBottom: 20, marginTop: '15mm', textAlign: 'center', borderBottom: '2px solid #2563eb', paddingBottom: 12 }}
      >
        <h1 style={{ fontSize: 20, fontWeight: 'bold', color: '#2563eb', marginBottom: 8, marginTop: 0 }}>
          {isStudentReport
            ? 'EVOLUÇÃO INDIVIDUAL DO ALUNO'
            : groupsOnly
              ? 'EVOLUÇÃO POR ESCOLA E TURMA'
              : 'ANÁLISE DE EVOLUÇÃO'}
        </h1>
        {isStudentReport && studentLabel?.name && (
          <p style={{ fontSize: 14, fontWeight: 'bold', color: '#1f2937', margin: '0 0 6px 0' }}>{studentLabel.name}</p>
        )}
        {isStudentReport && (studentLabel?.school || studentLabel?.class || studentLabel?.grade) && (
          <p style={{ fontSize: 10, color: '#4b5563', margin: '0 0 8px 0' }}>
            {[studentLabel?.school, studentLabel?.grade && `Série ${studentLabel.grade}`, studentLabel?.class && `Turma ${studentLabel.class}`]
              .filter(Boolean)
              .join(' • ')}
          </p>
        )}
        <p style={{ fontSize: 10, color: '#666666', margin: 0 }}>{evaluationNames.join(' • ')}</p>
      </div>

      {isStudentReport && comparisonData?.comparisons && comparisonData.comparisons.length > 0 && (
        <div data-pdf-section="student-comparisons" style={{ marginBottom: 18, pageBreakInside: 'avoid' }}>
          <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 10, color: '#1f2937', marginTop: 0 }}>
            Comparações entre avaliações (nota e proficiência)
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 9, color: '#1f2937' }}>
            <thead>
              <tr style={{ backgroundColor: '#f3f4f6' }}>
                <th style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'left' }}>De → Para</th>
                <th style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>Nota (1ª → 2ª)</th>
                <th style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>Proficiência (1ª → 2ª)</th>
                <th style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>Variação nota</th>
              </tr>
            </thead>
            <tbody>
              {comparisonData.comparisons.map((comp, idx) => {
                const gen = comp.general_comparison;
                const pctN = gen?.average_grade?.evolution?.percentage;
                return (
                  <tr key={idx}>
                    <td style={{ border: '1px solid #e5e7eb', padding: 6 }}>
                      {comp.from_evaluation?.title ?? '—'} → {comp.to_evaluation?.title ?? '—'}
                    </td>
                    <td style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>
                      {formatEvolutionMetric(gen?.average_grade?.evaluation_1, 'nota')} →{' '}
                      {formatEvolutionMetric(gen?.average_grade?.evaluation_2, 'nota')}
                    </td>
                    <td style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>
                      {formatEvolutionMetric(gen?.average_proficiency?.evaluation_1, 'proficiencia')} →{' '}
                      {formatEvolutionMetric(gen?.average_proficiency?.evaluation_2, 'proficiencia')}
                    </td>
                    <td style={{ border: '1px solid #e5e7eb', padding: 6, textAlign: 'center' }}>
                      {formatSignedEvolutionPercent(pctN)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!groupsOnly && generalStats && (
        <div data-pdf-section="summary" style={{ marginBottom: 18, pageBreakInside: 'avoid' }}>
          <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 10, color: '#1f2937', marginTop: 0 }}>
            Resumo Estatístico
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 15 }}>
            <div style={{ padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, backgroundColor: '#f9fafb' }}>
              <div style={{ fontSize: 9, color: '#6b7280', marginBottom: 4 }}>Média Geral</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>
                {formatEvolutionMetric(generalStats.media, 'nota')}
              </div>
              <div style={{ fontSize: 8, color: '#9ca3af', marginTop: 2 }}>pontos</div>
            </div>
            <div style={{ padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, backgroundColor: '#f9fafb' }}>
              <div style={{ fontSize: 9, color: '#6b7280', marginBottom: 4 }}>Variação</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: variationColor }}>
                {formatSignedEvolutionPercent(generalStats.variacaoTotal)}
              </div>
              <div style={{ fontSize: 8, color: '#9ca3af', marginTop: 2 }}>período</div>
            </div>
            <div style={{ padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, backgroundColor: '#f9fafb' }}>
              <div style={{ fontSize: 9, color: '#6b7280', marginBottom: 4 }}>Total de Avaliações</div>
              <div style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>{generalStats.totalAvaliacoes}</div>
              <div style={{ fontSize: 8, color: '#9ca3af', marginTop: 2 }}>avaliações</div>
            </div>
          </div>
        </div>
      )}

      {!groupsOnly && (
      <div data-pdf-section="general-charts" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 12, color: '#1f2937', marginTop: 0 }}>
          Gráficos Gerais
        </h2>
        <PdfMetricChart title="Nota Geral" metric="nota" series={generalNota} yDomain={[0, 10]} seriesName="Nota" />
        <PdfMetricChart
          title="Proficiência Geral"
          metric="proficiencia"
          series={generalProf}
          yDomain={[0, 425]}
          yAxisName="Proficiência"
          seriesName="Proficiência"
        />
      </div>
      )}

      {!groupsOnly && subjects.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 12, color: '#1f2937', marginTop: 0 }}>
            Gráficos por Disciplina
          </h2>
          {subjects.map(([subject, rows], subjectIndex) => {
            const subjectColors = getSubjectColors(subject, subjectIndex);
            const colorAt = (index: number) => subjectColors.palette[index % subjectColors.palette.length];
            const notaSeries = readEvolutionComboSeries(mergeEvolutionRows(rows)[0], evaluationNames, colorAt);
            const profRows = processedData.subjectProficiencyData[subject] || [];
            const profMerged = mergeEvolutionRows(profRows);
            const profSeries = rowHasAllEvaluations(profMerged[0], evaluationNames.length)
              ? readEvolutionComboSeries(profMerged[0], evaluationNames, colorAt)
              : null;
            return (
              <div key={subject} data-pdf-section={`subject-${subject.replace(/[^a-zA-Z0-9]/g, '-')}`}>
                <h3 style={{ fontSize: 12, fontWeight: 'bold', color: '#1f2937', margin: '8px 0' }}>{subject}</h3>
                <PdfMetricChart title={`Notas - ${subject}`} metric="nota" series={notaSeries} yDomain={[0, 10]} seriesName="Nota" />
                {profSeries && (
                  <PdfMetricChart
                    title={`Proficiência - ${subject}`}
                    metric="proficiencia"
                    series={profSeries}
                    yDomain={getProficiencyDomain(subject)}
                    yAxisName="Proficiência"
                    seriesName="Proficiência"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {!groupsOnly &&
        ((processedData.subjectsWithoutComparison?.length ?? 0) > 0 || processedData.seriesDiferentes) && (
        <div data-pdf-section="subject-sem-comparacao" style={{ marginTop: 12, pageBreakInside: 'avoid' }}>
          {(processedData.subjectsWithoutComparison?.length ?? 0) > 0 && (
            <>
              <h3 style={{ fontSize: 12, fontWeight: 'bold', color: '#1f2937', margin: '8px 0' }}>
                Disciplinas sem comparação
              </h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 9, color: '#1f2937' }}>
                <tbody>
                  {processedData.subjectsWithoutComparison?.map((row) => (
                    <tr key={`${row.subject}-${row.presentIn.join('|')}`}>
                      <td style={{ border: '1px solid #e5e7eb', padding: 6 }}>{row.subject}</td>
                      <td style={{ border: '1px solid #e5e7eb', padding: 6 }}>
                        Sem comparação{row.presentIn.length === 1 ? ` (só em ${row.presentIn[0]})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {processedData.seriesDiferentes && (
            <p style={{ fontSize: 9, color: '#4b5563', margin: '8px 0 0' }}>
              Habilidades só são comparáveis dentro da mesma série.
            </p>
          )}
        </div>
      )}

      {!groupsOnly && levels.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 12, color: '#1f2937', marginTop: 0 }}>
            Níveis de Proficiência
          </h2>
          {levels.map(([levelName, rows]) => {
            const levelColor = getLevelColor(levelName);
            const series = readEvolutionComboSeries(
              mergeEvolutionRows(rows)[0],
              evaluationNames,
              () => levelColor
            );
            return (
              <div key={levelName} data-pdf-section={`level-${levelName.replace(/[^a-zA-Z0-9]/g, '-')}`}>
                <PdfMetricChart
                  title={levelName}
                  metric="quantidade"
                  series={series}
                  yAxisName="Quantidade de Alunos"
                  seriesName="Quantidade de Alunos"
                />
              </div>
            );
          })}
        </div>
      )}

      {schoolsWithTurmas.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <PdfGroupsRankingSummary
            schools={schoolsWithTurmas}
          />
          <h2 style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 12, color: '#1f2937', marginTop: 0 }}>
            {groupViewBy === 'escola'
              ? 'Notas por escola'
              : groupViewBy === 'serie'
                ? 'Notas por escola e série'
                : 'Notas por escola e turma'}
          </h2>
          {(() => {
            const summaryTotal = EVOLUTION_LEVEL_LABELS.reduce(
              (sum, level) => sum + (groupsData?.summary_by_level?.[level] ?? 0),
              0
            );
            const showSummary =
              Boolean(groupsData?.summary_by_level) &&
              !(groupsData?.requer_filtro_serie && summaryTotal === 0);
            return showSummary ? (
              <PdfSummaryByLevel
                summaryByLevel={groupsData?.summary_by_level}
                viewBy={typeof groupViewBy === 'string' ? groupViewBy : 'turma'}
              />
            ) : null;
          })()}
          {schoolsWithTurmas.map((school) =>
            school.turmas.map((turma, turmaIndex) => {
              const hasMultiSerieSplit = Boolean(
                turma.requer_filtro_serie && turma.by_serie && turma.by_serie.length > 0
              );
              const turmaLabel = [turma.grade_name, turma.name || turma.class_name]
                .filter(Boolean)
                .join(' · ');
              // Escola + turma/série + tabela na mesma captura: evita título órfão numa página
              // e a tabela na seguinte.
              return (
                <div
                  key={turma.id}
                  data-pdf-section={`group-turma-${turma.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`}
                  style={{
                    // Padding no wrapper capturado: a borda do filho não coincide com a
                    // borda do canvas (html2canvas corta scrollWidth da raiz).
                    marginBottom: 16,
                    marginTop: turmaIndex === 0 ? 16 : 0,
                    padding: 3,
                    pageBreakInside: 'avoid',
                    overflow: 'visible',
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      padding: 14,
                      border: '1px solid #e5e7eb',
                      borderRadius: 6,
                      boxSizing: 'border-box',
                    }}
                  >
                  {turmaIndex === 0 ? (
                    <div
                      style={{
                        marginBottom: 12,
                        padding: '10px 12px',
                        backgroundColor: '#f5f3ff',
                        borderLeft: '4px solid #7c3aed',
                        overflow: 'visible',
                      }}
                    >
                      <p
                        style={{
                          fontSize: 10,
                          color: '#6b7280',
                          margin: '0 0 4px 0',
                          textTransform: 'uppercase',
                        }}
                      >
                        Escola
                      </p>
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          gap: 8,
                          minWidth: 0,
                        }}
                      >
                        <h3
                          style={{
                            fontSize: 14,
                            fontWeight: 'bold',
                            color: '#1f2937',
                            margin: 0,
                            minWidth: 0,
                            flex: '1 1 auto',
                            ...titleNoClip,
                          }}
                        >
                          {school.schoolName}
                        </h3>
                        {groupViewBy === 'escola' && !hasMultiSerieSplit ? (
                          <PdfLevelBadge level={turma.current_level} />
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <p style={{ fontSize: 10, color: '#6b7280', margin: '0 0 6px 0', ...titleNoClip }}>
                      Escola: {school.schoolName}
                    </p>
                  )}

                  {hasMultiSerieSplit ? (
                    <div>
                      <p
                        style={{
                          fontSize: 10,
                          color: '#92400e',
                          backgroundColor: '#fffbeb',
                          border: '1px solid #fde68a',
                          borderRadius: 4,
                          padding: '6px 10px',
                          margin: '0 0 12px 0',
                        }}
                      >
                        Esta escola tem mais de uma série nesta avaliação; os resultados aparecem por série.
                      </p>
                      {turma.by_serie!.map((serie, serieIdx) => (
                        <div
                          key={`${turma.id}-serie-${serie.serie_id ?? serie.serie_name}`}
                          style={{ marginTop: serieIdx > 0 ? 14 : 0 }}
                        >
                          <PdfTitleWithLevel
                            title={`Série: ${serie.serie_name}`}
                            level={serie.current_level}
                            fontSize={12}
                            marginBottom={6}
                          />
                          <PdfLevelChangeLabel transitions={serie.transitions} />
                          <PdfGroupRecorteTable
                            rowKeyPrefix={`${turma.id}-s-${serie.serie_id ?? serieIdx}`}
                            points={serie.points}
                            gradeByRecorte={serie.grade_by_recorte}
                            evaluations={groupEvaluations}
                            columnPrefix={groupColumnPrefix}
                          />
                          <PdfGroupLevelEvolution
                            points={serie.points}
                            transitions={serie.transitions}
                            currentLevel={serie.current_level}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <>
                      {groupViewBy !== 'escola' && (
                        <PdfTitleWithLevel
                          title={
                            groupViewBy === 'serie'
                              ? `Série: ${turma.grade_name || turma.name}`
                              : `Turma: ${turmaLabel || turma.name}`
                          }
                          level={turma.current_level}
                        />
                      )}
                      <PdfLevelChangeLabel transitions={turma.transitions} />
                      {groupViewBy === 'turma' && (() => {
                        const classId = turma.class_id?.trim() || turma.id?.trim();
                        const teachers = mergeTeachers(
                          turma.professores,
                          classId ? teachersByClassId[classId] : undefined
                        );
                        const teacherLabel = formatTeacherNames(teachers);
                        if (!teacherLabel) return null;
                        return (
                          <p style={{ fontSize: 10, color: '#6b7280', margin: '0 0 10px 0', ...titleNoClip }}>
                            {teachers.length === 1 ? 'Professor' : 'Professores'}: {teacherLabel}
                          </p>
                        );
                      })()}
                      <PdfGroupRecorteTable
                        rowKeyPrefix={turma.id}
                        points={turma.points}
                        gradeByRecorte={turma.grade_by_recorte}
                        evaluations={groupEvaluations}
                        columnPrefix={groupColumnPrefix}
                      />
                      <PdfGroupLevelEvolution
                        points={turma.points}
                        transitions={turma.transitions}
                        currentLevel={turma.current_level}
                      />
                    </>
                  )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
