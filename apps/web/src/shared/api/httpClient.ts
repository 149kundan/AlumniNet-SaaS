import type { ApiResponse, AuthSessionResponseDto } from '@alumninet/shared';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

export class HttpClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'HttpClientError';
    this.status = status;
    this.code = code;
  }
}
const TENANT_STORAGE_KEY = 'alumninet_tenant_slug';

function getInitialTenantSlug(): string {
  const fromQuery = new URLSearchParams(window.location.search).get('tenant');
  if (fromQuery && fromQuery.trim()) {
    const normalized = fromQuery.trim().toLowerCase();
    try {
      window.sessionStorage.setItem(TENANT_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors in restricted contexts
    }
    return normalized;
  }

  try {
    const fromStorage = window.sessionStorage.getItem(TENANT_STORAGE_KEY);
    if (fromStorage && fromStorage.trim()) {
      return fromStorage.trim().toLowerCase();
    }
  } catch {
    // Ignore storage errors
  }

  return import.meta.env.VITE_DEFAULT_TENANT_SLUG ?? 'demo-university';
}

let inMemoryAccessToken: string | null = null;
let currentTenantSlug: string = getInitialTenantSlug();

let inflightRefresh: Promise<string | null> | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setTenantSlug(slug: string): void {
  currentTenantSlug = slug.trim().toLowerCase();
  try {
    window.sessionStorage.setItem(TENANT_STORAGE_KEY, currentTenantSlug);
  } catch {
    // Ignore storage errors
  }
}

export function getTenantSlug(): string {
  return currentTenantSlug;
}

async function refreshAccessTokenOnce(): Promise<string | null> {
  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: {
            'X-Tenant-Slug': currentTenantSlug,
          },
          credentials: 'include',
        });
        if (!res.ok) {
          inMemoryAccessToken = null;
          return null;
        }
        const json = (await res.json()) as ApiResponse<AuthSessionResponseDto>;
        if (!json.success) {
          inMemoryAccessToken = null;
          return null;
        }
        inMemoryAccessToken = json.data.accessToken;
        return json.data.accessToken;
      } catch {
        inMemoryAccessToken = null;
        return null;
      } finally {
        inflightRefresh = null;
      }
    })();
  }
  return inflightRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipTenantHeader?: boolean; skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { skipTenantHeader, skipAuthRefresh, headers, ...rest } = options;

  const buildHeaders = (): Headers => {
    const reqHeaders = new Headers(headers);
    if (!reqHeaders.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
      reqHeaders.set('Content-Type', 'application/json');
    }
    if (inMemoryAccessToken) {
      reqHeaders.set('Authorization', `Bearer ${inMemoryAccessToken}`);
    }
    if (!skipTenantHeader && currentTenantSlug) {
      reqHeaders.set('X-Tenant-Slug', currentTenantSlug);
    }
    return reqHeaders;
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: buildHeaders(),
    credentials: 'include',
  });

  if (response.status === 401 && !skipAuthRefresh && !path.startsWith('/auth/refresh')) {
    const newToken = await refreshAccessTokenOnce();
    if (newToken) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...rest,
        headers: buildHeaders(),
        credentials: 'include',
      });
    }
  }

  const json = (await response.json()) as ApiResponse<T>;
  if (!response.ok || !json.success) {
    const errorMessage = !json.success ? json.error.message : 'Request failed';
    const errorCode = !json.success ? json.error.code : 'INTERNAL_ERROR';
    throw new HttpClientError(errorMessage, response.status, errorCode);
  }

  return json.data;
}
