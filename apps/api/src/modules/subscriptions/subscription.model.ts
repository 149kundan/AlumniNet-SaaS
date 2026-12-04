import mongoose, { Schema } from 'mongoose';
import {
  DEFAULT_PLAN_PRESETS,
  PLAN_CODES,
  type PlanCode,
  type PlanFeatures,
  type PlanQuotas,
} from '@alumninet/shared';

export interface SubscriptionPlanDocument {
  _id: mongoose.Types.ObjectId;
  code: PlanCode;
  name: string;
  description: string;
  monthlyPriceCents: number;
  annualPriceCents: number;
  currency: string;
  quotas: PlanQuotas;
  features: PlanFeatures;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionPlanSchema = new Schema<SubscriptionPlanDocument>(
  {
    code: {
      type: String,
      enum: Object.values(PLAN_CODES),
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    monthlyPriceCents: { type: Number, required: true, min: 0 },
    annualPriceCents: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'USD' },
    quotas: {
      maxActiveUsers: { type: Number, required: true, min: 1 },
      maxStorageMb: { type: Number, required: true, min: 1 },
      maxMonthlyEmails: { type: Number, required: true, min: 1 },
    },
    features: {
      mentorshipEnabled: { type: Boolean, default: true },
      jobsBoardEnabled: { type: Boolean, default: true },
      eventsEnabled: { type: Boolean, default: true },
      messagingEnabled: { type: Boolean, default: true },
      customDomainEnabled: { type: Boolean, default: false },
      analyticsExportEnabled: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'subscription_plans' },
);

export const SubscriptionPlanModel = mongoose.model<SubscriptionPlanDocument>(
  'SubscriptionPlan',
  subscriptionPlanSchema,
);

export interface SubscriptionDocument {
  _id: mongoose.Types.ObjectId;
  tenantId: mongoose.Types.ObjectId;
  planId: mongoose.Types.ObjectId;
  planCode: PlanCode;
  billingCycle: 'MONTHLY' | 'ANNUAL';
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
  trialEndsAt?: Date;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
  externalProvider: 'MANUAL' | 'STRIPE';
  usage: {
    activeUsersCount: number;
    storageUsedMb: number;
  };
  overrideQuotas?: Partial<PlanQuotas>;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<SubscriptionDocument>(
  {
    tenantId: {
      type: Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      unique: true,
    },
    planId: {
      type: Schema.Types.ObjectId,
      ref: 'SubscriptionPlan',
      required: true,
    },
    planCode: {
      type: String,
      enum: Object.values(PLAN_CODES),
      required: true,
    },
    billingCycle: {
      type: String,
      enum: ['MONTHLY', 'ANNUAL'],
      default: 'MONTHLY',
    },
    status: {
      type: String,
      enum: ['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED'],
      default: 'ACTIVE',
      index: true,
    },
    trialEndsAt: { type: Date },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    cancelAtPeriodEnd: { type: Boolean, default: false },
    externalProvider: {
      type: String,
      enum: ['MANUAL', 'STRIPE'],
      default: 'MANUAL',
    },
    usage: {
      activeUsersCount: { type: Number, default: 0, min: 0 },
      storageUsedMb: { type: Number, default: 0, min: 0 },
    },
    overrideQuotas: {
      maxActiveUsers: { type: Number },
      maxStorageMb: { type: Number },
      maxMonthlyEmails: { type: Number },
    },
  },
  { timestamps: true, collection: 'subscriptions' },
);

subscriptionSchema.index({ status: 1, currentPeriodEnd: 1 });

export const SubscriptionModel = mongoose.model<SubscriptionDocument>(
  'Subscription',
  subscriptionSchema,
);

export async function ensureDefaultSubscriptionPlans(): Promise<void> {
  const codes = Object.values(PLAN_CODES);
  for (const code of codes) {
    const preset = DEFAULT_PLAN_PRESETS[code];
    await SubscriptionPlanModel.updateOne(
      { code },
      {
        $setOnInsert: {
          code,
          name: preset.name,
          description: `${preset.name} institutional SaaS plan`,
          monthlyPriceCents: preset.monthlyPriceCents,
          annualPriceCents: preset.annualPriceCents,
          currency: 'USD',
          quotas: preset.quotas,
          features: preset.features,
          isActive: true,
        },
      },
      { upsert: true },
    );
  }
}
