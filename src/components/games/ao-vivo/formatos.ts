import type { AoVivoPartida } from '@/services/aoVivoApi';

export const nomeDaSituacao: Record<AoVivoPartida['situacao'], string> = {
  em_andamento: 'Em andamento',
  interrompida: 'Encerrada antes do fim',
  finalizada: 'Finalizada',
};

export const dataDaPartida = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
