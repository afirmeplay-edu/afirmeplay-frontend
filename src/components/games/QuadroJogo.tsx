import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import catalogo from '@/assets/jogos/jogos.txt?url';
import sala from '@/assets/jogos/sala.txt?url';
import type { LayoutContexto } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { useGlobalThemeStyles } from '@/hooks/useGlobalThemeStyles';
import type { PonteDaSala } from '@/lib/ponteDaSala';
import { mensagemDeErro } from '@/services/aoVivoApi';

const PAGINAS = { catalogo, sala };

const CORES = [
  'background', 'foreground', 'card', 'border', 'secondary', 'muted-foreground',
  'accent', 'primary', 'primary-foreground',
];

/** Tema em uso no AfirmePlay. As cores escolhidas pelo usuário valem sobre as do CSS. */
function lerTema(escolhidas: Record<string, string>) {
  const raiz = document.documentElement;
  const css = getComputedStyle(raiz);
  return {
    escuro: raiz.classList.contains('dark'),
    cores: Object.fromEntries(
      CORES.map((c) => [c, `hsl(${(escolhidas[`--${c}`] ?? css.getPropertyValue(`--${c}`)).trim()})`])
    ),
  };
}

interface Props {
  pagina: keyof typeof PAGINAS;
  titulo: string;
  /** Lido só na abertura. Para recomeçar com outros dados, troque a `key`. */
  dados: Record<string, unknown>;
  /** Responde aos pedidos da página. O que for lançado aqui volta para ela como erro. */
  aoPedir: (tipo: string, dados: unknown) => Promise<unknown>;
  aoDesistir: () => void;
  /** Chamadas da sala online, feitas aqui fora. */
  ponte?: PonteDaSala;
}

/**
 * Abre uma página dos jogos (pasta jogos/) em um iframe sem acesso ao login do AfirmePlay.
 * O que depende da conta é pedido por mensagem e feito aqui fora.
 * Ocupa a área de conteúdo do Layout; o menu continua visível ao lado.
 */
export function QuadroJogo({ pagina, titulo, dados, aoPedir, aoDesistir, ponte }: Props) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const iniciais = useRef(dados);
  const responder = useRef(aoPedir);
  responder.current = aoPedir;
  const navigate = useNavigate();
  const { ocuparTela } = useOutletContext<LayoutContexto>();
  // Partida em andamento ou relatório não baixado: o jogo avisa quando há algo a perder.
  const pendente = useRef(false);
  const destino = useRef('');

  // O iframe não enxerga o CSS daqui: o tema vai na abertura e a cada troca, sem recarregar o jogo.
  const tema = JSON.stringify(lerTema(useGlobalThemeStyles()));
  const temaAtual = useRef(tema);
  temaAtual.current = tema;
  const enviarTema = () =>
    quadro.current?.contentWindow?.postMessage({ tema: JSON.parse(temaAtual.current) }, '*');
  useEffect(enviarTema, [tema]);

  const modelo = useQuery({
    queryKey: ['jogos', 'pagina', PAGINAS[pagina]],
    queryFn: async () => {
      const r = await fetch(PAGINAS[pagina]);
      const texto = r.ok ? await r.text() : '';
      if (!texto.includes('@@data@@')) throw new Error('A página do jogo não foi encontrada.');
      return texto;
    },
    staleTime: Infinity,
    retry: 1,
  });
  const html = useMemo(
    () =>
      modelo.data?.replace('@@data@@', () =>
        JSON.stringify({ ...iniciais.current, tema: JSON.parse(temaAtual.current) }).replaceAll('<', '\\u003c')
      ),
    [modelo.data]
  );

  useLayoutEffect(() => {
    if (!ponte) return;
    const ouvir = (ev: MessageEvent) => {
      const origem = quadro.current?.contentWindow;
      if (origem && ev.source === origem && typeof ev.data?.sala === 'number') {
        ponte.chamar(ev.data, (m) => origem.postMessage(m, '*'));
      }
    };
    window.addEventListener('message', ouvir);
    return () => {
      window.removeEventListener('message', ouvir);
      ponte.fechar();
    };
  }, [ponte]);

  useEffect(() => {
    const ouvir = async (ev: MessageEvent) => {
      const origem = quadro.current?.contentWindow;
      if (!origem || ev.source !== origem || typeof ev.data?.pedido !== 'number') return;
      const { pedido, tipo, dados: corpo } = ev.data;
      if (tipo === 'pendente') {
        pendente.current = corpo === true;
        return;
      }
      if (tipo === 'abrir') {
        if (destino.current) navigate(destino.current);
        return;
      }
      let resposta: Record<string, unknown>;
      try {
        resposta = { resposta: pedido, dados: await responder.current(tipo, corpo) };
      } catch (erro) {
        const { status, response } = erro as { status?: number; response?: { status?: number } };
        resposta = {
          resposta: pedido,
          erro: await mensagemDeErro(erro, 'Não foi possível conectar. Verifique a internet e tente de novo.'),
          status: response?.status ?? status,
        };
      }
      // O iframe isolado não tem origem própria, por isso o destino é '*'.
      origem.postMessage(resposta, '*');
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, [navigate]);

  // Um clique no menu durante a partida passa antes pela pergunta do jogo.
  useEffect(() => {
    const aoClicar = (ev: MouseEvent) => {
      if (!pendente.current || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      const link = (ev.target as Element).closest<HTMLAnchorElement>('a[href]');
      if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
      // Sem stopPropagation: o menu do celular ainda precisa fechar.
      ev.preventDefault();
      if (link.pathname === window.location.pathname) return;
      destino.current = link.pathname + link.search;
      quadro.current?.contentWindow?.postMessage({ abrir: true }, '*');
    };
    document.addEventListener('click', aoClicar, true);
    return () => document.removeEventListener('click', aoClicar, true);
  }, []);

  // Só o jogo rola. Sem isto, a barra de rolagem da página apareceria ao lado da dele.
  useEffect(() => {
    ocuparTela(true);
    const { style } = document.documentElement;
    const antes = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = antes;
      ocuparTela(false);
    };
  }, [ocuparTela]);

  return (
    <div className="absolute inset-x-0 bottom-0 top-16 z-10 bg-background md:top-0">
      {html ? (
        <iframe
          ref={quadro}
          title={titulo}
          srcDoc={html}
          onLoad={enviarTema}
          sandbox="allow-scripts allow-downloads allow-modals"
          allow="fullscreen *; autoplay *"
          className="h-full w-full border-0"
        />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center" role="status">
          {modelo.isError ? (
            <>
              <p className="font-medium">Não foi possível abrir os jogos. Verifique a internet.</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={aoDesistir}>Voltar</Button>
                <Button onClick={() => modelo.refetch()}>Tentar de novo</Button>
              </div>
            </>
          ) : (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden />
              <p className="text-sm text-muted-foreground">Abrindo os jogos…</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
