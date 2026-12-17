import { lazy } from 'react';
import { Users2 } from 'lucide-react';
import { DualReportEvalCartaoTabs } from '@/pages/reports/DualReportEvalCartaoTabs';

const RelatorioTurma = lazy(() => import('@/pages/reports/RelatorioTurma'));

export default function RelatoriosRelatorioTurmaHub() {
  return (
    <DualReportEvalCartaoTabs
      defaultTab="avaliacao"
      title="Relatório por turma"
      titleIcon={Users2}
      description="Médias e proficiência por turma, agrupadas por escola, em avaliações online ou cartões resposta. Avaliações separadas de 1º e 2º ano (LP/MAT) são reunidas na mesma linha."
      avaliacao={<RelatorioTurma flow="digital" hidePageHeading />}
      cartao={<RelatorioTurma flow="cartao" hidePageHeading />}
    />
  );
}
