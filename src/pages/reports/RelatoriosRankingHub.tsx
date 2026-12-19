import { lazy } from 'react';
import { Trophy } from 'lucide-react';
import { DualReportEvalCartaoTabs } from '@/pages/reports/DualReportEvalCartaoTabs';

const RankingHub = lazy(() => import('@/pages/reports/RankingHub'));

export default function RelatoriosRankingHub() {
  return (
    <DualReportEvalCartaoTabs
      defaultTab="avaliacao"
      title="Relatório de ranking"
      titleIcon={Trophy}
      description="Visão geral, escola/turma e ranking de professores com os mesmos filtros, em avaliações online ou cartões-resposta."
      avaliacao={<RankingHub flow="digital" hidePageHeading />}
      cartao={<RankingHub flow="cartao" hidePageHeading />}
    />
  );
}
