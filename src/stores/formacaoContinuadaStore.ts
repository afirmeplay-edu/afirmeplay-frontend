import { create } from 'zustand';
import type { EncontroFormValues, Formacao, FormacaoEncontro, FormacaoFormValues } from '@/types/formacao-continuada';
import { DEFAULT_SECRETARIO_CARGO } from '@/types/formacao-continuada';

const STORAGE_PREFIX = 'afirmeplay:formacao-continuada:';

function storageKey(cityId: string | null): string {
  return `${STORAGE_PREFIX}${cityId || 'sem-municipio'}`;
}

function uid(): string {
  return crypto.randomUUID();
}

function loadFormacoes(cityId: string | null): Formacao[] {
  try {
    const raw = localStorage.getItem(storageKey(cityId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Formacao[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFormacoes(cityId: string | null, formacoes: Formacao[]): void {
  try {
    localStorage.setItem(storageKey(cityId), JSON.stringify(formacoes));
  } catch {
    // ignore quota / private mode
  }
}

interface FormacaoContinuadaState {
  cityId: string | null;
  formacoes: Formacao[];
  /** Troca o tenant do estado local e recarrega dados isolados. */
  setCityContext: (cityId: string | null) => void;
  clear: () => void;
  list: () => Formacao[];
  getById: (id: string) => Formacao | undefined;
  create: (
    values: FormacaoFormValues,
    municipio: { id: string | null; label: string }
  ) => Formacao;
  update: (id: string, values: FormacaoFormValues) => Formacao | undefined;
  remove: (id: string) => void;
  addEncontro: (formacaoId: string, values: EncontroFormValues) => FormacaoEncontro | undefined;
  updateEncontro: (
    formacaoId: string,
    encontroId: string,
    values: EncontroFormValues
  ) => FormacaoEncontro | undefined;
  removeEncontro: (formacaoId: string, encontroId: string) => { ok: boolean; reason?: string };
  /** Atualiza o indicador de chamada do encontro (usado pelos Cards 3.1/3.2). */
  setEncontroTemChamada: (formacaoId: string, encontroId: string, temChamada: boolean) => void;
}

function persist(get: () => FormacaoContinuadaState, formacoes: Formacao[]) {
  saveFormacoes(get().cityId, formacoes);
}

export const useFormacaoContinuadaStore = create<FormacaoContinuadaState>((set, get) => ({
  cityId: null,
  formacoes: [],

  setCityContext: (cityId) => {
    const current = get().cityId;
    if (current === cityId && get().formacoes.length >= 0 && current !== null) {
      // Recarrega sempre ao setar contexto explícito (ex.: mount da página).
    }
    set({ cityId, formacoes: loadFormacoes(cityId) });
  },

  clear: () => {
    const { cityId } = get();
    try {
      localStorage.removeItem(storageKey(cityId));
    } catch {
      // ignore
    }
    set({ formacoes: [] });
  },

  list: () => get().formacoes,

  getById: (id) => get().formacoes.find((f) => f.id === id),

  create: (values, municipio) => {
    const now = new Date().toISOString();
    const id = uid();
    const encontros: FormacaoEncontro[] = [];
    const data = values.primeiroEncontroData?.trim();
    if (data) {
      const horas = Number(values.primeiroEncontroHoras ?? 0);
      const minutos = Number(values.primeiroEncontroMinutos ?? 0);
      encontros.push({
        id: uid(),
        formacaoId: id,
        data,
        tematica: values.titulo.trim(),
        duracaoMinutos: horas * 60 + minutos,
        temChamada: false,
      });
    }

    const formacao: Formacao = {
      id,
      titulo: values.titulo.trim(),
      instituicao: values.instituicao.trim(),
      municipioId: municipio.id,
      municipioLabel: municipio.label,
      frequenciaMinima: Number(values.frequenciaMinima),
      secretarioNome: (values.secretarioNome || '').trim(),
      secretarioCargo: (values.secretarioCargo || DEFAULT_SECRETARIO_CARGO).trim(),
      formador: (values.formador || '').trim(),
      publicoAlvo: (values.publicoAlvo || '').trim(),
      encontros,
      createdAt: now,
      updatedAt: now,
    };

    const formacoes = [formacao, ...get().formacoes];
    set({ formacoes });
    persist(get, formacoes);
    return formacao;
  },

  update: (id, values) => {
    const formacoes = get().formacoes.map((f) => {
      if (f.id !== id) return f;
      return {
        ...f,
        titulo: values.titulo.trim(),
        instituicao: values.instituicao.trim(),
        frequenciaMinima: Number(values.frequenciaMinima),
        secretarioNome: (values.secretarioNome || '').trim(),
        secretarioCargo: (values.secretarioCargo || DEFAULT_SECRETARIO_CARGO).trim(),
        formador: (values.formador || '').trim(),
        publicoAlvo: (values.publicoAlvo || '').trim(),
        updatedAt: new Date().toISOString(),
      };
    });
    const updated = formacoes.find((f) => f.id === id);
    set({ formacoes });
    persist(get, formacoes);
    return updated;
  },

  remove: (id) => {
    const formacoes = get().formacoes.filter((f) => f.id !== id);
    set({ formacoes });
    persist(get, formacoes);
  },

  addEncontro: (formacaoId, values) => {
    let created: FormacaoEncontro | undefined;
    const formacoes = get().formacoes.map((f) => {
      if (f.id !== formacaoId) return f;
      const encontro: FormacaoEncontro = {
        id: uid(),
        formacaoId,
        data: values.data,
        tematica: values.tematica.trim(),
        duracaoMinutos: Number(values.horas) * 60 + Number(values.minutos),
        temChamada: false,
      };
      created = encontro;
      return {
        ...f,
        encontros: [...f.encontros, encontro],
        updatedAt: new Date().toISOString(),
      };
    });
    set({ formacoes });
    persist(get, formacoes);
    return created;
  },

  updateEncontro: (formacaoId, encontroId, values) => {
    let updated: FormacaoEncontro | undefined;
    const formacoes = get().formacoes.map((f) => {
      if (f.id !== formacaoId) return f;
      const encontros = f.encontros.map((e) => {
        if (e.id !== encontroId) return e;
        updated = {
          ...e,
          data: values.data,
          tematica: values.tematica.trim(),
          duracaoMinutos: Number(values.horas) * 60 + Number(values.minutos),
        };
        return updated;
      });
      return { ...f, encontros, updatedAt: new Date().toISOString() };
    });
    set({ formacoes });
    persist(get, formacoes);
    return updated;
  },

  removeEncontro: (formacaoId, encontroId) => {
    const formacao = get().formacoes.find((f) => f.id === formacaoId);
    const encontro = formacao?.encontros.find((e) => e.id === encontroId);
    if (!encontro) return { ok: false, reason: 'Encontro não encontrado.' };
    if (encontro.temChamada) {
      return {
        ok: false,
        reason: 'Este encontro possui chamada. Limpe as marcações antes de excluir.',
      };
    }
    const formacoes = get().formacoes.map((f) => {
      if (f.id !== formacaoId) return f;
      return {
        ...f,
        encontros: f.encontros.filter((e) => e.id !== encontroId),
        updatedAt: new Date().toISOString(),
      };
    });
    set({ formacoes });
    persist(get, formacoes);
    return { ok: true };
  },

  setEncontroTemChamada: (formacaoId, encontroId, temChamada) => {
    let changed = false;
    const formacoes = get().formacoes.map((f) => {
      if (f.id !== formacaoId) return f;
      const encontros = f.encontros.map((e) => {
        if (e.id !== encontroId || e.temChamada === temChamada) return e;
        changed = true;
        return { ...e, temChamada };
      });
      if (!changed) return f;
      return { ...f, encontros, updatedAt: new Date().toISOString() };
    });
    if (!changed) return;
    set({ formacoes });
    persist(get, formacoes);
  },
}));
