import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { signAccessToken } from '../../src/core/security/jwt.js';
import { hashPassword } from '../../src/core/security/password.js';
import { EventRsvpModel, InstitutionEventModel } from '../../src/modules/events/event.model.js';
import { JobApplicationModel, JobPostingModel } from '../../src/modules/jobs/job.model.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 5: Jobs & Referrals Board + Events & RSVP System', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  let adminToken = '';
  let alumniToken = '';
  let studentToken = '';

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await tenantContext.run({ requestId: 'jobs-events-setup', allowCrossTenant: true }, async () => {
      await Promise.all([
        TenantModel.deleteMany({}),
        UserModel.deleteMany({}),
        JobPostingModel.deleteMany({}),
        JobApplicationModel.deleteMany({}),
        InstitutionEventModel.deleteMany({}),
        EventRsvpModel.deleteMany({}),
      ]);

      const passHash = await hashPassword('Password#2026');
      const tenant = await TenantModel.create({
        name: 'Horizon Institute',
        slug: 'horizon-inst',
        allowedEmailDomains: ['horizon.edu'],
        status: 'ACTIVE',
      });

      const admin = await UserModel.create({
        tenantId: tenant._id,
        email: 'admin@horizon.edu',
        passwordHash: passHash,
        role: USER_ROLES.INSTITUTION_ADMIN,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Priya',
          lastName: 'Deshmukh',
          fullName: 'Priya Deshmukh',
          location: {},
          skills: [],
          socialLinks: {},
        },
      }); 

      const alumni = await UserModel.create({
        tenantId: tenant._id,
        email: 'alum@horizon.edu',
        passwordHash: passHash,
        role: USER_ROLES.ALUMNI,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Vikram',
          lastName: 'Seth',
          fullName: 'Vikram Seth',
          company: 'Atlassian',
          jobTitle: 'Senior Engineer',
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      const student = await UserModel.create({
        tenantId: tenant._id,
        email: 'stud@horizon.edu',
        passwordHash: passHash,
        role: USER_ROLES.STUDENT,
        membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
        profile: {
          firstName: 'Neha',
          lastName: 'Kulkarni',
          fullName: 'Neha Kulkarni',
          department: 'Computer Science',
          graduationYear: 2027,
          location: {},
          skills: [],
          socialLinks: {},
        },
      });

      adminToken = signAccessToken({
        sub: admin._id.toString(),
        tenantId: tenant._id.toString(),
        role: USER_ROLES.INSTITUTION_ADMIN,
        tokenVersion: 0,
      });

      alumniToken = signAccessToken({
        sub: alumni._id.toString(),
        tenantId: tenant._id.toString(),
        role: USER_ROLES.ALUMNI,
        tokenVersion: 0,
      });
      studentToken = signAccessToken({
        sub: student._id.toString(),
        tenantId: tenant._id.toString(),
        role: USER_ROLES.STUDENT,
        tokenVersion: 0,
      });
    });
  });

  it('supports alumni job postings, student referral applications, and poster applicant review', async () => {
    // 1. Student cannot post jobs (403)
    const forbiddenJob = await request(app)
      .post('/api/v1/jobs')
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Backend Intern',
        company: 'Acme',
        location: 'Remote',
        jobType: 'INTERNSHIP',
        workMode: 'REMOTE',
        description: 'Summer internship working on distributed backend services.',
      });
    expect(forbiddenJob.status).toBe(403);

    // 2. Alumni posts an internship with referral available
    const postRes = await request(app)
      .post('/api/v1/jobs')
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${alumniToken}`)
      .send({
        title: 'Software Engineering Intern',
        company: 'Atlassian',
        location: 'Bengaluru',
        jobType: 'INTERNSHIP',
        workMode: 'HYBRID',
        description: 'Build scalable cloud collaboration tools with our platform engineering team.',
        skills: ['TypeScript', 'React'],
        referralAvailable: true,
      });
    expect(postRes.status).toBe(201);
    const jobId = postRes.body.data.id;

    // 3. Student applies / requests referral
    const applyRes = await request(app)
      .post(`/api/v1/jobs/${jobId}/apply`)
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        note: 'Hi Vikram! I have built two full-stack TypeScript projects and would love a referral.',
      });
    expect(applyRes.status).toBe(201);

    // 4. Alumni views applicants
    const appsRes = await request(app)
      .get(`/api/v1/jobs/${jobId}/applications`)
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${alumniToken}`);
    expect(appsRes.status).toBe(200);
    expect(appsRes.body.data).toHaveLength(1);
    expect(appsRes.body.data[0].applicant.fullName).toBe('Neha Kulkarni');
  });

  it('creates institution events and enforces RSVP capacity', async () => {
    const startsAt = new Date(Date.now() + 86400000).toISOString();
    const endsAt = new Date(Date.now() + 90000000).toISOString();

    const createRes = await request(app)
      .post('/api/v1/events')
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Annual Alumni Tech Summit',
        description: 'Panel discussion and networking session with alumni leaders across tech.',
        mode: 'HYBRID',
        locationOrLink: 'Main Auditorium & Zoom',
        startsAt,
        endsAt,
        maxAttendees: 1,
      });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.data.id;

    // Student RSVPs GOING -> fills maxAttendees (1/1)
    const rsvp1 = await request(app)
      .post(`/api/v1/events/${eventId}/rsvp`)
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ status: 'GOING' });
    expect(rsvp1.status).toBe(200);
    expect(rsvp1.body.data.goingCount).toBe(1);

    // Alumni tries to RSVP GOING -> blocked because capacity is 1
    const rsvp2 = await request(app)
      .post(`/api/v1/events/${eventId}/rsvp`)
      .set('X-Tenant-Slug', 'horizon-inst')
      .set('Authorization', `Bearer ${alumniToken}`)
      .send({ status: 'GOING' });
    expect(rsvp2.status).toBe(400);
  });
});