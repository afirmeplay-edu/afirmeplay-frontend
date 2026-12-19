import { useCallback, useEffect, useState } from "react";
import { fallbackSkillMatrizes, fetchSkillMatrizes, type SkillMatrizOption } from "@/lib/skillMatriz";

export function useSkillMatrizes() {
  const [matrizes, setMatrizes] = useState<SkillMatrizOption[]>([]);
  const [loading, setLoading] = useState(true);

  const reloadMatrizes = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchSkillMatrizes();
      setMatrizes(list.length > 0 ? list : fallbackSkillMatrizes());
    } catch (error) {
      console.error("Erro ao carregar matrizes:", error);
      setMatrizes(fallbackSkillMatrizes());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadMatrizes();
  }, [reloadMatrizes]);

  return { matrizes, loadingMatrizes: loading, reloadMatrizes };
}
