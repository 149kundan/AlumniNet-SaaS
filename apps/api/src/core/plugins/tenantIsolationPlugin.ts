import mongoose, { type Aggregate, type Query, type Schema } from 'mongoose';
import { ERROR_CODES } from '@alumninet/shared';
import { tenantContext } from '../context/tenantContext.js';
import { AppError } from '../errors/AppError.js';

export interface TenantIsolationOptions {
  allowNullTenant?: boolean; // e.g., SUPER_ADMIN user records where tenantId is null
}

function resolveEnforcedTenantId(allowCrossTenantOption?: boolean): mongoose.Types.ObjectId | null {
  const ctx = tenantContext.get();
  if (allowCrossTenantOption || ctx?.allowCrossTenant) {
    return null;
  }

  if (!ctx?.tenantId) {
    throw new AppError({
      message: 'Tenant isolation violation: missing tenant context for scoped query',
      statusCode: 500,
      code: ERROR_CODES.TENANT_ISOLATION_VIOLATION,
      isOperational: false,
    });
  }

  return new mongoose.Types.ObjectId(ctx.tenantId);
}

export function tenantIsolationPlugin(
  schema: Schema,
  options: TenantIsolationOptions = {},
): void {
  if (!schema.path('tenantId')) {
    schema.add({
      tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: !options.allowNullTenant,
        default: options.allowNullTenant ? null : undefined,
        index: true,
      },
    });
  }

  const queryHooks = [
    'find',
    'findOne',
    'countDocuments',
    'updateOne',
    'updateMany',
    'deleteOne',
    'deleteMany',
    'findOneAndUpdate',
    'findOneAndDelete',
  ] as const;

  for (const hook of queryHooks) {
    schema.pre(hook, function (this: Query<unknown, unknown>) {
      const queryOptions = this.getOptions() as { _allowCrossTenant?: boolean };
      const enforcedTenantId = resolveEnforcedTenantId(queryOptions._allowCrossTenant);
      if (!enforcedTenantId) return;

      const filter = this.getFilter();
      if (filter.tenantId && filter.tenantId.toString() !== enforcedTenantId.toString()) {
        throw new AppError({
          message: 'Cross-tenant query filter mismatch blocked',
          statusCode: 403,
          code: ERROR_CODES.FORBIDDEN_TENANT_MISMATCH,
        });
      }

      this.where({ tenantId: enforcedTenantId });
    });
  }

  schema.pre('aggregate', function (this: Aggregate<unknown[]>) {
    const aggOptions = (this as unknown as { options?: { _allowCrossTenant?: boolean } }).options;
    const enforcedTenantId = resolveEnforcedTenantId(aggOptions?._allowCrossTenant);
    if (!enforcedTenantId) return;

    this.pipeline().unshift({ $match: { tenantId: enforcedTenantId } });
  });

  schema.pre('validate', function (this: mongoose.Document & { tenantId?: mongoose.Types.ObjectId | null }) {
    const ctx = tenantContext.get();
    if (ctx?.allowCrossTenant) return;

    if (!this.tenantId && ctx?.tenantId) {
      this.tenantId = new mongoose.Types.ObjectId(ctx.tenantId);
    }

    if (!options.allowNullTenant && !this.tenantId) {
      throw new AppError({
        message: 'Tenant isolation violation: cannot persist scoped document without tenantId',
        statusCode: 500,
        code: ERROR_CODES.TENANT_ISOLATION_VIOLATION,
        isOperational: false,
      });
    }

    if (
      ctx?.tenantId &&
      this.tenantId &&
      this.tenantId.toString() !== ctx.tenantId
    ) {
      throw new AppError({
        message: 'Cross-tenant document write blocked',
        statusCode: 403,
        code: ERROR_CODES.FORBIDDEN_TENANT_MISMATCH,
      });
    }
  });
}
