import { lazy } from 'react';
import { Medal } from 'lucide-react';
import { DualReportEvalCartaoTabs } from '@/pages/reports/DualReportEvalCartaoTabs';

const RankingGeral = lazy(() => import('@/pages/reports/RankingGeral'));

export default function RelatoriosRankingGeralHub() {
  return (
    <DualReportEvalCartaoTabs
      defaultTab="avaliacao"
      title="Ranking Geral"
      titleIcon={Medal}
      description="Listagem consolidada de alunos, sem separação por série ou turma, em avaliações online ou cartões-resposta."
      avaliacao={<RankingGeral flow="digital" hidePageHeading />}
      cartao={<RankingGeral flow="cartao" hidePageHeading />}
    />
  );
}
