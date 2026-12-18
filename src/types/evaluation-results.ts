import {
  getProficiencyLevel,
  getProficiencyLevelLabel,
} from '@/components/evaluations/results/utils/proficiency';

export { getProficiencyTableInfo } from '@/components/evaluations/results/utils/proficiency';

// Classificações de proficiência
export type ProficiencyLevel = 'abaixo_do_basico' | 'basico' | 'adequado' | 'avancado';

// Interface para proficiência individual
export interface StudentProficiency {
  studentId: string;
  studentName: string;
  studentClass: string;
  rawScore: number; // Nota bruta (0-10)
  proficiencyScore: number; // Proficiência calculada (0-425 para Anos Finais/EM, 0-375 para Anos Iniciais)
  proficiencyLevel: ProficiencyLevel;
  classification: string; // Texto da classificação
  answeredQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  blankAnswers: number;
  timeSpent?: number; // Em minutos
  status: 'completed' | 'pending' | 'absent';
}

// Interface para dados de turma
export interface ClassPerformance {
  classId: string;
  className: string;
  averageProficiency: number;
  averageScore: number;
  totalStudents: number;
  completedStudents: number;
  distributionByLevel: {
    abaixo_do_basico: number;
    basico: number;
    adequado: number;
    avancado: number;
  };
}

// Interface para dados de avaliação completa
export interface EvaluationResultsData {
  id: string;
  evaluationId: string;
  evaluationTitle: string;
  subject: string;
  subjectId: string;
  course: string;
  courseId: string;
  grade: string;
  gradeId: string;
  school: string;
  schoolId: string;
  municipality: string;
  municipalityId: string;
  appliedAt: string;
  correctedAt?: string;
  status: 'completed' | 'pending' | 'in_progress';
  
  // Estatísticas gerais
  totalStudents: number;
  completedStudents: number;
  pendingStudents: number;
  absentStudents: number;
  
  // Médias gerais
  averageRawScore: number;
  averageProficiency: number;
  
  // Distribuição por classificação
  distributionByLevel: {
    abaixo_do_basico: number;
    basico: number;
    adequado: number;
    avancado: number;
  };
  
  // Dados por turma
  classesPerformance: ClassPerformance[];
  
  // Dados individuais dos alunos
  studentsData: StudentProficiency[];
}

// ✅ ATUALIZADO: Filtros conforme documentação dos endpoints
export interface ResultsFilters {
  // ✅ Novos filtros da documentação
  estado?: string;         // state
  municipio?: string;      // municipality  
  escola?: string;         // school
  serie?: string;          // grade
  turma?: string;          // class
  avaliacao?: string;      // evaluation
  
  // ✅ Filtros existentes mantidos para compatibilidade
  course?: string;
  subject?: string;
  class?: string;
  school?: string;
  areaType?: string;
  state?: string;
  municipality?: string;
  grade?: string;
  evaluation?: string;
  
  proficiencyRange?: [number, number]; // Range de 0 a 425 (Anos Finais/EM) ou 0 a 375 (Anos Iniciais)
  scoreRange?: [number, number]; // Range de 0 a 10
  proficiencyLevels?: ProficiencyLevel[];
  status?: ('completed' | 'pending' | 'in_progress')[];
  dateRange?: {
    start: string;
    end: string;
  };
}

// Interface para dados de exportação
export interface ExportData {
  type: 'pdf' | 'excel';
  filters: ResultsFilters;
  data: EvaluationResultsData[];
  includeCharts?: boolean;
  includeDetails?: boolean;
}

// Cores para classificações
export const proficiencyColors = {
  abaixo_do_basico: {
    bg: 'bg-red-100',
    text: 'text-red-800',
    border: 'border-red-200',
    dot: 'bg-red-500'
  },
  basico: {
    bg: 'bg-yellow-100',
    text: 'text-yellow-800',
    border: 'border-yellow-200',
    dot: 'bg-yellow-500'
  },
  adequado: {
    bg: 'bg-green-100',
    text: 'text-green-800',
    border: 'border-green-200',
    dot: 'bg-green-500'
  },
  avancado: {
    bg: 'bg-emerald-100',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600'
  }
};

