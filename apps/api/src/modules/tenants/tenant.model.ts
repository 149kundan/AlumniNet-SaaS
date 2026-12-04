import mongoose, { Schema } from 'mongoose';

export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING_SETUP';

export interface TenantDocument {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  customDomain?: string;
  status: TenantStatus;
  allowedEmailDomains: string[];
  autoApproveMatchingDomains: boolean;
  branding: {
    logoPublicId?: string;
    logoUrl?: string;
    bannerUrl?: string;
    primaryColor: string;
    accentColor: string;
    welcomeMessage?: string;
  };
  settings: {
    studentDirectoryAccess: boolean;
    moderateJobsBeforePublish: boolean;
    allowStudentColdDMs: boolean;
  };
  createdAt: Date;
  updatedAt: Date;
}

const tenantSchema = new Schema<TenantDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    customDomain: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'SUSPENDED', 'PENDING_SETUP'],
      default: 'ACTIVE',
    },
    allowedEmailDomains: {
      type: [String],
      default: [],
    },
    autoApproveMatchingDomains: {
      type: Boolean,
      default: true,
    },
    branding: {
      logoPublicId: { type: String },
      logoUrl: { type: String },
      bannerUrl: { type: String },
      primaryColor: { type: String, default: '#1e3a8a' },
      accentColor: { type: String, default: '#f59e0b' },
      welcomeMessage: { type: String },
    },
    settings: {
      studentDirectoryAccess: { type: Boolean, default: true },
      moderateJobsBeforePublish: { type: Boolean, default: false },
      allowStudentColdDMs: { type: Boolean, default: true },
    },
  },
  { timestamps: true, collection: 'tenants' },
);

tenantSchema.index({ status: 1, createdAt: -1 });

export const TenantModel = mongoose.model<TenantDocument>('Tenant', tenantSchema);
