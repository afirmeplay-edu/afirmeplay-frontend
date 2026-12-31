import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { QuadroJogo } from '@/components/games/QuadroJogo';
import { linkDaSala } from '@/lib/linkDaSala';
import { enderecoDaSala, ponteDaSala } from '@/lib/ponteDaSala';
import { salaAberta, type AcessoSala } from '@/services/jogosApi';

export function SalaDoProfessor({ sala, aoSair }: { sala: AcessoSala; aoSair: () => void }) {
  const navigate = useNavigate();
  const [qr, setQr] = useState<string | null>(null);
  const ponte = useMemo(
    () =>
      ponteDaSala('professor', sala, async () => {
        const atual = await salaAberta();
        if (atual?.codigo !== sala.codigo) throw Object.assign(new Error('Esta sala foi encerrada.'), { status: 404 });
        return atual;
      }),
    [sala]
  );

  useEffect(() => {
    let ativo = true;
    QRCode.toDataURL(linkDaSala(sala.codigo), { width: 640, margin: 2 })
      .catch(() => '')
      .then((imagem) => ativo && setQr(imagem));
    return () => {
      ativo = false;
    };
  }, [sala.codigo]);

  if (qr === null) return null;
  return (
    <QuadroJogo
      pagina="sala"
      titulo="Desafio ao Vivo"
      dados={{
        papel: 'professor',
        codigo: sala.codigo,
        url: enderecoDaSala(),
        site: window.location.host,
        qr,
      }}
      ponte={ponte}
      aoDesistir={() => navigate('/app/jogos')}
      aoPedir={async (tipo, dados) => {
        if (tipo === 'reentrar') return ponte.renovar();
        if (tipo !== 'sair') throw new Error('Pedido desconhecido.');
        const { destino, motivo } = (dados ?? {}) as { destino?: string; motivo?: string };
        if (motivo) toast.info(motivo);
        aoSair();
        if (destino === 'jogos') navigate('/app/jogos');
      }}
    />
  );
}