// Textos das classificações
export const proficiencyLabels = {
  abaixo_do_basico: 'Abaixo do Básico',
  basico: 'Básico',
  adequado: 'Adequado',
  avancado: 'Avançado'
};

// Faixas oficiais: `components/evaluations/results/utils/proficiency.ts`
// (espelho de EvaluationCalculator.CLASSIFICATION_CONFIG).

// ✅ CONSTANTES DE PROFICIÊNCIA MÁXIMA OFICIAIS
// ATUALIZAÇÃO: Para cálculo geral, sempre usar os valores mais altos
// - Anos Iniciais: 375 (mesmo valor da matemática)
// - Anos Finais/EM: 425 (mesmo valor da matemática)
// Isso garante mais coerência entre disciplinas e padronização do cálculo
const PROFICIENCY_MAX_VALUES = {
  ANOS_INICIAIS_GERAL: 350,      // Todas as matérias exceto Matemática (valor original)
  ANOS_INICIAIS_MATEMATICA: 375, // Matemática
  ANOS_FINAIS_GERAL: 400,        // Todas as matérias exceto Matemática (valor original)
  ANOS_FINAIS_MATEMATICA: 425    // Matemática
};

// Mapeamento de séries para cursos (baseado na página de cadastros/séries)
const GRADE_TO_COURSE_MAPPING: Record<string, string> = {
  // Educação Infantil
  'Grupo 3': 'Anos Iniciais',
  'Grupo 4': 'Anos Iniciais', 
  'Grupo 5': 'Anos Iniciais',
  // Anos Iniciais
  '1º Ano': 'Anos Iniciais',
  '2º Ano': 'Anos Iniciais',
  '3º Ano': 'Anos Iniciais',
  '4º Ano': 'Anos Iniciais',
  '5º Ano': 'Anos Iniciais',
  // Anos Finais
  '6º Ano': 'Anos Finais',
  '7º Ano': 'Anos Finais',
  '8º Ano': 'Anos Finais',
  '9º Ano': 'Anos Finais',
  // Ensino Médio
  '1º Ano EM': 'Ensino Médio',
  '2º Ano EM': 'Ensino Médio',
  '3º Ano EM': 'Ensino Médio'
};

// ✅ FUNÇÃO ATUALIZADA: Calcular proficiência usando as tabelas corretas
// ATUALIZAÇÃO: Para cálculo geral (não-matemática), sempre usar os valores mais altos
// - Anos Iniciais: 375 (mesmo valor da matemática)
// - Anos Finais/EM: 425 (mesmo valor da matemática)
// Isso garante mais coerência entre disciplinas e padronização do cálculo
export function calculateProficiency(
  rawScore: number, 
  totalQuestions: number, 
  grade?: string, 
  subject?: string,
  course?: string
): {
  proficiencyScore: number;
  proficiencyLevel: ProficiencyLevel;
  classification: string;
} {
  // Conversão da nota bruta para proficiência usando os valores máximos oficiais (P.M)
  
  // Determinar o curso se não foi fornecido
  let educationalLevel = course;
  if (!educationalLevel && grade) {
    educationalLevel = GRADE_TO_COURSE_MAPPING[grade] || 'Anos Iniciais';
  }
  
  // P.M legado deste cálculo local (o nível não usa este teto).
  const maxProficiency =
    educationalLevel === 'Anos Iniciais'
      ? PROFICIENCY_MAX_VALUES.ANOS_INICIAIS_MATEMATICA
      : PROFICIENCY_MAX_VALUES.ANOS_FINAIS_MATEMATICA;

  // Fórmula local legada: (nota / 10) × P.M. O nível sai da tabela única.
  const proficiencyScore = Math.round((rawScore / 10) * maxProficiency);
  const proficiencyLevel = getProficiencyLevel(
    proficiencyScore,
    grade,
    subject,
    course || educationalLevel
  );

  return {
    proficiencyScore,
    proficiencyLevel,
    classification: getProficiencyLevelLabel(proficiencyLevel),
  };
} 

// ===== NOVAS INTERFACES PARA RELATÓRIO COMPLETO =====

