/**
 * Dados fictícios em memória para Formação Continuada.
 * Mutações (vínculo, chamada) persistem só durante a sessão do navegador.
 * NÃO importar este arquivo fora de formacaoContinuadaService.ts.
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

const DELAY_MS = 280;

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

type MockState = {
  formacoes: FormacaoContinuada[];
  encontros: EncontroFormacao[];
  profissionais: ProfissionalBase[];
  /** formacaoId → profissionalIds vinculados */
  vinculos: Record<string, string[]>;
  /** formacaoId → profissionalIds com certificado ativo */
  certificadosAtivos: Record<string, string[]>;
  /**
   * formacaoId → encontroId → profissionalId → minutos
   * (ausência da chave = pendente)
   */
  marks: Record<string, Record<string, Record<string, number>>>;
};

const F1 = 'form-alfabetizacao-2026';
const F2 = 'form-gestao-pedagogica';

const E1 = 'enc-f1-01';
const E2 = 'enc-f1-02';
const E3 = 'enc-f1-03';
const E4 = 'enc-f1-04';

function buildInitialState(): MockState {
  const profissionais: ProfissionalBase[] = [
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

  const formacoes: FormacaoContinuada[] = [
    {
      id: F1,
      titulo: 'Alfabetização e letramento — ciclo 2026',
      instituicao: 'Secretaria Municipal de Educação',
      municipio: 'Município Exemplo',
      formador: 'Profa. Marina Figueiredo',
      frequenciaMinima: 75,
      publico: 'Profissionais da educação',
    },
    {
      id: F2,
      titulo: 'Gestão pedagógica na rede',
      instituicao: 'Secretaria Municipal de Educação',
      municipio: 'Município Exemplo',
      formador: 'Prof. Ricardo Almeida',
      frequenciaMinima: 75,
      publico: 'Profissionais da educação',
    },
  ];

  const encontros: EncontroFormacao[] = [
    {
      id: E1,
      formacaoId: F1,
      data: '2026-03-10',
      tematica: 'Diagnóstico e planejamento',
      duracaoMinutos: 240,
    },
    {
      id: E2,
      formacaoId: F1,
      data: '2026-03-24',
      tematica: 'Práticas de leitura',
      duracaoMinutos: 180,
    },
    {
      id: E3,
      formacaoId: F1,
      data: '2026-04-07',
      tematica: 'Escrita e produção textual',
      duracaoMinutos: 240,
    },
    {
      id: E4,
      formacaoId: F1,
      data: '2026-04-21',
      tematica: 'Avaliação formativa',
      duracaoMinutos: 150,
    },
  ];

  // 8 vinculados: p01–p08; sem vínculo: p09–p12
  const vinculos: Record<string, string[]> = {
    [F1]: ['p01', 'p02', 'p03', 'p04', 'p05', 'p06', 'p07', 'p08'],
    [F2]: [],
  };

  // p01 com certificado ativo (bloqueia desvínculo)
  const certificadosAtivos: Record<string, string[]> = {
    [F1]: ['p01'],
    [F2]: [],
  };

  // Marcações variadas no 1º encontro; p02 e p03 com frequência registrada (desvínculo com confirmação)
  const marks: MockState['marks'] = {
    [F1]: {
      [E1]: {
        p01: 240, // presente
        p02: 240, // presente — tem frequência
        p03: 120, // parcial — tem frequência
        p04: 0, // falta
        // p05–p08 pendentes no E1
      },
      [E2]: {
        p02: 180, // segunda marcação de p02
      },
    },
    [F2]: {},
  };

  return { formacoes, encontros, profissionais, vinculos, certificadosAtivos, marks };
}

const state: MockState = buildInitialState();

function delay<T>(value: T): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), DELAY_MS);
  });
}

