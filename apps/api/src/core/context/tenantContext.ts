import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  requestId: string;
  tenantId?: string;
  tenantSlug?: string;
  userId?: string;
  allowCrossTenant?: boolean;
}

const contextStorage = new AsyncLocalStorage<RequestContext>();

export const tenantContext = {
  run<T>(ctx: RequestContext, fn: () => T): T {
    return contextStorage.run(ctx, fn);
  },

  get(): RequestContext | undefined {
    return contextStorage.getStore();
  },

  update(patch: Partial<RequestContext>): void {
    const store = contextStorage.getStore();
    if (store) {
      Object.assign(store, patch);
    }
  },

  getTenantId(): string | undefined {
    return contextStorage.getStore()?.tenantId;
  },

  requireTenantId(): string {
    const tenantId = contextStorage.getStore()?.tenantId;
    if (!tenantId) {
      throw new Error('TenantContextError: tenantId is missing from AsyncLocalStorage');
    }
    return tenantId;
  },
};
