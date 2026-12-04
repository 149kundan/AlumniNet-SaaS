export const PLAN_CODES = {
  STARTER: 'STARTER',
  GROWTH: 'GROWTH',
  ENTERPRISE: 'ENTERPRISE',
} as const;

export type PlanCode = (typeof PLAN_CODES)[keyof typeof PLAN_CODES];

export interface PlanQuotas {
  maxActiveUsers: number;
  maxStorageMb: number;
  maxMonthlyEmails: number;
}

export interface PlanFeatures {
  mentorshipEnabled: boolean;
  jobsBoardEnabled: boolean;
  eventsEnabled: boolean;
  messagingEnabled: boolean;
  customDomainEnabled: boolean;
  analyticsExportEnabled: boolean;
}

export const DEFAULT_PLAN_PRESETS: Record<
  PlanCode,
  {
    name: string;
    monthlyPriceCents: number;
    annualPriceCents: number;
    quotas: PlanQuotas;
    features: PlanFeatures;
  }
> = {
  [PLAN_CODES.STARTER]: {
    name: 'Starter Campus',
    monthlyPriceCents: 9900,
    annualPriceCents: 99000,
    quotas: {
      maxActiveUsers: 500,
      maxStorageMb: 2048,
      maxMonthlyEmails: 5000,
    },
    features: {
      mentorshipEnabled: true,
      jobsBoardEnabled: true,
      eventsEnabled: true,
      messagingEnabled: true,
      customDomainEnabled: false,
      analyticsExportEnabled: false,
    },
  },
  [PLAN_CODES.GROWTH]: {
    name: 'Growth University',
    monthlyPriceCents: 29900,
    annualPriceCents: 299000,
    quotas: {
      maxActiveUsers: 5000,
      maxStorageMb: 20480,
      maxMonthlyEmails: 50000,
    },
    features: {
      mentorshipEnabled: true,
      jobsBoardEnabled: true,
      eventsEnabled: true,
      messagingEnabled: true,
      customDomainEnabled: true,
      analyticsExportEnabled: true,
    },
  },
  [PLAN_CODES.ENTERPRISE]: {
    name: 'Enterprise System',
    monthlyPriceCents: 79900,
    annualPriceCents: 799000,
    quotas: {
      maxActiveUsers: 100000,
      maxStorageMb: 204800,
      maxMonthlyEmails: 500000,
    },
    features: {
      mentorshipEnabled: true,
      jobsBoardEnabled: true,
      eventsEnabled: true,
      messagingEnabled: true,
      customDomainEnabled: true,
      analyticsExportEnabled: true,
    },
  },
};
