/**
 * Provisório: substituir pelo contrato da API.
 *
 * Cadastro geral de profissionais + vínculos/marcações por formação/encontro.
 * Formações e encontros vêm do formacaoContinuadaStore (outro módulo).
 * Persistência local separada: chave "formacao-continuada-mock:{municipio}".
 * NÃO importar este arquivo fora de formacaoContinuadaService.ts.
 */

import type {
  Formacao,
  FormacaoEncontro,
  ItemChamada,
  ProfissionalFormacao,
  StatusChamada,
} from '@/types/formacao-continuada';
import { useFormacaoContinuadaStore } from '@/stores/formacaoContinuadaStore';

const DELAY_MS = 280;
const MOCK_STORAGE_PREFIX = 'formacao-continuada-mock:';

/** Profissional com certificado ativo em qualquer formação (teste de bloqueio). */
const CERTIFICADO_ATIVO_IDS = new Set(['p01']);

export class FormacaoContinuadaMockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FormacaoContinuadaMockError';
  }
}

type ProfissionalBase = {
  id: string;
  nome: string;
  referencia: string;
};

type MockPersisted = {
  /** formacaoId → profissionalIds */
  vinculos: Record<string, string[]>;
  /**
   * formacaoId → encontroId → profissionalId → minutos
   * (ausência da chave = pendente)
   */
  marks: Record<string, Record<string, Record<string, number>>>;
};

const PROFISSIONAIS: ProfissionalBase[] = [
  { id: 'p01', nome: 'Ana Beatriz Souza', referencia: 'Escola Sol Nascente' },
  { id: 'p02', nome: 'Bruno Henrique Costa', referencia: 'Escola Sol Nascente' },
  { id: 'p03', nome: 'Carla Mendes Oliveira', referencia: 'CMEI Primavera' },
  { id: 'p04', nome: 'Diego Ramos Lima', referencia: 'Escola Horizonte' },
  { id: 'p05', nome: 'Elisa Ferreira Nunes', referencia: 'Escola Horizonte' },
  { id: 'p06', nome: 'Fábio Augusto Pires', referencia: 'Escola Boa Vista' },
  { id: 'p07', nome: 'Gabriela Torres Silva', referencia: 'Escola Boa Vista' },
  { id: 'p08', nome: 'Helena Cristina Duarte', referencia: 'CMEI Estrela' },
  { id: 'p09', nome: 'Igor Martins Rocha', referencia: 'Escola Centro' },
  { id: 'p10', nome: 'Juliana Aparecida Reis', referencia: 'Escola Centro' },
  { id: 'p11', nome: 'Kleber Vinícius Alves', referencia: 'Escola Vale Verde' },
  { id: 'p12', nome: 'Larissa Gomes Pinto', referencia: 'Escola Vale Verde' },
];

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), DELAY_MS);
  });
}

function mockStorageKey(cityId: string | null): string {
  return `${MOCK_STORAGE_PREFIX}${cityId || 'sem-municipio'}`;
}

function emptyPersisted(): MockPersisted {
  return { vinculos: {}, marks: {} };
}

function loadPersisted(cityId: string | null): MockPersisted {
  try {
    const raw = localStorage.getItem(mockStorageKey(cityId));
    if (!raw) return emptyPersisted();
    const parsed = JSON.parse(raw) as MockPersisted;
    return {
      vinculos: parsed?.vinculos && typeof parsed.vinculos === 'object' ? parsed.vinculos : {},
      marks: parsed?.marks && typeof parsed.marks === 'object' ? parsed.marks : {},
    };
  } catch {
    return emptyPersisted();
  }
}

function savePersisted(cityId: string | null, data: MockPersisted): void {
  try {
    localStorage.setItem(mockStorageKey(cityId), JSON.stringify(data));
  } catch {
    // ignore quota / private mode
  }
}

function getCityId(): string | null {
  return useFormacaoContinuadaStore.getState().cityId;
}