export interface RelatorioCompletoAvaliacao {
  id: string;
  titulo: string;
  descricao: string;
  disciplinas: string[];
  /** Séries/anos das turmas no escopo (quando o backend envia). */
  series?: string[];
  series_label?: string | null;
  course_name?: string;
}

export interface TotalAlunosTurma {
  turma: string;
  matriculados: number;
  avaliados: number;
  percentual: number;
  faltosos: number;
}

export interface TotalAlunosEscola {
  escola: string;
  matriculados: number;
  avaliados: number;
  percentual: number;
  faltosos: number;
}

export interface TotalAlunosGeral {
  matriculados: number;
  avaliados: number;
  percentual: number;
  faltosos: number;
}

export interface TotalAlunos {
  por_turma?: TotalAlunosTurma[];
  por_escola?: TotalAlunosEscola[];
  total_geral: TotalAlunosGeral;
}

export interface NivelAprendizagemTurma {
  turma: string;
  abaixo_do_basico: number;
  basico: number;
  adequado: number;
  avancado: number;
  total: number;
}

export interface NivelAprendizagemEscola {
  escola: string;
  abaixo_do_basico: number;
  basico: number;
  adequado: number;
  avancado: number;
  total: number;
}

export interface NivelAprendizagemGeral {
  abaixo_do_basico: number;
  basico: number;
  adequado: number;
  avancado: number;
  total: number;
}

export interface NivelAprendizagemDisciplina {
  por_turma?: NivelAprendizagemTurma[];
  por_escola?: NivelAprendizagemEscola[];
  geral?: NivelAprendizagemGeral;
  total_geral?: NivelAprendizagemGeral;
}

export interface NiveisAprendizagem {
  [disciplina: string]: NivelAprendizagemDisciplina;
}

export interface ProficienciaTurma {
  turma: string;
  proficiencia: number;
}

export interface ProficienciaEscola {
  escola: string;
  proficiencia?: number;
  media?: number;
  total_alunos?: number;
}

export interface ProficienciaDisciplina {
  por_turma?: ProficienciaTurma[];
  por_escola?: ProficienciaEscola[];
  media_geral: number;
}

export interface Proficiencia {
  por_disciplina: {
    [disciplina: string]: ProficienciaDisciplina;
  };
  media_municipal_por_disciplina?: {
    [disciplina: string]: number;
  };
}

export interface NotaGeralTurma {
  turma: string;
  nota: number;
}

export interface NotaGeralEscola {
  escola: string;
  nota?: number;
  media?: number;
  total_alunos?: number;
}

export interface NotaGeralDisciplina {
  por_turma?: NotaGeralTurma[];
  por_escola?: NotaGeralEscola[];
  media_geral: number;
}

export interface NotaGeral {
  por_disciplina: {
    [disciplina: string]: NotaGeralDisciplina;
  };
  media_municipal_por_disciplina?: {
    [disciplina: string]: number;
  };
}

export interface QuestaoHabilidade {
  numero: number;
  numero_questao: number;
  acertos: number;
  total: number;
  percentual: number;
  codigo: string;
  descricao: string;
}

export interface Habilidade {
  ranking: number;
  codigo: string;
  descricao: string;
  acertos: number;
  total: number;
  percentual: number;
  questoes: QuestaoHabilidade[];
}

export interface AcertosPorHabilidadeDisciplina {
  habilidades: Habilidade[];
}

export interface AcertosPorHabilidade {
  [disciplina: string]: AcertosPorHabilidadeDisciplina;
}

export interface RelatorioCompleto {
  avaliacao: RelatorioCompletoAvaliacao;
  total_alunos: TotalAlunos;
  niveis_aprendizagem: NiveisAprendizagem;
  proficiencia: Proficiencia;
  nota_geral: NotaGeral;
  acertos_por_habilidade: AcertosPorHabilidade;
  escopo?: {
    tipo: string;
    id?: string;
    school_id?: string | null;
    city_id?: string | null;
  };
  /** Eco do filtro `alunos` aplicado em `/reports/dados-json` (mesmo contrato de Resultados). */
  filtros_aplicados?: {
    alunos?: string;
  };
  metadados?: {
    alunos?: string;
    filtros_alunos_opcoes?: string[];
    calc_rule?: string;
    municipio?: string;
  };
} 