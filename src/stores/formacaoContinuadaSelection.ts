import { create } from 'zustand';

const STORAGE_KEY = 'afirmeplay.formacaoContinuada.selection';

type SelectionState = {
  formacaoId: string | null;
  encontroId: string | null;
  /** Incrementado ao criar/editar/excluir formações para recarregar seletores. */
  formationsVersion: number;
  setFormacaoId: (id: string | null) => void;
  setEncontroId: (id: string | null) => void;
  bumpFormationsVersion: () => void;
};

function readStored(): Pick<SelectionState, 'formacaoId' | 'encontroId'> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { formacaoId: null, encontroId: null };
    const parsed = JSON.parse(raw) as { formacaoId?: string | null; encontroId?: string | null };
    return {
      formacaoId: parsed.formacaoId ?? null,
      encontroId: parsed.encontroId ?? null,
    };
  } catch {
    return { formacaoId: null, encontroId: null };
  }
}

function persist(formacaoId: string | null, encontroId: string | null) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ formacaoId, encontroId }));
  } catch {
    // ignore quota / private mode
  }
}

const initial = readStored();

export const useFormacaoContinuadaSelection = create<SelectionState>((set, get) => ({
  formacaoId: initial.formacaoId,
  encontroId: initial.encontroId,
  formationsVersion: 0,
  setFormacaoId: (id) => {
    const prev = get().formacaoId;
    const encontroId = prev === id ? get().encontroId : null;
    persist(id, encontroId);
    set({ formacaoId: id, encontroId });
  },
  setEncontroId: (id) => {
    const formacaoId = get().formacaoId;
    persist(formacaoId, id);
    set({ encontroId: id });
  },
  bumpFormationsVersion: () => {
    set((s) => ({ formationsVersion: s.formationsVersion + 1 }));
  },
}));
