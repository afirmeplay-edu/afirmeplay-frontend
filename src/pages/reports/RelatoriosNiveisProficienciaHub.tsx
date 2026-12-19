import { lazy } from 'react';
import { GraduationCap } from 'lucide-react';
import { DualReportEvalCartaoTabs } from '@/pages/reports/DualReportEvalCartaoTabs';

const NiveisProficienciaPage = lazy(
  () => import('@/pages/reports/niveis-proficiencia/NiveisProficienciaPage')
);

export default function RelatoriosNiveisProficienciaHub() {
  return (
    <DualReportEvalCartaoTabs
      defaultTab="avaliacao"
      title="Níveis de Proficiência"
      titleIcon={GraduationCap}
      description="Distribuição de alunos por níveis de aprendizagem e proficiência, com recorte por escola, série e turma, em avaliações online ou cartões-resposta."
      avaliacao={<NiveisProficienciaPage flow="digital" hidePageHeading />}
      cartao={<NiveisProficienciaPage flow="cartao" hidePageHeading />}
    />
  );
}
