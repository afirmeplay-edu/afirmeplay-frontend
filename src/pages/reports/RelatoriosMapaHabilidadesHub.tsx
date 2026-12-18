import { lazy } from 'react';
import { Thermometer } from 'lucide-react';
import { DualReportEvalCartaoTabs } from '@/pages/reports/DualReportEvalCartaoTabs';

const SkillsHeatMapPage = lazy(() => import('@/pages/evaluations/SkillsHeatMapPage'));

export default function RelatoriosMapaHabilidadesHub() {
  return (
    <DualReportEvalCartaoTabs
      defaultTab="avaliacao"
      title="Mapa de habilidades"
      titleIcon={Thermometer}
      description="Desempenho por habilidade em faixas de acertos; clique em uma habilidade para ver detalhes e listas de acertos e erros (apenas participantes), em avaliações online ou cartões-resposta."
      avaliacao={<SkillsHeatMapPage flow="digital" hidePageHeading />}
      cartao={<SkillsHeatMapPage flow="cartao" hidePageHeading />}
    />
  );
}
