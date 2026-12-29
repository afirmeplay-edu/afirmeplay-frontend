const CHAVE = 'afirme:link-sala';
const ROTA = '/aluno/jogos';

export const linkDaSala = (codigo: string) => `${window.location.origin}${ROTA}?sala=${codigo}`;

/** Aceita o código digitado ou o endereço lido do QR Code. */
export function codigoDaSala(texto: string): string {
  const limpo = texto.replace(/\s/g, '');
  return /^\d{6}$/.test(limpo) ? limpo : limpo.match(/[?&]sala=(\d{6})(?!\d)/)?.[1] ?? '';
}

/** Quem abre o QR Code sem estar logado volta para a sala depois do login. */
export function guardarLinkDaSala() {
  const codigo = window.location.pathname === ROTA ? codigoDaSala(window.location.search) : '';
  if (codigo) sessionStorage.setItem(CHAVE, codigo);
}

export function rotaDaSalaGuardada(): string {
  const codigo = codigoDaSala(sessionStorage.getItem(CHAVE) ?? '');
  return codigo ? `${ROTA}?sala=${codigo}` : '';
}

export const esquecerLinkDaSala = () => sessionStorage.removeItem(CHAVE);
