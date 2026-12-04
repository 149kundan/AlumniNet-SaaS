import mongoose, { Schema } from 'mongoose';
import { tenantContext } from '../context/tenantContext.js';
import { logger } from '../logger/logger.js';

export interface AuditLogDocument {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId | null;
  actorId: mongoose.Types.ObjectId;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  metadata: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  requestId: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<AuditLogDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    targetType: { type: String, required: true },
    targetId: { type: String },
    metadata: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String },
    userAgent: { type: String },
    requestId: { type: String, required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'audit_logs',
  },
);

auditLogSchema.index({ tenantId: 1, createdAt: -1 });
auditLogSchema.index({ tenantId: 1, action: 1, createdAt: -1 });

export const AuditLogModel = mongoose.model<AuditLogDocument>('AuditLog', auditLogSchema);

export interface RecordAuditParams {
  tenantId?: string | null;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export const auditService = {
  async record(params: RecordAuditParams): Promise<void> {
    try {
      const ctx = tenantContext.get();
      const resolvedTenantId =
        params.tenantId !== undefined ? params.tenantId : (ctx?.tenantId ?? null);

      await AuditLogModel.create({
        tenantId: resolvedTenantId ? new mongoose.Types.ObjectId(resolvedTenantId) : null,
        actorId: new mongoose.Types.ObjectId(params.actorId),
        actorRole: params.actorRole,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        metadata: params.metadata ?? {},
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        requestId: ctx?.requestId ?? 'system',
      });
    } catch (err) {
      logger.error({ err, action: params.action }, 'Failed to persist audit log');
    }
  },
};
