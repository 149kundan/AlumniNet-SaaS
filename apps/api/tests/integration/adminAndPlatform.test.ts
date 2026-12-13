import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { MEMBERSHIP_STATUSES, PLAN_CODES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { signAccessToken } from '../../src/core/security/jwt.js';
import { hashPassword } from '../../src/core/security/password.js';
import {
  ensureDefaultSubscriptionPlans,
  SubscriptionModel,
  SubscriptionPlanModel,
} from '../../src/modules/subscriptions/subscription.model.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 3: Institution Admin & Super Admin Consoles', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  let tenantId = '';
  let instAdminToken = '';
  let superAdminToken = '';
  let pendingStudentId = '';
  let activeAlumniId = '';
  let activeAlumniToken = '';

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await tenantContext.run({ requestId: 'admin-setup', allowCrossTenant: true }, async () => {
      await Promise.all([
        TenantModel.deleteMany({}),
        SubscriptionModel.deleteMany({}),
        UserModel.deleteMany({}),
      ]);
      await ensureDefaultSubscriptionPlans();
      const starterPlan = await SubscriptionPlanModel.findOne({ code: PLAN_CODES.STARTER }).lean();

      const now = new Date();
      const passHash = await hashPassword('Password#2026');

      const tenant = await TenantModel.create({
        name: 'Northstar University',
        slug: 'northstar-u',
        allowedEmailDomains: ['northstar.edu'],
        autoApproveMatchingDomains: true,
        status: 'ACTIVE',
      });
      tenantId = tenant._id.toString();

      await SubscriptionModel.create({
        tenantId: tenant._id,
        planId: starterPlan!._id,
        planCode: PLAN_CODES.STARTER,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: new Date(now.getTime() + 86400000),
      });

      const superAdmin = await UserModel.create({
        tenantId: null,
        email: 'root@alumninet.app',
        passwordHash: passHash,
        role: USER_ROLES.SUPER_ADMIN,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Root',
          lastName: 'Admin',
          fullName: 'Root Admin',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      const instAdmin = await UserModel.create({
        tenantId: tenant._id,
        email: 'dean@northstar.edu',
        passwordHash: passHash,
        role: USER_ROLES.INSTITUTION_ADMIN,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Dean',
          lastName: 'Mercer',
          fullName: 'Dean Mercer',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      const pendingStudent = await UserModel.create({
        tenantId: tenant._id,
        email: 'applicant@gmail.com',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.PENDING_APPROVAL,
        profile: {
          firstName: 'Riya',
          lastName: 'Sharma',
          fullName: 'Riya Sharma',
          department: 'Mechanical Engineering',
          graduationYear: 2027,
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      const activeAlumni = await UserModel.create({
        tenantId: tenant._id,
        email: 'alum@northstar.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Kabir',
          lastName: 'Verma',
          fullName: 'Kabir Verma',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      pendingStudentId = pendingStudent._id.toString();
      activeAlumniId = activeAlumni._id.toString();

      superAdminToken = signAccessToken({
        sub: superAdmin._id.toString(),
        tenantId: null,
        role: USER_ROLES.SUPER_ADMIN,
        tokenVersion: 0,
      });

      instAdminToken = signAccessToken({
        sub: instAdmin._id.toString(),
        tenantId,
        role: USER_ROLES.INSTITUTION_ADMIN,
        tokenVersion: 0,
      });

      activeAlumniToken = signAccessToken({
        sub: activeAlumniId,
        tenantId,
        role: USER_ROLES.ALUMNI,
        tokenVersion: 0,
      });
    });
  });

  it('allows Institution Admin to approve pending members, suspend users, and update settings', async () => {
    // 1. Overview shows 1 pending approval
    const overviewRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('X-Tenant-Slug', 'northstar-u')
      .set('Authorization', `Bearer ${instAdminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.metrics.pendingApprovalCount).toBe(1);

    // 2. Approve pending student
    const approveRes = await request(app)
      .patch(`/api/v1/admin/users/${pendingStudentId}/status`)
      .set('X-Tenant-Slug', 'northstar-u')
      .set('Authorization', `Bearer ${instAdminToken}`)
      .send({ status: 'ACTIVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.membershipStatus).toBe('ACTIVE');

    // 3. Suspend alumni -> revokes active session immediately
    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${activeAlumniId}/status`)
      .set('X-Tenant-Slug', 'northstar-u')
      .set('Authorization', `Bearer ${instAdminToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspendRes.status).toBe(200);

    const blockedMe = await request(app)
      .get('/api/v1/users/me')
      .set('X-Tenant-Slug', 'northstar-u')
      .set('Authorization', `Bearer ${activeAlumniToken}`);
    expect(blockedMe.status).toBe(401);

    // 4. Update institution branding & settings
    const settingsRes = await request(app)
      .patch('/api/v1/admin/settings')
      .set('X-Tenant-Slug', 'northstar-u')
      .set('Authorization', `Bearer ${instAdminToken}`)
      .send({
        branding: { primaryColor: '#0f766e', welcomeMessage: 'Welcome Northstar Alumni!' },
        settings: { moderateJobsBeforePublish: true },
      });
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.branding.primaryColor).toBe('#0f766e');
    expect(settingsRes.body.data.settings.moderateJobsBeforePublish).toBe(true);
  });

  it('allows Super Admin to view platform overview and upgrade tenant subscription plan', async () => {
    const overviewRes = await request(app)
      .get('/api/v1/platform/overview')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.metrics.totalTenants).toBe(1);

    const planRes = await request(app)
      .patch(`/api/v1/platform/tenants/${tenantId}/subscription`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ planCode: 'GROWTH' });
    expect(planRes.status).toBe(200);
    expect(planRes.body.data.planCode).toBe('GROWTH');
  });
});