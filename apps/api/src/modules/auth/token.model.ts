import mongoose, { Schema } from 'mongoose';
import { USER_ROLES, type UserRole } from '@alumninet/shared';
import { tenantIsolationPlugin } from '../../core/plugins/tenantIsolationPlugin.js';

export interface RefreshTokenDocument {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId | null;
  userId: mongoose.Types.ObjectId;
  tokenHash: string;
  familyId: string;
  isRevoked: boolean;
  rotatedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<RefreshTokenDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true },
    isRevoked: { type: Boolean, default: false },
    rotatedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'refresh_tokens' },
);

refreshTokenSchema.plugin(tenantIsolationPlugin, { allowNullTenant: true });
refreshTokenSchema.index({ tenantId: 1, userId: 1, familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshTokenModel = mongoose.model<RefreshTokenDocument>(
  'RefreshToken',
  refreshTokenSchema,
);

export type AuthActionPurpose = 'EMAIL_VERIFY' | 'PASSWORD_RESET' | 'MEMBER_INVITE';

export interface AuthActionTokenDocument {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId | null;
  userId?: mongoose.Types.ObjectId;
  email: string;
  purpose: AuthActionPurpose;
  tokenHash: string;
  presetRole?: UserRole;
  presetProfile?: {
    firstName?: string;
    lastName?: string;
    graduationYear?: number;
    department?: string;
  };
  usedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
}

const authActionTokenSchema = new Schema<AuthActionTokenDocument>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: {
      type: String,
      enum: ['EMAIL_VERIFY', 'PASSWORD_RESET', 'MEMBER_INVITE'],
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true },
    presetRole: { type: String, enum: Object.values(USER_ROLES) },
    presetProfile: {
      firstName: { type: String },
      lastName: { type: String },
      graduationYear: { type: Number },
      department: { type: String },
    },
    usedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'auth_action_tokens' },
);

authActionTokenSchema.plugin(tenantIsolationPlugin, { allowNullTenant: true });
authActionTokenSchema.index({ tenantId: 1, email: 1, purpose: 1 });
authActionTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthActionTokenModel = mongoose.model<AuthActionTokenDocument>(
  'AuthActionToken',
  authActionTokenSchema,
);
