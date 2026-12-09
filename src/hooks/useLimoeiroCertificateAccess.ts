import { useEffect, useState } from 'react';
import { useAuth } from '@/context/authContext';
import { usePlanContextOptional } from '@/context/PlanContext';
import { api } from '@/lib/api';
import { getStoredReferenceCityId } from '@/lib/planReferenceStorage';
import { getSubdomainFromHost } from '@/utils/subdomain';
import { isLimoeiroDeAnadiaCity } from '@/components/certificates/formation/semedLimoeiroDesign';

interface KnownCity {
  id?: string | null;
  name?: string | null;
  state?: string | null;
  enabled?: boolean;
}

interface CityRecord {
  id?: string;
  name?: string;
  nome?: string;
  state?: string;
  uf?: string;
  slug?: string;
}

function readCityList(data: unknown): CityRecord[] {
  if (Array.isArray(data)) return data as CityRecord[];
  if (data && typeof data === 'object' && Array.isArray((data as { cities?: unknown }).cities)) {
    return (data as { cities: CityRecord[] }).cities;
  }
  return [];
}

function matchesCity(city?: CityRecord | null, slug?: string | null): boolean {
  if (!city && !slug) return false;
  return isLimoeiroDeAnadiaCity({
    name: city?.name || city?.nome,
    state: city?.state || city?.uf,
    slug: city?.slug || slug,
  });
}

/**
 * Libera o modelo temporário da SEMED quando a sessão é de Limoeiro de Anadia.
 * Olha hierarquia, slug do login, subdomínio e município de referência do admin.
 */
export function useLimoeiroCertificateAccess(known?: KnownCity) {
  const { user } = useAuth();
  const plan = usePlanContextOptional();
  const enabled = known?.enabled !== false;
  const subdomain = typeof window !== 'undefined' ? getSubdomainFromHost() : '';

  const immediate =
    enabled &&
    (isLimoeiroDeAnadiaCity({ name: known?.name, state: known?.state, slug: subdomain }) ||
      isLimoeiroDeAnadiaCity({ slug: user.city_slug, state: known?.state }) ||
      matchesCity(plan?.referenceCity, subdomain));

  const [allowed, setAllowed] = useState(immediate);
  const [ready, setReady] = useState(immediate);

  useEffect(() => {
    if (!enabled) {
      setAllowed(false);
      setReady(false);
      return;
    }
    if (immediate) {
      setAllowed(true);
      setReady(true);
      return;
    }

    const cityId =
      known?.id ||
      user.city_id ||
      user.tenant_id ||
      plan?.referenceCityId ||
      getStoredReferenceCityId() ||
      '';

    let cancelled = false;
    setReady(false);

    const finish = (value: boolean) => {
      if (cancelled) return;
      setAllowed(value);
      setReady(true);
    };

    const load = async () => {
      try {
        if (cityId) {
          const response = await api.get<CityRecord>(`/city/${cityId}`, { meta: { cityId } });
          finish(matchesCity(response.data, user.city_slug || subdomain));
          return;
        }

        const response = await api.get('/city/');
        const cities = readCityList(response.data);
        const bySlug = subdomain
          ? cities.find((city) => (city.slug || '').toLowerCase() === subdomain)
          : undefined;
        if (bySlug) {
          finish(matchesCity(bySlug, subdomain));
          return;
        }
        if (user.role !== 'admin' && cities.length === 1) {
          finish(matchesCity(cities[0], user.city_slug));
          return;
        }
        finish(false);
      } catch {
        finish(isLimoeiroDeAnadiaCity({ slug: user.city_slug || subdomain }));
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    immediate,
    known?.id,
    known?.name,
    known?.state,
    plan?.referenceCity?.name,
    plan?.referenceCity?.slug,
    plan?.referenceCity?.state,
    plan?.referenceCityId,
    subdomain,
    user.city_id,
    user.city_slug,
    user.role,
    user.tenant_id,
  ]);

  return { allowed: immediate || allowed, ready: immediate || ready };
}
