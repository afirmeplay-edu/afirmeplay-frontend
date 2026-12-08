/**
 * Serviço do módulo Formação Continuada (fachada de dados).
 *
 * FORMATOS PROVISÓRIOS — serão alinhados ao contrato da API:
 *
 * - FormacaoContinuada: {
 *     id, titulo, instituicao, municipio, formador,
 *     frequenciaMinima (0–100), publico
 *   }
 * - FormacaoContinuadaInput: mesmos campos sem id
 * - EncontroFormacao: { id, formacaoId, data (yyyy-mm-dd), tematica, duracaoMinutos }
 * - EncontroFormacaoInput: { data, tematica, duracaoMinutos }
 * - ProfissionalFormacao: {
 *     id, nome, referencia, vinculado,
 *     certificadoAtivo, quantidadeMarcacoesFrequencia
 *   }
 * - ItemChamada: { profissionalId, nome, referencia, status, minutos }
 *   status: 'pendente' | 'presente' | 'parcial' | 'falta'
 *   minutos: number | null (null = pendente; 0 = falta; = duração = presente; entre = parcial)
 *
 * As páginas NUNCA importam o mock — só este arquivo.
 * Por enquanto: dados fictícios em memória via formacaoContinuada.mock.
 */

import type {
  EncontroFormacao,
  EncontroFormacaoInput,
  FormacaoContinuada,
  FormacaoContinuadaInput,
  ItemChamada,
  ProfissionalFormacao,
  StatusChamada,
} from '@/types/formacao-continuada';
import { formacaoContinuadaMock } from '@/services/formacaoContinuada.mock';

export type {
  FormacaoContinuada,
  FormacaoContinuadaInput,
  EncontroFormacao,
  EncontroFormacaoInput,
  ProfissionalFormacao,
  ItemChamada,
  StatusChamada,
};

export async function listarFormacoes(): Promise<FormacaoContinuada[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarFormacoes();
}

export async function listarEncontros(formacaoId: string): Promise<EncontroFormacao[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarEncontros(formacaoId);
}

export async function listarProfissionais(formacaoId: string): Promise<ProfissionalFormacao[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarProfissionais(formacaoId);
}

export async function criarFormacao(input: FormacaoContinuadaInput): Promise<FormacaoContinuada> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.criarFormacao(input);
}

export async function editarFormacao(
  formacaoId: string,
  input: FormacaoContinuadaInput,
): Promise<FormacaoContinuada> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.editarFormacao(formacaoId, input);
}

export async function criarEncontro(
  formacaoId: string,
  input: EncontroFormacaoInput,
): Promise<EncontroFormacao> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.criarEncontro(formacaoId, input);
}

export async function editarEncontro(
  encontroId: string,
  input: EncontroFormacaoInput,
): Promise<EncontroFormacao> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.editarEncontro(encontroId, input);
}

export async function excluirEncontro(encontroId: string): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.excluirEncontro(encontroId);
}

export async function vincular(formacaoId: string, profissionalId: string): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.vincular(formacaoId, profissionalId);
}

export async function vincularEmLote(
  formacaoId: string,
  profissionalIds: string[],
): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.vincularEmLote(formacaoId, profissionalIds);
}

export async function desvincular(formacaoId: string, profissionalId: string): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.desvincular(formacaoId, profissionalId);
}

export async function listarChamada(encontroId: string): Promise<ItemChamada[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarChamada(encontroId);
}

export async function marcar(
  encontroId: string,
  profissionalId: string,
  status: Exclude<StatusChamada, 'pendente'>,
  minutos?: number,
): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.marcar(encontroId, profissionalId, status, minutos);
}

export async function limparMarcacao(encontroId: string, profissionalId: string): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.limparMarcacao(encontroId, profissionalId);
}

export async function marcarEmLote(
  encontroId: string,
  profissionalIds: string[],
  status: 'presente' | 'falta',
): Promise<void> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.marcarEmLote(encontroId, profissionalIds, status);
}

export function getErrorMessage(err: unknown, fallback = 'Não foi possível concluir a operação.'): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}
