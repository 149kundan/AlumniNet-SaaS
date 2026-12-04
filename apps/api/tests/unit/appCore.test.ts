import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { hasPermission, PERMISSIONS, USER_ROLES } from '@alumninet/shared';
import { createApp } from '../../src/app.js';

describe('Core API App & RBAC Matrix', () => {
  const app = createApp();

  it('responds on /api/v1/health/live with requestId header and envelope', async () => {
    const res = await request(app).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('alive');
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });

  it('returns standardized 404 JSON error envelope on unknown routes', async () => {
    const res = await request(app).get('/api/v1/nonexistent-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.requestId).toBeTruthy();
  });

  it('enforces the 4-role RBAC permission matrix correctly', () => {
    expect(hasPermission(USER_ROLES.SUPER_ADMIN, PERMISSIONS.PLATFORM_TENANTS_MANAGE)).toBe(true);
    expect(hasPermission(USER_ROLES.INSTITUTION_ADMIN, PERMISSIONS.PLATFORM_TENANTS_MANAGE)).toBe(false);
    expect(hasPermission(USER_ROLES.INSTITUTION_ADMIN, PERMISSIONS.USERS_VERIFY_AND_MANAGE)).toBe(true);
    expect(hasPermission(USER_ROLES.ALUMNI, PERMISSIONS.MENTORSHIP_OFFER)).toBe(true);
    expect(hasPermission(USER_ROLES.STUDENT, PERMISSIONS.MENTORSHIP_OFFER)).toBe(false);
    expect(hasPermission(USER_ROLES.STUDENT, PERMISSIONS.MENTORSHIP_REQUEST)).toBe(true);
    expect(hasPermission(USER_ROLES.STUDENT, PERMISSIONS.JOBS_CREATE)).toBe(false);
  });
});