function countMarcacoes(formacaoId: string, profissionalId: string): number {
  const byEncontro = state.marks[formacaoId] ?? {};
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

function ensureMarksBucket(formacaoId: string, encontroId: string) {
  if (!state.marks[formacaoId]) state.marks[formacaoId] = {};
  if (!state.marks[formacaoId][encontroId]) state.marks[formacaoId][encontroId] = {};
}

function getFormacaoOrThrow(formacaoId: string): FormacaoContinuada {
  const f = state.formacoes.find((x) => x.id === formacaoId);
  if (!f) throw new FormacaoContinuadaMockError('Formação não encontrada.');
  return f;
}

function getEncontroOrThrow(encontroId: string): EncontroFormacao {
  const e = state.encontros.find((x) => x.id === encontroId);
  if (!e) throw new FormacaoContinuadaMockError('Encontro não encontrado.');
  return e;
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function sanitizeFormacaoInput(input: FormacaoContinuadaInput): FormacaoContinuadaInput {
  const titulo = input.titulo.trim();
  const instituicao = input.instituicao.trim();
  if (!titulo) throw new FormacaoContinuadaMockError('Informe o título da formação.');
  if (titulo.length > 180) throw new FormacaoContinuadaMockError('O título pode ter no máximo 180 caracteres.');
  if (!instituicao) throw new FormacaoContinuadaMockError('Informe a instituição responsável.');
  if (instituicao.length > 160) {
    throw new FormacaoContinuadaMockError('A instituição pode ter no máximo 160 caracteres.');
  }
  const frequenciaMinima = Number(input.frequenciaMinima);
  if (!Number.isFinite(frequenciaMinima) || frequenciaMinima < 0 || frequenciaMinima > 100) {
    throw new FormacaoContinuadaMockError('A frequência mínima deve estar entre 0 e 100.');
  }
  const rounded = Math.round(frequenciaMinima * 100) / 100;
  return {
    titulo,
    instituicao,
    municipio: input.municipio.trim(),
    formador: input.formador.trim(),
    publico: input.publico.trim() || 'Profissionais da educação',
    frequenciaMinima: rounded,
  };
}

function sanitizeEncontroInput(input: EncontroFormacaoInput): EncontroFormacaoInput {
  const data = input.data.trim();
  const tematica = input.tematica.trim();
  if (!data) throw new FormacaoContinuadaMockError('Informe a data do encontro.');
  if (!tematica) throw new FormacaoContinuadaMockError('Informe a temática do encontro.');
  if (tematica.length > 220) {
    throw new FormacaoContinuadaMockError('A temática pode ter no máximo 220 caracteres.');
  }
  const duracaoMinutos = Math.round(Number(input.duracaoMinutos));
  if (!Number.isFinite(duracaoMinutos) || duracaoMinutos < 1 || duracaoMinutos > 24 * 60) {
    throw new FormacaoContinuadaMockError('A duração deve ser entre 1 minuto e 24 horas.');
  }
  return { data, tematica, duracaoMinutos };
}

function maxMinutosRegistrados(formacaoId: string, encontroId: string): number {
  const bucket = state.marks[formacaoId]?.[encontroId] ?? {};
  const values = Object.values(bucket);
  if (!values.length) return 0;
  return Math.max(...values);
}

function encontroTemMarcacoes(formacaoId: string, encontroId: string): boolean {
  const bucket = state.marks[formacaoId]?.[encontroId] ?? {};
  return Object.keys(bucket).length > 0;
}

export const formacaoContinuadaMock = {
  async listarFormacoes(): Promise<FormacaoContinuada[]> {
    return delay([...state.formacoes]);
  },

  async listarEncontros(formacaoId: string): Promise<EncontroFormacao[]> {
    getFormacaoOrThrow(formacaoId);
    const list = state.encontros
      .filter((e) => e.formacaoId === formacaoId)
      .slice()
      .sort((a, b) => a.data.localeCompare(b.data));
    return delay(list);
  },

  async listarProfissionais(formacaoId: string): Promise<ProfissionalFormacao[]> {
    getFormacaoOrThrow(formacaoId);
    const ids = new Set(state.vinculos[formacaoId] ?? []);
    const certs = new Set(state.certificadosAtivos[formacaoId] ?? []);
    const list: ProfissionalFormacao[] = state.profissionais
      .map((p) => ({
        id: p.id,
        nome: p.nome,
        referencia: p.referencia,
        vinculado: ids.has(p.id),
        certificadoAtivo: certs.has(p.id),
        quantidadeMarcacoesFrequencia: countMarcacoes(formacaoId, p.id),
      }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return delay(list);
  },

  async vincular(formacaoId: string, profissionalId: string): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    const exists = state.profissionais.some((p) => p.id === profissionalId);
    if (!exists) throw new FormacaoContinuadaMockError('Profissional não encontrado.');
    const ids = state.vinculos[formacaoId] ?? (state.vinculos[formacaoId] = []);
    if (!ids.includes(profissionalId)) ids.push(profissionalId);
    await delay(undefined);
  },

  async vincularEmLote(formacaoId: string, profissionalIds: string[]): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    const ids = state.vinculos[formacaoId] ?? (state.vinculos[formacaoId] = []);
    for (const pid of profissionalIds) {
      if (!ids.includes(pid)) ids.push(pid);
    }
    await delay(undefined);
  },

  async desvincular(formacaoId: string, profissionalId: string): Promise<void> {
    getFormacaoOrThrow(formacaoId);
    const certs = state.certificadosAtivos[formacaoId] ?? [];
    if (certs.includes(profissionalId)) {
      throw new FormacaoContinuadaMockError(
        'Já tem certificado emitido nesta formação. Não é possível desvincular.',
      );
    }
    state.vinculos[formacaoId] = (state.vinculos[formacaoId] ?? []).filter(
      (id) => id !== profissionalId,
    );
    // Marcações permanecem guardadas em state.marks
    await delay(undefined);
  },

  async listarChamada(encontroId: string): Promise<ItemChamada[]> {
    const encontro = getEncontroOrThrow(encontroId);
    const vinculados = state.vinculos[encontro.formacaoId] ?? [];
    const marks = state.marks[encontro.formacaoId]?.[encontroId] ?? {};
    const byId = new Map(state.profissionais.map((p) => [p.id, p]));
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
    const encontro = getEncontroOrThrow(encontroId);
    const vinculados = state.vinculos[encontro.formacaoId] ?? [];
    if (!vinculados.includes(profissionalId)) {
      throw new FormacaoContinuadaMockError('Profissional não está vinculado a esta formação.');
    }
    ensureMarksBucket(encontro.formacaoId, encontroId);
    const bucket = state.marks[encontro.formacaoId][encontroId];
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
    await delay(undefined);
  },

  async limparMarcacao(encontroId: string, profissionalId: string): Promise<void> {
    const encontro = getEncontroOrThrow(encontroId);
    const bucket = state.marks[encontro.formacaoId]?.[encontroId];
    if (bucket && Object.prototype.hasOwnProperty.call(bucket, profissionalId)) {
      delete bucket[profissionalId];
    }
    await delay(undefined);
  },

  async marcarEmLote(
    encontroId: string,
    profissionalIds: string[],
    status: 'presente' | 'falta',
  ): Promise<void> {
    const encontro = getEncontroOrThrow(encontroId);
    ensureMarksBucket(encontro.formacaoId, encontroId);
    const bucket = state.marks[encontro.formacaoId][encontroId];
    const valor = status === 'presente' ? encontro.duracaoMinutos : 0;
    for (const pid of profissionalIds) {
      bucket[pid] = valor;
    }
    await delay(undefined);
  },

  async criarFormacao(input: FormacaoContinuadaInput): Promise<FormacaoContinuada> {
    const clean = sanitizeFormacaoInput(input);
    const created: FormacaoContinuada = {
      id: uid('form'),
      ...clean,
    };
    state.formacoes.push(created);
    state.vinculos[created.id] = [];
    state.certificadosAtivos[created.id] = [];
    state.marks[created.id] = {};
    return delay({ ...created });
  },

  async editarFormacao(
    formacaoId: string,
    input: FormacaoContinuadaInput,
  ): Promise<FormacaoContinuada> {
    const current = getFormacaoOrThrow(formacaoId);
    const clean = sanitizeFormacaoInput(input);
    Object.assign(current, clean);
    return delay({ ...current });
  },

  async criarEncontro(
    formacaoId: string,
    input: EncontroFormacaoInput,
  ): Promise<EncontroFormacao> {
    getFormacaoOrThrow(formacaoId);
    const clean = sanitizeEncontroInput(input);
    const created: EncontroFormacao = {
      id: uid('enc'),
      formacaoId,
      ...clean,
    };
    state.encontros.push(created);
    return delay({ ...created });
  },

  async editarEncontro(
    encontroId: string,
    input: EncontroFormacaoInput,
  ): Promise<EncontroFormacao> {
    const current = getEncontroOrThrow(encontroId);
    const clean = sanitizeEncontroInput(input);
    const maxReg = maxMinutosRegistrados(current.formacaoId, current.id);
    if (clean.duracaoMinutos < maxReg) {
      throw new FormacaoContinuadaMockError(
        `Há presença registrada com ${maxReg} minutos. Informe uma duração igual ou maior.`,
      );
    }
    Object.assign(current, clean);
    return delay({ ...current });
  },

  async excluirEncontro(encontroId: string): Promise<void> {
    const current = getEncontroOrThrow(encontroId);
    if (encontroTemMarcacoes(current.formacaoId, current.id)) {
      throw new FormacaoContinuadaMockError(
        'Este encontro possui chamada. Limpe as marcações antes de excluir.',
      );
    }
    state.encontros = state.encontros.filter((e) => e.id !== encontroId);
    if (state.marks[current.formacaoId]) {
      delete state.marks[current.formacaoId][encontroId];
    }
    await delay(undefined);
  },
};
