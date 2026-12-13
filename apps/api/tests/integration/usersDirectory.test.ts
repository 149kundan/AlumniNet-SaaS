import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { signAccessToken } from '../../src/core/security/jwt.js';
import { hashPassword } from '../../src/core/security/password.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 2: Profiles, Directory Search & Privacy Enforcement', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  let alumniToken = '';
  let studentToken = '';
  let privateAlumniId = '';

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await tenantContext.run({ requestId: 'dir-setup', allowCrossTenant: true }, async () => {
      await Promise.all([TenantModel.deleteMany({}), UserModel.deleteMany({})]);

      const passHash = await hashPassword('Password#2026');
      const tenantA = await TenantModel.create({
        name: 'Alpha University',
        slug: 'alpha-u',
        allowedEmailDomains: ['alpha.edu'],
        status: 'ACTIVE',
      });
      const tenantB = await TenantModel.create({
        name: 'Beta College',
        slug: 'beta-c',
        allowedEmailDomains: ['beta.edu'],
        status: 'ACTIVE',
      });

      const alumniUser = await UserModel.create({
        tenantId: tenantA._id,
        email: 'maya@alpha.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Maya',
          lastName: 'Lin',
          fullName: 'Maya Lin',
          company: 'Google',
          jobTitle: 'Staff Engineer',
          graduationYear: 2018,
          department: 'Computer Science',
          skills: ['TypeScript', 'Distributed Systems'],
          location: { city: 'Bengaluru', country: 'India' },
          socialLinks: {},
        },
        mentorship: {
          isMentor: true,
          isAcceptingMentees: true,
          maxMentees: 3,
          activeMenteeCount: 0,
          topics: ['System Design'],
        },
        privacy: {
          showEmailToMembers: false,
          dmPolicy: 'ANY_MEMBER',
          profileVisibility: 'ALL_MEMBERS',
        },
      });

      const privateAlumni = await UserModel.create({
        tenantId: tenantA._id,
        email: 'stealth@alpha.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Stealth',
          lastName: 'Founder',
          fullName: 'Stealth Founder',
          company: 'Stealth AI',
          graduationYear: 2015,
          department: 'Electrical Engineering',
          skills: ['AI'],
          location: {},
          socialLinks: {},
        },
        privacy: {
          showEmailToMembers: true,
          dmPolicy: 'NO_STUDENTS',
          profileVisibility: 'ALUMNI_ONLY',
        },
      });

      const studentUser = await UserModel.create({
        tenantId: tenantA._id,
        email: 'arjun@alpha.edu',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Arjun',
          lastName: 'Patel',
          fullName: 'Arjun Patel',
          graduationYear: 2027,
          department: 'Computer Science',
          skills: ['React'],
          location: {},
          socialLinks: {},
        },
      });

      // User in Tenant B (must never appear in Tenant A directory)
      await UserModel.create({
        tenantId: tenantB._id,
        email: 'outsider@beta.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Beta',
          lastName: 'Graduate',
          fullName: 'Beta Graduate',
          company: 'Google',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      privateAlumniId = privateAlumni._id.toString();
      alumniToken = signAccessToken({
        sub: alumniUser._id.toString(),
        tenantId: tenantA._id.toString(),
        role: USER_ROLES.ALUMNI,
        tokenVersion: 0,
      });
      studentToken = signAccessToken({
        sub: studentUser._id.toString(),
        tenantId: tenantA._id.toString(),
        role: USER_ROLES.STUDENT,
        tokenVersion: 0,
      });
    });
  });

  it('updates own profile and enforces privacy rules in directory searches', async () => {
    // 1. Alumni updates their own headline and skills
    const patchRes = await request(app)
      .patch('/api/v1/users/me')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${alumniToken}`)
      .send({
        headline: 'Principal Systems Architect @ Google',
        skills: ['TypeScript', 'Distributed Systems', 'Kubernetes'],
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.profile.headline).toBe('Principal Systems Architect @ Google');
    expect(patchRes.body.data.profile.skills).toContain('Kubernetes');

    // 2. Student searches directory -> sees Maya (without hidden email), does NOT see ALUMNI_ONLY Stealth Founder or Tenant B user
    const studentSearch = await request(app)
      .get('/api/v1/users?role=ALUMNI')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(studentSearch.status).toBe(200);
    expect(studentSearch.body.data).toHaveLength(1);
    expect(studentSearch.body.data[0].profile.fullName).toBe('Maya Lin');
    expect(studentSearch.body.data[0].email).toBeUndefined();

    // 3. Student directly requesting ALUMNI_ONLY member profile gets 403
    const blockedDetail = await request(app)
      .get(`/api/v1/users/${privateAlumniId}`)
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(blockedDetail.status).toBe(403);

    // 4. Alumni searches directory -> sees both Alpha alumni (and sees Stealth Founder's opt-in email)
    const alumniSearch = await request(app)
      .get('/api/v1/users?role=ALUMNI')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${alumniToken}`);
    expect(alumniSearch.status).toBe(200);
    expect(alumniSearch.body.data).toHaveLength(2);
    const stealthEntry = alumniSearch.body.data.find(
      (m: { profile: { fullName: string } }) => m.profile.fullName === 'Stealth Founder',
    );
    expect(stealthEntry.email).toBe('stealth@alpha.edu');
  });
});