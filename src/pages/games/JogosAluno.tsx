import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { EntrarNaSala } from '@/components/games/EntrarNaSala';
import { QuadroJogo } from '@/components/games/QuadroJogo';
import { useAuth } from '@/context/authContext';
import { codigoDaSala } from '@/lib/linkDaSala';
import { enderecoDaSala, ponteDaSala } from '@/lib/ponteDaSala';
import { mensagemDeErro } from '@/services/aoVivoApi';
import { entrarNaSala, pedidoIndividual, type AcessoSala } from '@/services/jogosApi';

export default function JogosAluno() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const doLink = codigoDaSala(params.get('sala') ?? '');
  const [sala, setSala] = useState<AcessoSala | null>(null);
  const [aberto, setAberto] = useState(false);
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState('');
  const tentado = useRef('');
  const aluno = user.role === 'aluno';

  const entrar = useCallback(
    async (codigo: string) => {
      tentado.current = codigo;
      setAberto(true);
      setEntrando(true);
      setErro('');
      try {
        setSala(await entrarNaSala(codigo));
        setAberto(false);
        // O código fica no endereço: atualizar a página devolve o aluno ao mesmo lugar.
        setParams({ sala: codigo }, { replace: true });
      } catch (e) {
        setErro(await mensagemDeErro(e, 'Não foi possível entrar. Verifique a internet e tente de novo.'));
      } finally {
        setEntrando(false);
      }
    },
    [setParams]
  );

  useEffect(() => {
    if (aluno && doLink && tentado.current !== doLink) entrar(doLink);
  }, [aluno, doLink, entrar]);

  const ponte = useMemo(() => sala && ponteDaSala('aluno', sala, () => entrarNaSala(sala.codigo)), [sala]);

  if (!aluno) return <Navigate to="/app/jogos" replace />;

  if (sala && ponte) {
    return (
      <QuadroJogo
        key={sala.codigo}
        pagina="sala"
        titulo="Desafio ao Vivo"
        dados={{ papel: 'aluno', codigo: sala.codigo, url: enderecoDaSala() }}
        ponte={ponte}
        aoDesistir={() => setSala(null)}
        aoPedir={async (tipo, dados) => {
          if (tipo === 'reentrar') return ponte.renovar();
          if (tipo !== 'sair') throw new Error('Pedido desconhecido.');
          const { motivo } = (dados ?? {}) as { motivo?: string };
          if (motivo) toast.info(motivo);
          setSala(null);
          setParams({}, { replace: true });
        }}
      />
    );
  }

  return (
    <>
      <QuadroJogo
        pagina="catalogo"
        titulo="Jogos"
        dados={{ sistema: true, modo: 'aluno', aluno: user.name?.trim().split(/\s+/)[0] ?? '', questoes: [], nome: 'AfirmePlay', key: 'aluno' }}
        aoDesistir={() => navigate('/aluno')}
        aoPedir={async (tipo, dados) => {
          if (tipo === 'sala') {
            setErro('');
            setAberto(true);
          } else return pedidoIndividual(tipo, dados);
        }}
      />
      <EntrarNaSala aberto={aberto} codigoInicial={doLink} entrando={entrando} erro={erro} entrar={entrar} fechar={() => setAberto(false)} />
    </>
  );
}
