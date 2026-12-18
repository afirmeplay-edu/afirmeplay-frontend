export type RelatorioTurmaNivelLabel =
  | 'Abaixo do Básico'
  | 'Básico'
  | 'Adequado'
  | 'Avançado';

export type RelatorioTurmaLinha = {
  serie: string;
  turma: string;
  shift?: string;
  /** Peso para médias dos cards (avaliados da turma / prova). */
  avaliados: number;
  notaLP: number | null;
  notaMAT: number | null;
  notaGeral: number | null;
  proficiencia: number | null;
  nivel: RelatorioTurmaNivelLabel | null;
  /** Curso da avaliação (Anos Iniciais, Anos Finais…). Só para classificar a média. */
  courseName?: string;
};

/** Um bloco por escola no relatório (tela + PDF). */
export type RelatorioTurmaEscola = {
  key: string;
  escolaId: string;
  escolaNome: string;
  municipioNome: string;
  totalTurmas: number;
  mediaLP: number | null;
  mediaMAT: number | null;
  mediaGeral: number | null;
  mediaProficiencia: number | null;
  nivelProficiencia: RelatorioTurmaNivelLabel | null;
  turmas: RelatorioTurmaLinha[];
  /** Falhas parciais (ex.: uma disciplina não carregou). */
  avisos?: string[];
  /** Escola sem dados utilizáveis. */
  error?: string;
};

/** @deprecated Use RelatorioTurmaEscola — mantido só para migração gradual. */
export type RelatorioTurmaSecao = RelatorioTurmaEscola;

export type RelatorioTurmaPdfLabels = {
  estado: string;
  municipio: string;
  escolas: string;
  avaliacoes: string;
  /** Rótulo da linha de instrumentos no PDF (Avaliações / Cartões-resposta). */
  avaliacoesLabel?: string;
  alunos: string;
  /** Origem: Avaliação online ou Cartão-resposta. */
  origem?: string;
};
