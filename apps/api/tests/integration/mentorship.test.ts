import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { signAccessToken } from '../../src/core/security/jwt.js';
import { hashPassword } from '../../src/core/security/password.js';
import { MentorshipRequestModel } from '../../src/modules/mentorship/mentorship.model.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 4: Structured 1:1 Mentorship Engine', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  let mentorId = '';
  let mentorToken = '';
  let student1Token = '';
  let student2Token = '';

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await tenantContext.run({ requestId: 'mentor-setup', allowCrossTenant: true }, async () => {
      await Promise.all([
        TenantModel.deleteMany({}),
        UserModel.deleteMany({}),
        MentorshipRequestModel.deleteMany({}),
      ]);

      const passHash = await hashPassword('Password#2026');
      const tenant = await TenantModel.create({
        name: 'Summit Tech',
        slug: 'summit-tech',
        allowedEmailDomains: ['summit.edu'],
        status: 'ACTIVE',
      });

      const mentor = await UserModel.create({
        tenantId: tenant._id,
        email: 'mentor@summit.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Ananya',
          lastName: 'Rao',
          fullName: 'Ananya Rao',
          company: 'Stripe',
          jobTitle: 'Staff Engineer',
          location: {},
          skills: ['Distributed Systems'],
          socialLinks: {},
        },
        mentorship: {
          isMentor: true,
          isAcceptingMentees: true,
          maxMentees: 1,
          activeMenteeCount: 0,
          topics: ['System Design', 'Backend Careers'],
        },
      });

      const student1 = await UserModel.create({
        tenantId: tenant._id,
        email: 's1@summit.edu',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Dev',
          lastName: 'Nair',
          fullName: 'Dev Nair',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      const student2 = await UserModel.create({
        tenantId: tenant._id,
        email: 's2@summit.edu',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Tara',
          lastName: 'Joshi',
          fullName: 'Tara Joshi',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      mentorId = mentor._id.toString();
      mentorToken = signAccessToken({
        sub: mentorId,
        tenantId: tenant._id.toString(),
        role: USER_ROLES.ALUMNI,
        tokenVersion: 0,
      });
      student1Token = signAccessToken({
        sub: student1._id.toString(),
        tenantId: tenant._id.toString(),
        role: USER_ROLES.STUDENT,
        tokenVersion: 0,
      });
      student2Token = signAccessToken({
        sub: student2._id.toString(),
        tenantId: tenant._id.toString(),
        role: USER_ROLES.STUDENT,
        tokenVersion: 0,
      });
    });
  });

  it('completes mentorship request lifecycle and enforces mentor capacity limits', async () => {
    // 1. Student 1 discovers mentors
    const listRes = await request(app)
      .get('/api/v1/mentorship/mentors')
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${student1Token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].profile.fullName).toBe('Ananya Rao');

    // 2. Student 1 requests mentorship
    const req1Res = await request(app)
      .post('/api/v1/mentorship/requests')
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        mentorId,
        topic: 'Backend Careers',
        goals: 'Prepare for backend engineering internship interviews this summer.',
      });
    expect(req1Res.status).toBe(201);
    const requestId = req1Res.body.data.id;

    // 3. Duplicate pending request from Student 1 is rejected
    const dupRes = await request(app)
      .post('/api/v1/mentorship/requests')
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        mentorId,
        topic: 'System Design',
        goals: 'Another request while pending.',
      });
    expect(dupRes.status).toBe(409);

    // 4. Mentor accepts Student 1 -> consumes maxMentees (1/1)
    const acceptRes = await request(app)
      .patch(`/api/v1/mentorship/requests/${requestId}`)
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({
        status: 'ACCEPTED',
        mentorResponseNote: 'Happy to help! Let us schedule a 30-min intro call.',
      });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.status).toBe('ACCEPTED');

    // 5. Student 2 tries requesting the same mentor -> blocked due to full capacity
    const fullRes = await request(app)
      .post('/api/v1/mentorship/requests')
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        mentorId,
        topic: 'System Design',
        goals: 'Looking for guidance on distributed systems projects.',
      });
    expect(fullRes.status).toBe(400);

    // 6. Mentor marks mentorship completed -> frees slot for Student 2
    const completeRes = await request(app)
      .patch(`/api/v1/mentorship/requests/${requestId}`)
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${mentorToken}`)
      .send({ status: 'COMPLETED' });
    expect(completeRes.status).toBe(200);

    const req2Res = await request(app)
      .post('/api/v1/mentorship/requests')
      .set('X-Tenant-Slug', 'summit-tech')
      .set('Authorization', `Bearer ${student2Token}`)
      .send({
        mentorId,
        topic: 'System Design',
        goals: 'Looking for guidance on distributed systems projects.',
      });
    expect(req2Res.status).toBe(201);
  });
});