function readMock(): MockPersisted {
  return loadPersisted(getCityId());
}

function writeMock(data: MockPersisted): void {
  savePersisted(getCityId(), data);
}

function getFormacaoOrThrow(formacaoId: string): Formacao {
  const f = useFormacaoContinuadaStore.getState().getById(formacaoId);
  if (!f) throw new FormacaoContinuadaMockError('Formação não encontrada.');
  return f;
}

function getEncontroOrThrow(encontroId: string): { formacao: Formacao; encontro: FormacaoEncontro } {
  const formacoes = useFormacaoContinuadaStore.getState().list();
  for (const formacao of formacoes) {
    const encontro = formacao.encontros.find((e) => e.id === encontroId);
    if (encontro) return { formacao, encontro };
  }
  throw new FormacaoContinuadaMockError('Encontro não encontrado.');
}

function countMarcacoes(marks: MockPersisted['marks'], formacaoId: string, profissionalId: string): number {
  const byEncontro = marks[formacaoId] ?? {};
  let n = 0;
  for (const encontroId of Object.keys(byEncontro)) {
    if (Object.prototype.hasOwnProperty.call(byEncontro[encontroId], profissionalId)) {
      n += 1;
    }
  }
  return n;
}

function statusFromMinutos(minutos: number | null | undefined, duracao: number): StatusChamada {
  if (minutos === null || minutos === undefined) return 'pendente';
  if (minutos <= 0) return 'falta';
  if (minutos >= duracao) return 'presente';
  return 'parcial';
}

function syncTemChamada(formacaoId: string, encontroId: string, marks: MockPersisted['marks']) {
  const bucket = marks[formacaoId]?.[encontroId] ?? {};
  const temChamada = Object.keys(bucket).length > 0;
  useFormacaoContinuadaStore.getState().setEncontroTemChamada(formacaoId, encontroId, temChamada);
}

