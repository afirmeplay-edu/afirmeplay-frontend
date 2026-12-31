import { BASE_URL } from '@/lib/api';
import type { AcessoSala } from '@/services/jogosApi';

const ROTAS = {
  professor: { ler: ['acompanhamento', 'relatorio'], enviar: ['controle'] },
  aluno: { ler: ['acompanhamento'], enviar: ['responder', 'jogar', 'ajuda'] },
};

interface Chamada {
  sala: number;
  rota?: string;
  corpo?: Record<string, unknown>;
  cancelar?: boolean;
}

/**
 * Endereço da sala pelo mesmo caminho que o resto do AfirmePlay usa para chegar à API.
 * Em produção passa pelo /api/ do nginx, na mesma origem da página.
 */
export const enderecoDaSala = () => new URL(`${BASE_URL}/ao-vivo/sala`, window.location.origin).href;

/**
 * Faz as chamadas da sala online fora do iframe isolado, onde o navegador as aceita.
 * Usa fetch direto: o cliente `api` anexaria o login do AfirmePlay.
 */
export function ponteDaSala(papel: keyof typeof ROTAS, sala: AcessoSala, renovar: () => Promise<AcessoSala>) {
  const base = enderecoDaSala();
  const cabecalho = papel === 'professor' ? 'X-Painel' : 'X-Jogador';
  const rotas = ROTAS[papel];
  let token = sala.token;
  const abertas = new Map<number, AbortController>();

  async function chamar({ sala: id, rota = '', corpo, cancelar }: Chamada, responder: (m: object) => void) {
    if (cancelar) {
      abertas.get(id)?.abort();
      return;
    }
    const enviar = (m: object) => responder({ sala: id, ...m });
    if ((corpo && typeof corpo !== 'object') || !(corpo ? rotas.enviar : rotas.ler).includes(rota)) {
      enviar({ falhou: true });
      return;
    }
    const controle = new AbortController();
    abertas.set(id, controle);
    try {
      const caminho = corpo ? rota : `${rota}?sala=${encodeURIComponent(sala.codigo)}`;
      const r = await fetch(`${base}/api/${caminho}`, {
        method: corpo ? 'POST' : 'GET',
        headers: { [cabecalho]: token, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
        body: corpo ? JSON.stringify({ ...corpo, codigo: sala.codigo }) : undefined,
        cache: 'no-store',
        credentials: 'omit',
        signal: controle.signal,
      });
      enviar({ status: r.status, tipo: r.headers.get('Content-Type') ?? '' });
      const leitor = r.body?.getReader();
      while (leitor) {
        const { value, done } = await leitor.read();
        if (done) break;
        enviar({ pedaco: value });
      }
      enviar({ fim: true });
    } catch {
      if (!controle.signal.aborted) enviar({ falhou: true });
    } finally {
      abertas.delete(id);
    }
  }

  return {
    chamar,
    renovar: async () => {
      token = (await renovar()).token;
    },
    fechar: () => {
      abertas.forEach((c) => c.abort());
      abertas.clear();
    },
  };
}

export type PonteDaSala = ReturnType<typeof ponteDaSala>;
