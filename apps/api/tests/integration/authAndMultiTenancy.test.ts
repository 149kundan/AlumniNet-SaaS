import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { MEMBERSHIP_STATUSES, PLAN_CODES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { hashPassword } from '../../src/core/security/password.js';
import { clearTestEmailOutbox, getTestEmailOutbox } from '../../src/core/services/email.service.js';
import { RefreshTokenModel } from '../../src/modules/auth/token.model.js';
import {
  ensureDefaultSubscriptionPlans,
  SubscriptionModel,
  SubscriptionPlanModel,
} from '../../src/modules/subscriptions/subscription.model.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 1: Multi-Tenancy, Auth, Refresh Rotation & RBAC Integration', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    clearTestEmailOutbox();
    await tenantContext.run({ requestId: 'test-reset', allowCrossTenant: true }, async () => {
      await Promise.all([
        TenantModel.deleteMany({}),
        SubscriptionModel.deleteMany({}),
        UserModel.deleteMany({}),
        RefreshTokenModel.deleteMany({}),
      ]);
      await ensureDefaultSubscriptionPlans();
      const starterPlan = await SubscriptionPlanModel.findOne({ code: PLAN_CODES.STARTER }).lean();

      const now = new Date();
      const tenantA = await TenantModel.create({
        name: 'Alpha University',
        slug: 'alpha-u',
        allowedEmailDomains: ['alpha.edu'],
        autoApproveMatchingDomains: true,
        status: 'ACTIVE',
      });
      const tenantB = await TenantModel.create({
        name: 'Beta Institute',
        slug: 'beta-inst',
        allowedEmailDomains: ['beta.edu'],
        autoApproveMatchingDomains: true,
        status: 'ACTIVE',
      });

      await SubscriptionModel.create([
        {
          tenantId: tenantA._id,
          planId: starterPlan!._id,
          planCode: PLAN_CODES.STARTER,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 86400000),
        },
        {
          tenantId: tenantB._id,
          planId: starterPlan!._id,
          planCode: PLAN_CODES.STARTER,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: new Date(now.getTime() + 86400000),
        },
      ]);

      await UserModel.create({
        tenantId: null,
        email: 'super@alumninet.app',
        passwordHash: await hashPassword('SuperSecret#2026'),
        role: USER_ROLES.SUPER_ADMIN,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        emailVerifiedAt: now,
        verifiedAt: now,
        profile: {
          firstName: 'Super',
          lastName: 'Admin',
          fullName: 'Super Admin',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });
    });
  });

  it('resolves public tenant branding and rejects unknown tenants', async () => {
    const resA = await request(app)
      .get('/api/v1/tenants/public/resolve')
      .set('X-Tenant-Slug', 'alpha-u');
    expect(resA.status).toBe(200);
    expect(resA.body.data.name).toBe('Alpha University');
    expect(resA.body.data.planCode).toBe('STARTER');

    const resMissing = await request(app)
      .get('/api/v1/tenants/public/resolve')
      .set('X-Tenant-Slug', 'nonexistent-college');
    expect(resMissing.status).toBe(404);
    expect(resMissing.body.error.code).toBe('TENANT_NOT_FOUND');
  });

  it('registers, verifies email with domain auto-approval vs manual approval, and isolates tokens across tenants', async () => {
    // 1. Register matching-domain alumni in alpha-u
    const regAuto = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({
        email: 'maya@alpha.edu',
        password: 'StrongPassword#123',
        role: 'ALUMNI',
        firstName: 'Maya',
        lastName: 'Lin',
        graduationYear: 2020,
      });
    expect(regAuto.status).toBe(201);
    expect(regAuto.body.data.user.membershipStatus).toBe('PENDING_EMAIL');

    // Login blocked until email is verified
    const blockedLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ email: 'maya@alpha.edu', password: 'StrongPassword#123' });
    expect(blockedLogin.status, JSON.stringify(blockedLogin.body)).toBe(403);
    expect(blockedLogin.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify email using token sent via Resend emailService
    const verifyMail = getTestEmailOutbox().find((m) => m.to === 'maya@alpha.edu');
    const verifyToken = verifyMail?.meta?.verificationToken as string;
    expect(verifyToken).toBeTruthy();

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.autoApproved).toBe(true);
    expect(verifyRes.body.data.membershipStatus).toBe('ACTIVE');

    // 2. Register non-matching domain student -> PENDING_APPROVAL after verify
    await request(app)
      .post('/api/v1/auth/register')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({
        email: 'external@gmail.com',
        password: 'StrongPassword#123',
        role: 'STUDENT',
        firstName: 'Sam',
        lastName: 'Lee',
      });
    const extMail = getTestEmailOutbox().find((m) => m.to === 'external@gmail.com');
    const extVerify = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ token: extMail?.meta?.verificationToken });
    expect(extVerify.body.data.autoApproved).toBe(false);
    expect(extVerify.body.data.membershipStatus).toBe('PENDING_APPROVAL');

    // 3. Same email can register independently in beta-inst
    const regBeta = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Tenant-Slug', 'beta-inst')
      .send({
        email: 'maya@alpha.edu',
        password: 'OtherPassword#123',
        role: 'STUDENT',
        firstName: 'Maya',
        lastName: 'Lin',
      });
    expect(regBeta.status).toBe(201);

    // 4. Login to alpha-u and verify cross-tenant token rejection against beta-inst
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ email: 'maya@alpha.edu', password: 'StrongPassword#123' });
    expect(loginRes.status).toBe(200);
    const alphaToken = loginRes.body.data.accessToken as string;
    expect(alphaToken).toBeTruthy();

    const meAlpha = await request(app)
      .get('/api/v1/auth/me')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(meAlpha.status).toBe(200);
    expect(meAlpha.body.data.email).toBe('maya@alpha.edu');

    const crossTenantAttempt = await request(app)
      .get('/api/v1/auth/me')
      .set('X-Tenant-Slug', 'beta-inst')
      .set('Authorization', `Bearer ${alphaToken}`);
    expect(crossTenantAttempt.status).toBe(403);
    expect(crossTenantAttempt.body.error.code).toBe('FORBIDDEN_TENANT_MISMATCH');
  });

  it('rotates refresh tokens and revokes entire token family on replay outside grace window', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({
        email: 'rotate@alpha.edu',
        password: 'StrongPassword#123',
        role: 'ALUMNI',
        firstName: 'Rot',
        lastName: 'User',
      });
    const mail = getTestEmailOutbox().find((m) => m.to === 'rotate@alpha.edu');
    await request(app)
      .post('/api/v1/auth/verify-email')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ token: mail?.meta?.verificationToken });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Slug', 'alpha-u')
      .send({ email: 'rotate@alpha.edu', password: 'StrongPassword#123' });

    const initialCookie = loginRes.headers['set-cookie']?.[0];
    expect(initialCookie).toBeTruthy();

    // Legitimate refresh rotates token
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Cookie', initialCookie!);
    expect(refresh1.status).toBe(200);
    const rotatedCookie = refresh1.headers['set-cookie']?.[0];
    expect(rotatedCookie).toBeTruthy();
    expect(rotatedCookie).not.toBe(initialCookie);

    // Simulate aged rotatedAt (> 10s ago) so reuse triggers family revocation
    await tenantContext.run({ requestId: 'age-token', allowCrossTenant: true }, async () => {
      await RefreshTokenModel.updateMany(
        { isRevoked: true },
        { $set: { rotatedAt: new Date(Date.now() - 30_000) } },
      );
    });

    // Replay of old cookie triggers TOKEN_REUSE_DETECTED
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Cookie', initialCookie!);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Even the newer rotatedCookie in the same family is now revoked
    const postRevokeRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Cookie', rotatedCookie!);
    expect(postRevokeRefresh.status).toBe(401);
  });

  it('allows SUPER_ADMIN to provision and suspend tenants while blocking non-super-admins', async () => {
    const superLogin = await request(app)
      .post('/api/v1/platform/auth/login')
      .send({ email: 'super@alumninet.app', password: 'SuperSecret#2026' });
    expect(superLogin.status, JSON.stringify(superLogin.body)).toBe(200);
    const superToken = superLogin.body.data.accessToken as string;

    const provisionRes = await request(app)
      .post('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Gamma College',
        slug: 'gamma-college',
        allowedEmailDomains: ['gamma.edu'],
        autoApproveMatchingDomains: true,
        adminEmail: 'dean@gamma.edu',
      });
    expect(provisionRes.status).toBe(201);
    const gammaId = provisionRes.body.data.tenant._id as string;

    // Invite email sent to dean@gamma.edu; accept invite works
    const inviteMail = getTestEmailOutbox().find((m) => m.to === 'dean@gamma.edu');
    const inviteToken = inviteMail?.meta?.inviteToken as string;
    const acceptRes = await request(app)
      .post('/api/v1/auth/accept-invite')
      .set('X-Tenant-Slug', 'gamma-college')
      .send({
        token: inviteToken,
        password: 'DeanPassword#2026',
        firstName: 'Elena',
        lastName: 'Vance',
      });
    expect(acceptRes.status).toBe(201);
    expect(acceptRes.body.data.user.role).toBe('INSTITUTION_ADMIN');
    const deanToken = acceptRes.body.data.accessToken as string;

    // Institution Admin cannot access /platform/tenants
    const forbiddenPlatform = await request(app)
      .get('/api/v1/platform/tenants')
      .set('Authorization', `Bearer ${deanToken}`);
    expect(forbiddenPlatform.status).toBe(403);

    // Super Admin suspends Gamma College -> tenant requests immediately blocked
    const suspendRes = await request(app)
      .patch(`/api/v1/platform/tenants/${gammaId}/status`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'SUSPENDED' });
    expect(suspendRes.status).toBe(200);

    const suspendedResolve = await request(app)
      .get('/api/v1/tenants/public/resolve')
      .set('X-Tenant-Slug', 'gamma-college');
    expect(suspendedResolve.status).toBe(403);
    expect(suspendedResolve.body.error.code).toBe('TENANT_SUSPENDED');
  });
});