export const formacaoContinuadaMock = {
  async listarFormacoes(): Promise<Formacao[]> {
    return delay([...useFormacaoContinuadaStore.getState().list()]);
  },

  async listarEncontros(formacaoId: string): Promise<FormacaoEncontro[]> {
    const formacao = getFormacaoOrThrow(formacaoId);
    const list = [...formacao.encontros].sort((a, b) => a.data.localeCompare(b.data));
    return delay(list);
  },

  async listarProfissionais(formacaoId: string): Promise<ProfissionalFormacao[]> {
    getFormacaoOrThrow(formacaoId);
    const data = readMock();
    const ids = new Set(data.vinculos[formacaoId] ?? []);
    const list: ProfissionalFormacao[] = PROFISSIONAIS.map((p) => ({
      id: p.id,
      nome: p.nome,
      referencia: p.referencia,
      vinculado: ids.has(p.id),
      certificadoAtivo: CERTIFICADO_ATIVO_IDS.has(p.id),
      quantidadeMarcacoesFrequencia: countMarcacoes(data.marks, formacaoId, p.id),
    })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return delay(list);
  },

  async vincular(formacaoId: string, profissionalId: string): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    if (!PROFISSIONAIS.some((p) => p.id === profissionalId)) {
      throw new FormacaoContinuadaMockError('Profissional não encontrado.');
    }
    const data = readMock();
    const ids = data.vinculos[formacaoId] ?? (data.vinculos[formacaoId] = []);
    if (!ids.includes(profissionalId)) ids.push(profissionalId);
    writeMock(data);
    await delay(undefined);
  },

  async vincularEmLote(formacaoId: string, profissionalIds: string[]): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    const data = readMock();
    const ids = data.vinculos[formacaoId] ?? (data.vinculos[formacaoId] = []);
    for (const pid of profissionalIds) {
      if (!ids.includes(pid)) ids.push(pid);
    }
    writeMock(data);
    await delay(undefined);
  },

  async desvincular(formacaoId: string, profissionalId: string): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    if (CERTIFICADO_ATIVO_IDS.has(profissionalId)) {
      throw new FormacaoContinuadaMockError(
        'Já tem certificado emitido nesta formação. Não é possível desvincular.',
      );
    }
    const data = readMock();
    data.vinculos[formacaoId] = (data.vinculos[formacaoId] ?? []).filter((id) => id !== profissionalId);
    writeMock(data);
    await delay(undefined);
  },

  async listarChamada(encontroId: string): Promise<ItemChamada[]> {
    const { formacao, encontro } = getEncontroOrThrow(encontroId);
    const data = readMock();
    const vinculados = data.vinculos[formacao.id] ?? [];
    const marks = data.marks[formacao.id]?.[encontroId] ?? {};
    const byId = new Map(PROFISSIONAIS.map((p) => [p.id, p]));
    const list: ItemChamada[] = vinculados
      .map((pid) => {
        const p = byId.get(pid);
        if (!p) return null;
        const has = Object.prototype.hasOwnProperty.call(marks, pid);
        const minutos = has ? marks[pid] : null;
        return {
          profissionalId: p.id,
          nome: p.nome,
          referencia: p.referencia,
          status: statusFromMinutos(minutos, encontro.duracaoMinutos),
          minutos,
        } satisfies ItemChamada;
      })
      .filter((x): x is ItemChamada => x !== null)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return delay(list);
  },

  async marcar(
    encontroId: string,
    profissionalId: string,
    status: Exclude<StatusChamada, 'pendente'>,
    minutos?: number,
  ): Promise<void> {
    const { formacao, encontro } = getEncontroOrThrow(encontroId);
    const data = readMock();
    const vinculados = data.vinculos[formacao.id] ?? [];
    if (!vinculados.includes(profissionalId)) {
      throw new FormacaoContinuadaMockError('Profissional não está vinculado a esta formação.');
    }
    if (!data.marks[formacao.id]) data.marks[formacao.id] = {};
    if (!data.marks[formacao.id][encontroId]) data.marks[formacao.id][encontroId] = {};
    const bucket = data.marks[formacao.id][encontroId];

    if (status === 'presente') {
      bucket[profissionalId] = encontro.duracaoMinutos;
    } else if (status === 'falta') {
      bucket[profissionalId] = 0;
    } else {
      const m = minutos ?? 0;
      if (!Number.isInteger(m) || m < 1 || m >= encontro.duracaoMinutos) {
        throw new FormacaoContinuadaMockError(
          `Informe um tempo entre 1 e ${encontro.duracaoMinutos - 1} minutos.`,
        );
      }
      bucket[profissionalId] = m;
    }

    writeMock(data);
    syncTemChamada(formacao.id, encontroId, data.marks);
    await delay(undefined);
  },

  async limparMarcacao(encontroId: string, profissionalId: string): Promise<void> {
    const { formacao } = getEncontroOrThrow(encontroId);
    const data = readMock();
    const bucket = data.marks[formacao.id]?.[encontroId];
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, profissionalId)) {
      delete bucket[profissionalId];
      writeMock(data);
      syncTemChamada(formacao.id, encontroId, data.marks);
    }
    await delay(undefined);
  },

  async marcarEmLote(
    encontroId: string,
    profissionalIds: string[],
    status: 'presente' | 'falta',
  ): Promise<void> {
    const { formacao, encontro } = getEncontroOrThrow(encontroId);
    const data = readMock();
    if (!data.marks[formacao.id]) data.marks[formacao.id] = {};
    if (!data.marks[formacao.id][encontroId]) data.marks[formacao.id][encontroId] = {};
    const bucket = data.marks[formacao.id][encontroId];
    const valor = status === 'presente' ? encontro.duracaoMinutos : 0;
    for (const pid of profissionalIds) {
      bucket[pid] = valor;
    }
    writeMock(data);
    syncTemChamada(formacao.id, encontroId, data.marks);
    await delay(undefined);
  },
};
