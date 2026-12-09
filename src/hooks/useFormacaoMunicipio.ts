import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/authContext';
import { usePlanContext } from '@/context/PlanContext';
import { getUserHierarchyContext } from '@/utils/userHierarchy';
import { api } from '@/lib/api';

export type FormacaoMunicipioInfo = {
  id: string | null;
  label: string;
  loading: boolean;
};

/**
 * Obtém o município do usuário logado (somente leitura).
 * Admin: cidade de referência do plano.
 * Demais: hierarquia / city_id do usuário.
 */
export function useFormacaoMunicipio(): FormacaoMunicipioInfo {
  const { user } = useAuth();
  const { referenceCityId, referenceCity } = usePlanContext();
  const [hierarchyLabel, setHierarchyLabel] = useState<string>('');
  const [hierarchyId, setHierarchyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        if (!user?.id || !user.role) {
          if (!cancelled) {
            setHierarchyId(null);
            setHierarchyLabel('');
          }
          return;
        }

        if (user.role === 'admin') {
          const id = referenceCityId || null;
          if (!cancelled) setHierarchyId(id);
          if (referenceCity?.name) {
            const uf = referenceCity.state ? ` / ${referenceCity.state}` : '';
            if (!cancelled) setHierarchyLabel(`${referenceCity.name}${uf}`);
          } else if (id) {
            try {
              const { data } = await api.get<{ name?: string; state?: string }>(`/city/${id}`);
              if (!cancelled) {
                setHierarchyLabel(
                  data?.name ? `${data.name}${data.state ? ` / ${data.state}` : ''}` : 'Município de referência'
                );
              }
            } catch {
              if (!cancelled) setHierarchyLabel('Município de referência');
            }
          } else if (!cancelled) {
            setHierarchyLabel('Selecione a cidade de referência no painel');
          }
          return;
        }

        const ctx = await getUserHierarchyContext(user.id, user.role);
        if (cancelled) return;
        if (ctx.municipality) {
          setHierarchyId(ctx.municipality.id);
          setHierarchyLabel(
            `${ctx.municipality.name}${ctx.municipality.state ? ` / ${ctx.municipality.state}` : ''}`
          );
          return;
        }

        const cityId = user.city_id || user.tenant_id || null;
        setHierarchyId(cityId);
        if (cityId) {
          try {
            const { data } = await api.get<{ name?: string; state?: string }>(`/city/${cityId}`);
            if (!cancelled) {
              setHierarchyLabel(
                data?.name ? `${data.name}${data.state ? ` / ${data.state}` : ''}` : 'Seu município'
              );
            }
          } catch {
            if (!cancelled) setHierarchyLabel('Seu município');
          }
        } else {
          setHierarchyLabel('Seu município');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, user?.city_id, user?.tenant_id, referenceCityId, referenceCity?.name, referenceCity?.state]);

  return useMemo(
    () => ({
      id: hierarchyId,
      label: hierarchyLabel || 'Seu município',
      loading,
    }),
    [hierarchyId, hierarchyLabel, loading]
  );
}
