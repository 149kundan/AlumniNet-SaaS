import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicTenantDto } from '@alumninet/shared';
import { apiRequest, getTenantSlug, setTenantSlug } from '@/shared/api/httpClient';

interface TenantContextValue {
  tenant: PublicTenantDto | null;
  tenantSlug: string;
  isLoading: boolean;
  error: string | null;
  switchTenant: (slug: string) => void;
}

const TenantContext = createContext<TenantContextValue | undefined>(undefined);

export function TenantProvider({ children }: { children: ReactNode }) {
  const [slug, setSlugState] = useState<string>(getTenantSlug());
  const [tenant, setTenant] = useState<PublicTenantDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    apiRequest<PublicTenantDto>('/tenants/public/resolve', { skipAuthRefresh: true })
      .then((data) => {
        if (!active) return;
        setTenant(data);
        document.documentElement.style.setProperty('--tenant-primary', data.branding.primaryColor);
        document.documentElement.style.setProperty('--tenant-accent', data.branding.accentColor);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setTenant(null);
        setError(err instanceof Error ? err.message : 'Unable to resolve institution');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const switchTenant = (nextSlug: string) => {
    const normalized = nextSlug.trim().toLowerCase();
    setTenantSlug(normalized);
    setSlugState(normalized);
  };

  return (
    <TenantContext.Provider value={{ tenant, tenantSlug: slug, isLoading, error, switchTenant }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used inside TenantProvider');
  return ctx;
}
