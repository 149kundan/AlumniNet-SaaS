import mongoose from 'mongoose';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MEMBERSHIP_STATUSES, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { hashPassword } from '../../src/core/security/password.js';
import {
  ConversationModel,
  DirectMessageModel,
} from '../../src/modules/messaging/messaging.model.js';
import { NotificationModel } from '../../src/modules/notifications/notification.model.js';
import { TenantModel } from '../../src/modules/tenants/tenant.model.js';
import { UserModel } from '../../src/modules/users/user.model.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

describe('Phase 6: Real-Time Messaging & In-App Notifications', () => {
  let mongoServer: MongoMemoryServer;
  const app = createApp();

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) await mongoServer.stop();
  });

  beforeEach(async () => {
    await tenantContext.run(
      { requestId: 'messaging-notifications-setup', allowCrossTenant: true },
      async () => {
        await Promise.all([
          TenantModel.deleteMany({}),
          UserModel.deleteMany({}),
          ConversationModel.deleteMany({}),
          DirectMessageModel.deleteMany({}),
          NotificationModel.deleteMany({}),
        ]);
      },
    );
  });

  async function seedMember(params: {
    tenantId: string;
    email: string;
    firstName: string;
    lastName: string;
    role?: string;
  }) {
    const passwordHash = await hashPassword('Password123!');
    return tenantContext.run(
      { requestId: 'seed-member', tenantId: params.tenantId },
      async () =>
        UserModel.create({
          tenantId: params.tenantId,
          email: params.email,
          passwordHash,
          role: params.role ?? USER_ROLES.ALUMNI,
          membershipStatus: MEMBERSHIP_STATUSES.ACTIVE,
          emailVerifiedAt: new Date(),
          verifiedAt: new Date(),
          profile: {
            firstName: params.firstName,
            lastName: params.lastName,
            fullName: `${params.firstName} ${params.lastName}`,
            headline: 'Software Engineer',
            company: 'Acme Corp',
          },
        }),
    );
  }

  async function loginAs(slug: string, email: string): Promise<string> {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Tenant-Slug', slug)
      .send({ email, password: 'Password123!' });
    expect(res.status).toBe(200);
    return res.body.data.accessToken as string;
  }

  it('creates 1:1 threads, exchanges messages, triggers notifications, and isolates tenants', async () => {
    const { alpha, beta } = await tenantContext.run(
      { requestId: 'seed-tenants', allowCrossTenant: true },
      async () => {
        const alphaTenant = await TenantModel.create({
          name: 'Alpha University',
          slug: 'alpha-u',
          allowedEmailDomains: ['alpha.edu'],
          autoApproveDomainUsers: true,
        });
        const betaTenant = await TenantModel.create({
          name: 'Beta Institute',
          slug: 'beta-i',
          allowedEmailDomains: ['beta.edu'],
          autoApproveDomainUsers: true,
        });
        return { alpha: alphaTenant, beta: betaTenant };
      },
    );

    const alice = await seedMember({
      tenantId: alpha._id.toString(),
      email: 'alice@alpha.edu',
      firstName: 'Alice',
      lastName: 'Alumni',
      role: USER_ROLES.ALUMNI,
    });
    const bob = await seedMember({
      tenantId: alpha._id.toString(),
      email: 'bob@alpha.edu',
      firstName: 'Bob',
      lastName: 'Student',
      role: USER_ROLES.STUDENT,
    });
    const outsider = await seedMember({
      tenantId: beta._id.toString(),
      email: 'charlie@beta.edu',
      firstName: 'Charlie',
      lastName: 'Outsider',
    });

    const aliceToken = await loginAs('alpha-u', 'alice@alpha.edu');
    const bobToken = await loginAs('alpha-u', 'bob@alpha.edu');
    const outsiderToken = await loginAs('beta-i', 'charlie@beta.edu');

    // 1. Bob cannot message Charlie across tenants
    const crossTenantRes = await request(app)
      .post('/api/v1/messages/threads')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        recipientId: outsider._id.toString(),
        initialMessage: 'Hello across tenants?',
      });
    expect(crossTenantRes.status).toBe(404);

    // 2. Bob starts a thread with Alice and sends an initial message
    const startRes = await request(app)
      .post('/api/v1/messages/threads')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({
        recipientId: alice._id.toString(),
        initialMessage: 'Hi Alice! Would love advice on backend roles.',
      });
    expect(startRes.status).toBe(201);
    const threadId = startRes.body.data.threadId as string;
    expect(threadId).toBeTruthy();

    // 3. Alice sees 1 unread message in her thread list & 1 unread notification
    const aliceThreadsRes = await request(app)
      .get('/api/v1/messages/threads')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceThreadsRes.status).toBe(200);
    expect(aliceThreadsRes.body.data).toHaveLength(1);
    expect(aliceThreadsRes.body.data[0].unreadCount).toBe(1);

    const aliceNotifRes = await request(app)
      .get('/api/v1/notifications')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(aliceNotifRes.status).toBe(200);
    expect(aliceNotifRes.body.data.unreadCount).toBe(1);
    expect(aliceNotifRes.body.data.items[0].title).toContain('Bob Student');

    // 4. Outsider in Beta tenant cannot read Alpha's thread
    const snoopRes = await request(app)
      .get(`/api/v1/messages/threads/${threadId}/messages`)
      .set('X-Tenant-Slug', 'beta-i')
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(snoopRes.status).toBe(404);

    // 5. Alice opens the thread (marks message read) and replies
    const readMsgsRes = await request(app)
      .get(`/api/v1/messages/threads/${threadId}/messages`)
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(readMsgsRes.status).toBe(200);
    expect(readMsgsRes.body.data).toHaveLength(1);

    const replyRes = await request(app)
      .post(`/api/v1/messages/threads/${threadId}/messages`)
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ body: 'Happy to help, Bob! Send over your resume.' });
    expect(replyRes.status).toBe(201);

    // 6. Alice marks all notifications as read
    const markAllRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(markAllRes.status).toBe(200);

    const afterMarkRes = await request(app)
      .get('/api/v1/notifications')
      .set('X-Tenant-Slug', 'alpha-u')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(afterMarkRes.body.data.unreadCount).toBe(0);
  });
});