export type RelatorioTurmaLinha = {
  turma: string;
  shift?: string;
  matriculados: number;
  avaliados: number;
  percentual: number;
  nota: number | null;
  proficiencia: number | null;
  abaixo_do_basico: number;
  basico: number;
  adequado: number;
  avancado: number;
};

export type RelatorioTurmaCelulaDisciplina = {
  nota: number | null;
  proficiencia: number | null;
};

export type RelatorioTurmaSecao = {
  key: string;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  avaliacaoId: string;
  avaliacaoTitulo: string;
  error?: string;
  mediaNotaGeral: number | null;
  mediaProficienciaGeral: number | null;
  participacao: {
    matriculados: number;
    avaliados: number;
    percentual: number;
  } | null;
  turmas: RelatorioTurmaLinha[];
  disciplinasExtra: string[];
  /** disciplina -> turma -> celula */
  porDisciplina: Record<string, Record<string, RelatorioTurmaCelulaDisciplina>>;
};

export type RelatorioTurmaPdfLabels = {
  estado: string;
  municipio: string;
  escolas: string;
  avaliacoes: string;
  alunos: string;
};
