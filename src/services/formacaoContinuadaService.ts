/**
 * Serviço dos Cards 2.2 / 3.1 / 3.2 (Formação Continuada).
 *
 * FORMATOS PROVISÓRIOS — alinhados aos tipos do módulo + acréscimos dos cards:
 * - Formacao / FormacaoEncontro: tipos do store (outro desenvolvedor)
 * - ProfissionalFormacao: { id, nome, referencia, vinculado, certificadoAtivo, quantidadeMarcacoesFrequencia }
 * - ItemChamada: { profissionalId, nome, referencia, status, minutos }
 *   status: 'pendente' | 'presente' | 'parcial' | 'falta'
 *   minutos: number | null (null = pendente; 0 = falta; = duração = presente; entre = parcial)
 *
 * listarFormacoes / listarEncontros leem o formacaoContinuadaStore.
 * Vínculos e chamada usam mock em memória/localStorage até o contrato da API.
 * As páginas NUNCA importam o mock — só este arquivo.
 */

import type {
  Formacao,
  FormacaoEncontro,
  ItemChamada,
  ProfissionalFormacao,
  StatusChamada,
} from '@/types/formacao-continuada';
import { formacaoContinuadaMock } from '@/services/formacaoContinuada.mock';

export type { Formacao, FormacaoEncontro, ProfissionalFormacao, ItemChamada, StatusChamada };

export async function listarFormacoes(): Promise<Formacao[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarFormacoes();
}

export async function listarEncontros(formacaoId: string): Promise<FormacaoEncontro[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarEncontros(formacaoId);
}

export async function listarProfissionais(formacaoId: string): Promise<ProfissionalFormacao[]> {
  // TODO: ligar ao contrato da API (backend)
  return formacaoContinuadaMock.listarProfissionais(formacaoId);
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
