/**
 * Tipos PROVISÓRIOS do módulo Formação Continuada.
 * Serão ajustados quando o contrato da API chegar.
 */

export type StatusChamada = 'pendente' | 'presente' | 'parcial' | 'falta';

export type FormacaoContinuada = {
  id: string;
  titulo: string;
  instituicao: string;
  municipio: string;
  formador: string;
  /** Frequência mínima exigida (0–100). */
  frequenciaMinima: number;
  /** Público-alvo da formação. */
  publico: string;
};

export type FormacaoContinuadaInput = {
  titulo: string;
  instituicao: string;
  municipio: string;
  formador: string;
  frequenciaMinima: number;
  publico: string;
};

export type EncontroFormacao = {
  id: string;
  formacaoId: string;
  data: string; // yyyy-mm-dd
  tematica: string;
  duracaoMinutos: number;
};

export type EncontroFormacaoInput = {
  data: string;
  tematica: string;
  duracaoMinutos: number;
};

export type ProfissionalFormacao = {
  id: string;
  nome: string;
  referencia: string;
  vinculado: boolean;
  /** Campo provisório — bloqueia desvínculo no front. */
  certificadoAtivo: boolean;
  /** Quantidade de marcações (não-pendentes) nesta formação. */
  quantidadeMarcacoesFrequencia: number;
};

export type ItemChamada = {
  profissionalId: string;
  nome: string;
  referencia: string;
  status: StatusChamada;
  minutos: number | null;
};

export type ListaPresencaPdfInput = {
  formacao: FormacaoContinuada;
  encontro: EncontroFormacao;
  profissionais: Array<{
    id: string;
    nome: string;
    referencia: string;
  }>;
};
