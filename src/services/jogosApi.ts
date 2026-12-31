import { api } from '@/lib/api';

/** Lugar de uma pessoa na sala online. A credencial vale só para esta sala. */
export interface AcessoSala {
  codigo: string;
  token: string;
  url: string;
  titulo: string;
}

export interface PedidoSala {
  class_id: string;
  question_ids: string[];
  titulo: string;
  segundos: number;
  jogo: number;
  duracao_jogo: number;
  valor_estrela: number;
}

export interface Recusada {
  question_id: string;
  motivo: string;
}

// Sem limite de espera, um envio perdido deixaria a tela travada em "Enviando…".
const ESPERA = { timeout: 20000 };

export async function salaAberta(): Promise<AcessoSala | null> {
  return (await api.get<{ sala: AcessoSala | null }>('/ao-vivo/salas', ESPERA)).data.sala;
}

export async function criarSala(pedido: PedidoSala): Promise<AcessoSala> {
  return (await api.post<AcessoSala>('/ao-vivo/salas', pedido, { timeout: 90000 })).data;
}

export async function entrarNaSala(codigo: string): Promise<AcessoSala & { nome: string }> {
  return (await api.post('/ao-vivo/salas/entrar', { codigo }, ESPERA)).data;
}

/** Traz o gabarito: usar só em tela de professor. */
export async function questoesParaEquipes(ids: string[]): Promise<{ questoes: unknown[]; recusadas: Recusada[] }> {
  return (await api.post('/ao-vivo/equipe/questoes', { question_ids: ids }, { timeout: 90000 })).data;
}

const partidaUrl = (id: string) => `/ao-vivo/individual/${encodeURIComponent(id)}`;

/** Pedidos que o jogo individual do aluno faz de dentro do iframe. */
export async function pedidoIndividual(tipo: string, dados: unknown): Promise<unknown> {
  const d = (dados ?? {}) as Record<string, unknown>;
  switch (tipo) {
    case 'opcoes':
      return (await api.get('/ao-vivo/individual', ESPERA)).data;
    case 'iniciar':
      return (await api.post('/ao-vivo/individual', { disciplina: d.disciplina, quantidade: d.quantidade }, ESPERA)).data;
    case 'iniciarModalidade':
      return (await api.post('/ao-vivo/individual', {
        jogo: d.jogo, disciplina: d.disciplina, quantidade: d.quantidade, segundos: d.segundos,
      }, ESPERA)).data;
    case 'questao':
      return (await api.get(`${partidaUrl(String(d.partida))}/questoes/${Number(d.numero)}`, ESPERA)).data;
    case 'responder':
      return (await api.post(`${partidaUrl(String(d.partida))}/respostas`, { numero: d.numero, resposta: d.resposta }, ESPERA)).data;
    case 'estadoModalidade':
      return (await api.get(partidaUrl(String(d.partida)), ESPERA)).data;
    case 'responderModalidade':
      return (await api.post(`${partidaUrl(String(d.partida))}/respostas`, { indice: d.indice, letra: d.letra, rota: d.rota }, ESPERA)).data;
    case 'ajudaModalidade':
      return (await api.post(`${partidaUrl(String(d.partida))}/ajuda`, { indice: d.indice }, ESPERA)).data;
    case 'avancarModalidade':
      return (await api.post(`${partidaUrl(String(d.partida))}/avancar`, { indice: d.indice, fase: d.fase }, ESPERA)).data;
    case 'sortearModalidade':
      return (await api.post(`${partidaUrl(String(d.partida))}/sortear`, { n: d.n }, ESPERA)).data;
    default:
      throw new Error('Pedido desconhecido.');
  }
}
