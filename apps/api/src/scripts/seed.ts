import { MEMBERSHIP_STATUSES, PLAN_CODES, USER_ROLES } from '@alumninet/shared';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { tenantContext } from '../core/context/tenantContext.js';
import { logger } from '../core/logger/logger.js';
import { hashPassword } from '../core/security/password.js';
import {
  ensureDefaultSubscriptionPlans,
  SubscriptionModel,
  SubscriptionPlanModel,
} from '../modules/subscriptions/subscription.model.js';
import { TenantModel } from '../modules/tenants/tenant.model.js';
import { UserModel } from '../modules/users/user.model.js';

async function seed() {
  await connectDatabase();
  await ensureDefaultSubscriptionPlans();

  const growthPlan = await SubscriptionPlanModel.findOne({ code: PLAN_CODES.GROWTH }).lean();
  if (!growthPlan) throw new Error('Failed to load GROWTH plan');

  // 1. Seed Super Admin (global, tenantId: null)
  await tenantContext.run({ requestId: 'seed-super-admin', allowCrossTenant: true }, async () => {
    const existingSuper = await UserModel.findOne({
      tenantId: null,
      email: 'superadmin@alumninet.app',
    });
    if (!existingSuper) {
      await UserModel.create({
        tenantId: null,
        email: 'superadmin@alumninet.app',
        passwordHash: await hashPassword('SuperAdmin#2026!'),
        role: USER_ROLES.SUPER_ADMIN,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        emailVerifiedAt: new Date(),
        verifiedAt: new Date(),
        profile: {
          firstName: 'Platform',
          lastName: 'Operator',
          fullName: 'Platform Operator',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });
    }
  });

  // 2. Seed two isolated institutions
  const tenantsToSeed = [
    {
      name: 'Demo University',
      slug: 'demo-university',
      allowedEmailDomains: ['demo.edu'],
      primaryColor: '#1e3a8a',
      accentColor: '#f59e0b',
      adminEmail: 'admin@demo.edu',
      alumniEmail: 'alumni@demo.edu',
      studentEmail: 'student@demo.edu',
    },
    {
      name: 'Pacific Institute of Technology',
      slug: 'pacific-tech',
      allowedEmailDomains: ['pacific.edu'],
      primaryColor: '#0f766e',
      accentColor: '#eab308',
      adminEmail: 'admin@pacific.edu',
      alumniEmail: 'alumni@pacific.edu',
      studentEmail: 'student@pacific.edu',
    },
  ];

  const defaultPassHash = await hashPassword('AlumniNet#2026!');

  for (const t of tenantsToSeed) {
    let tenant = await TenantModel.findOne({ slug: t.slug });
    if (!tenant) {
      tenant = await TenantModel.create({
        name: t.name,
        slug: t.slug,
        allowedEmailDomains: t.allowedEmailDomains,
        autoApproveMatchingDomains: true,
        branding: {
          primaryColor: t.primaryColor,
          accentColor: t.accentColor,
          welcomeMessage: `Welcome to the official ${t.name} alumni & student network.`,
        },
        status: 'ACTIVE',
      });

      const now = new Date();
      await SubscriptionModel.create({
        tenantId: tenant._id,
        planId: growthPlan._id,
        planCode: growthPlan.code,
        billingCycle: 'MONTHLY',
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      });
    }

    await tenantContext.run(
      { requestId: `seed-${t.slug}`, tenantId: tenant._id.toString(), tenantSlug: t.slug },
      async () => {
        const usersToCreate = [
          {
            email: t.adminEmail,
            role: USER_ROLES.INSTITUTION_ADMIN,
            firstName: 'Campus',
            lastName: 'Admin',
            graduationYear: 2012,
          },
          {
            email: t.alumniEmail,
            role: USER_ROLES.ALUMNI,
            firstName: 'Maya',
            lastName: 'Lin',
            graduationYear: 2018,
          },
          {
            email: t.studentEmail,
            role: USER_ROLES.STUDENT,
            firstName: 'Arjun',
            lastName: 'Patel',
            graduationYear: 2027,
          },
        ];

        for (const u of usersToCreate) {
          const exists = await UserModel.findOne({ email: u.email }).lean();
          if (!exists) {
            await UserModel.create({
              tenantId: tenant._id,
              email: u.email,
              passwordHash: defaultPassHash,
              role: u.role,
              membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
              emailVerifiedAt: new Date(),
              verifiedAt: new Date(),
              profile: {
                firstName: u.firstName,
                lastName: u.lastName,
                fullName: `${u.firstName} ${u.lastName}`,
                graduationYear: u.graduationYear,
                department: 'Computer Science',
                location: {},
                skills: ['TypeScript', 'Distributed Systems'],
                socialLinks: {},
              },
            });
          }
        }
      },
    );
  }

  logger.info('Seed completed successfully');
  await disconnectDatabase();
}

seed().catch((err) => {
  logger.error({ err }, 'Seed failed');
  process.exit(1);
});
