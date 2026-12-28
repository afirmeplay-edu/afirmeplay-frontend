import { AxiosError } from 'axios';
import { api } from '@/lib/api';

export interface AoVivoTurma {
  id: string;
  nome: string;
  turno: string;
  serie: string;
  ano: number | null;
  escola: { id: string; nome: string };
  alunos: number;
  disponivel: boolean;
}

export interface AoVivoQuestao {
  id: string;
  resumo: string;
  disciplina: string;
  ano: number;
  dificuldade: string;
  habilidade: string;
  /** Preenchido quando o jogo não consegue usar a questão. */
  motivo: string;
  previa: {
    texto: string;
    enunciado: string;
    alternativas: string[];
    gabarito: string;
    imagens: number;
  } | null;
}

export interface Pagina {
  total: number;
  pagina: number;
  por_pagina: number;
}

export interface FiltrosQuestoes {
  busca: string;
  disciplina: string;
  ano: string;
  dificuldade: string;
  minhas: boolean;
  pagina: number;
}

export interface PedidoPacote {
  class_id: string;
  question_ids: string[];
  validade_dias: number;
}

export interface Conferencia {
  alunos: number;
  questoes: number;
  recusadas: { question_id: string; motivo: string }[];
  avisos: { question_id: string; aviso: string }[];
}

export interface AoVivoPartida {
  id: string;
  titulo: string;
  jogo: string;
  situacao: 'em_andamento' | 'interrompida' | 'finalizada';
  criada_em: string;
  questoes_corrigidas: number;
  questoes_previstas: number;
  turma: { id: string; nome: string };
  escola: { id: string; nome: string };
  participantes: number;
  aproveitamento: number;
}

export interface AoVivoPartidaDetalhe extends Omit<AoVivoPartida, 'participantes'> {
  participantes: {
    student_id: string;
    nome: string;
    posicao: number;
    pontos: number;
    acertos: number;
    bonus: number;
    estrelas: number;
    respostas: { ordem: number; resposta: string | null; correta: boolean }[];
  }[];
  ausentes: string[];
  questoes: {
    ordem: number;
    question_id: string;
    resumo: string;
    disciplina: string;
    habilidade: string;
    gabarito: string;
    acertos: number;
    erros: number;
    brancos: number;
    aproveitamento: number;
  }[];
}

export async function listarTurmas(): Promise<AoVivoTurma[]> {
  return (await api.get<AoVivoTurma[]>('/ao-vivo/turmas')).data;
}

export async function listarQuestoes(f: FiltrosQuestoes): Promise<Pagina & { questoes: AoVivoQuestao[] }> {
  const params = {
    busca: f.busca || undefined,
    disciplina: f.disciplina || undefined,
    ano: f.ano || undefined,
    dificuldade: f.dificuldade || undefined,
    minhas: f.minhas ? 1 : undefined,
    pagina: f.pagina,
  };
  return (await api.get('/ao-vivo/questoes', { params })).data;
}

export async function listarPartidas(classId: string, pagina: number): Promise<Pagina & { partidas: AoVivoPartida[] }> {
  return (await api.get('/ao-vivo/partidas', { params: { class_id: classId || undefined, pagina } })).data;
}

export async function verPartida(id: string): Promise<AoVivoPartidaDetalhe> {
  return (await api.get<AoVivoPartidaDetalhe>(`/ao-vivo/partidas/${encodeURIComponent(id)}`)).data;
}

export async function conferirPacote(pedido: PedidoPacote): Promise<Conferencia> {
  return (await api.post<Conferencia>('/ao-vivo/pacotes/conferir', pedido)).data;
}

export async function baixarPacote(
  pedido: PedidoPacote & { somente_dados: boolean },
  aoAvancar: (percentual: number) => void
): Promise<Blob> {
  const { data } = await api.post<Blob>('/ao-vivo/pacotes', pedido, {
    responseType: 'blob',
    onDownloadProgress: (e) => {
      if (e.total) aoAvancar(Math.round((100 * e.loaded) / e.total));
    },
  });
  return data;
}

/** Mensagem do servidor, inclusive quando a resposta de erro do download chega como arquivo. */
export async function mensagemDeErro(erro: unknown, padrao: string): Promise<string> {
  const dados = (erro as AxiosError<unknown>)?.response?.data;
  let corpo = dados;
  if (dados instanceof Blob) {
    try {
      corpo = JSON.parse(await dados.text());
    } catch {
      return padrao;
    }
  }
  const { erro: texto, error, mensagem } = (corpo ?? {}) as Record<string, unknown>;
  const achada = [texto, mensagem, error].find((m) => typeof m === 'string' && m.trim());
  if (achada) return achada as string;
  // O interceptor da API troca falhas de rede por um Error com texto próprio.
  return erro instanceof Error && !(erro instanceof AxiosError) ? erro.message : padrao;
}
