# AlumniNet — REST API & Socket.IO Specification
> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Base Path:** `/api/v1`
> **OpenAPI / Swagger UI:** `/api/v1/docs`
---
## 1. API Design Standards
### 1.1 Headers & Context
- **Tenant Identification (all institution endpoints):** Host subdomain (`<slug>.alumninet.app`) or `X-Tenant-Slug: <slug>`.
- **Authentication:** `Authorization: Bearer <accessToken>` (`15m` JWT).
- **Refresh Cookie:** `refreshToken` in `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`.
### 1.2 Standard Response Envelopes
**Success:**
```json
{
  "success": true,
  "data": { "id": "..." },
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 142,
    "totalPages": 8,
    "nextCursor": null
  },
  "requestId": "req_01J..."
}
```
> Messaging & Notifications use **cursor pagination** (`cursor`, `limit`). Directory, Connections, Jobs, Events, and Admin tables use **page/limit** (`limit <= 50`).
**Error:**
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_TENANT_MISMATCH",
    "message": "Token does not belong to the requested institution.",
    "details": []
  },
  "requestId": "req_01J..."
}
```
---
## 2. Endpoint Inventory (All 15 Modules)
### 2.1 Health & Tenant Discovery
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health/live` | Public | Liveness check (`200 OK`). |
| `GET` | `/health/ready` | Public | Readiness check (pings MongoDB Atlas & optional Redis). |
| `GET` | `/tenants/public/resolve` | Public (Host / `X-Tenant-Slug`) | Public institution branding, feature flags, and registration domain policy. |
### 2.2 Super Admin & Platform Management (`/api/v1/platform/*`)
*Requires `SUPER_ADMIN` role.*
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/platform/tenants` | List all institutions with subscription status, plan, and active user count. |
| `POST` | `/platform/tenants` | Provision a new institution + initial `Subscription` + `INSTITUTION_ADMIN` invite. |
| `PATCH` | `/platform/tenants/:tenantId` | Suspend/reactivate tenant or update domain configuration. |
| `GET` | `/platform/plans` | List all SaaS `SubscriptionPlan` tiers. |
| `POST` | `/platform/plans` | Create a subscription plan. |
| `PATCH` | `/platform/plans/:planId` | Update plan pricing, quotas, or feature entitlements. |
| `PATCH` | `/platform/tenants/:tenantId/subscription` | Override tenant plan, trial extension, or custom enterprise quotas. |
| `GET` | `/platform/analytics` | Cross-tenant SaaS KPIs (MRR estimate, active institutions, verified member totals, storage usage). |

### 2.3 Authentication & Authorization (`/api/v1/auth/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public (Tenant) | Register as `ALUMNI` or `STUDENT`; triggers verification email via Resend. |
| `POST` | `/auth/verify-email` | Public (Tenant) | Consumes verification token; sets `ACTIVE` (if domain auto-approved) or `PENDING_APPROVAL`. |
| `POST` | `/auth/login` | Public (Tenant) | Returns `accessToken` + sets rotating `refreshToken` cookie. |
| `POST` | `/auth/refresh` | Cookie | Rotates refresh token; revokes token family on replay. |
| `POST` | `/auth/logout` | Authenticated | Revokes refresh token family and clears cookie. |
| `POST` | `/auth/forgot-password` | Public (Tenant) | Sends password reset email via Resend (non-enumerating response). |
| `POST` | `/auth/reset-password` | Public (Tenant) | Updates password, increments `tokenVersion`, revokes all refresh tokens. |
| `POST` | `/auth/accept-invite` | Public (Tenant) | Completes admin-invited onboarding. |
| `GET` | `/auth/me` | Authenticated | Returns current user, role, `membershipStatus`, and active permissions. |
### 2.4 Student & Alumni Management (`/api/v1/verification/*`, `/api/v1/admin/*`)
| Method | Endpoint | Role / Status | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/verification/submit` | `PENDING_APPROVAL` | Submit graduation year, department, roll number, and optional private proof doc. |
| `GET` | `/verification/status` | Authenticated | Check verification queue status and reviewer feedback. |
| `GET` | `/admin/verifications` | `INSTITUTION_ADMIN` | List pending/reviewed onboarding requests. |
| `POST` | `/admin/verifications/:id/approve` | `INSTITUTION_ADMIN` | Approve member (`ACTIVE`), enforce seat quota, log audit event, send Resend email. |
| `POST` | `/admin/verifications/:id/reject` | `INSTITUTION_ADMIN` | Reject request with reason; send Resend email. |
| `GET` | `/admin/users` | `INSTITUTION_ADMIN` | Search/filter all institution users (`ACTIVE`, `PENDING`, `SUSPENDED`). |
| `PATCH` | `/admin/users/:userId/status` | `INSTITUTION_ADMIN` | Suspend or reactivate user (revokes tokens + emits `session:revoked`). |
| `POST` | `/admin/users/import-csv` | `INSTITUTION_ADMIN` | Bulk invite/import alumni & students via validated CSV (max 1,000 rows/batch). |
### 2.5 Uploads (Cloudinary Signed Direct Upload)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/uploads/signature` | Authenticated | Issue short-lived upload signature scoped to `alumninet/<tenantId>/<purpose>/<userId>`. |
| `GET` | `/uploads/signed-url` | `INSTITUTION_ADMIN` or authorized owner/recruiter | Issue 5-minute signed URL for private resumes or verification IDs. |
### 2.6 User Profiles & Alumni Directory
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/users/me/export` | `ACTIVE` member | Export personal profile & activity summary (JSON). |
| `DELETE` | `/users/me` | `ACTIVE` member | Soft-delete & anonymize own account; revoke active sessions. |
| `PATCH` | `/users/me/profile` | `ACTIVE` member | Update academic, career, skills, bio, avatar, and social links. |
| `PATCH` | `/users/me/privacy` | `ACTIVE` member | Update email visibility, `dmPolicy`, and profile visibility. |
| `PATCH` | `/users/me/notifications` | `ACTIVE` member | Update email notification preferences. |
| `PATCH` | `/users/me/mentorship-settings` | `ALUMNI` | Opt in/out as mentor, set `maxMentees` and topics. |
| `GET` | `/directory` | `ACTIVE` member | Advanced search (`q`, `role`, `graduationYear`, `department`, `company`, `industry`, `country`, `skills`, `isMentor`). |
| `GET` | `/directory/:userId` | `ACTIVE` member | View member profile (respects `privacy` and returns `connectionStatus`). |
### 2.7 Networking & Connections (`/api/v1/connections/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/connections` | `ACTIVE` member | List accepted connections with search/filter. |
| `GET` | `/connections/requests` | `ACTIVE` member | List incoming and outgoing `PENDING` connection requests. |
| `GET` | `/connections/suggestions` | `ACTIVE` member | Suggest peers by shared department, graduation year, industry, or mutual connections. |
| `POST` | `/connections/requests` | `ACTIVE` member | Send connection request (`recipientId`, optional `note`). |
| `PATCH` | `/connections/requests/:connectionId/respond` | Recipient | `ACCEPT` or `DECLINE` request; sends notification on accept. |
| `DELETE` | `/connections/:connectionId` | Participant | Withdraw pending request or remove existing connection. |
| `POST` | `/connections/:userId/block` | `ACTIVE` member | Block user from connecting or messaging. |
### 2.8 Real-Time Messaging (`/api/v1/conversations/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/conversations` | `ACTIVE` member | List conversations sorted by `lastMessage.sentAt`. |
| `POST` | `/conversations/direct` | `ACTIVE` member | Get or create 1:1 thread (enforces recipient's `dmPolicy`, block status, and daily cold-DM rate limit). |
| `GET` | `/conversations/:id/messages` | Participant | Cursor-paginated message history. |
| `POST` | `/conversations/:id/messages` | Participant | REST fallback to send message + broadcast via Socket.IO. |
| `PATCH` | `/conversations/:id/read` | Participant | Update read cursor. |
### 2.9 Mentorship Management (`/api/v1/mentorship/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/mentors` | `ACTIVE` member | Filterable mentor catalog (`topic`, `department`, `company`, `availableOnly`). |
| `POST` | `/mentorship/requests` | `ALUMNI` or `STUDENT` | Request mentorship from an eligible `ALUMNI` mentor. |
| `GET` | `/mentorship/requests` | `ACTIVE` member | List incoming (mentor) and outgoing (mentee) requests. |
| `PATCH` | `/mentorship/requests/:id/respond` | Mentor owner | Accept (checks `activeMenteeCount < maxMentees`, creates mentorship thread) or Decline. |
| `PATCH` | `/mentorship/requests/:id/complete` | Mentor or Mentee | Mark mentorship `COMPLETED` or `CANCELLED`, freeing capacity. |
| `GET` | `/mentorship/:id/sessions` | Mentor or Mentee | List mentorship sessions. |
| `POST` | `/mentorship/:id/sessions` | Mentor or Mentee | Schedule session with agenda and meeting link. |
| `PATCH` | `/mentorship/sessions/:sessionId` | Mentor or Mentee | Add session notes or mark completed/cancelled. |
### 2.10 Jobs & Internship Portal (`/api/v1/jobs/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/jobs` | `ACTIVE` member | Filter approved open jobs (`q`, `jobType`, `workMode`, `experienceLevel`, `referralAvailable`). |
| `POST` | `/jobs` | `INSTITUTION_ADMIN` or `ALUMNI` | Post job/internship (`PENDING_APPROVAL` or `APPROVED` per tenant policy). |
| `GET` | `/jobs/:jobId` | `ACTIVE` member | Job detail view. |
| `PATCH` | `/jobs/:jobId` | Job owner or `INSTITUTION_ADMIN` | Update or close listing. |
| `PATCH` | `/jobs/:jobId/approval` | `INSTITUTION_ADMIN` | Approve or reject pending job listing. |
| `POST` | `/jobs/:jobId/apply` | `ALUMNI` or `STUDENT` | Submit application with private resume asset. |
| `GET` | `/jobs/:jobId/applications` | Job owner or `INSTITUTION_ADMIN` | List applicants for a job. |
| `GET` | `/jobs/my-applications` | `ALUMNI` or `STUDENT` | View own submitted applications and statuses. |
| `PATCH` | `/jobs/applications/:appId/status` | Job owner | Update status (`SHORTLISTED`, `REJECTED`, `HIRED`); notifies applicant. |
### 2.11 Event Management (`/api/v1/events/*`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/events` | `ACTIVE` member | Filter upcoming/past events (`eventType`, `format`, `from`, `to`). |
| `POST` | `/events` | `INSTITUTION_ADMIN` | Create event. |
| `GET` | `/events/:eventId` | `ACTIVE` member | Event detail + current user's RSVP status. |
| `PATCH` | `/events/:eventId` | `INSTITUTION_ADMIN` | Update or cancel event. |
| `PUT` | `/events/:eventId/rsvp` | `ACTIVE` member | Set RSVP (`GOING`, `INTERESTED`, `CANCELLED`); enforces capacity + FIFO waitlist promotion + Resend confirmation. |
| `GET` | `/events/:eventId/ics` | `ACTIVE` member | Download `.ics` calendar file. |
| `POST` | `/events/:eventId/checkin` | `INSTITUTION_ADMIN` | Record attendee check-in. |
### 2.12 Notifications, Institution Settings, Subscriptions & Analytics
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/notifications` | `ACTIVE` member | Cursor-paginated notifications + `unreadCount`. |
| `PATCH` | `/notifications/:id/read` | Owner | Mark notification read. |
| `PATCH` | `/notifications/read-all` | `ACTIVE` member | Mark all read. |
| `POST` | `/reports` | `ACTIVE` member | Report abusive user, job, or message. |
| `GET` | `/admin/reports` | `INSTITUTION_ADMIN` | List moderation reports. |
| `PATCH` | `/admin/reports/:id/resolve` | `INSTITUTION_ADMIN` | Resolve report with audit log. |
| `GET` | `/tenant/settings` | `INSTITUTION_ADMIN` | Get full institution settings & branding. |
| `PATCH` | `/tenant/settings` | `INSTITUTION_ADMIN` | Update branding, email domains, and policies. |
| `GET` | `/subscription` | `INSTITUTION_ADMIN` | View current plan, usage quotas, and entitlements. |
| `GET` | `/subscription/plans` | `INSTITUTION_ADMIN` | View available plans for upgrade/downgrade. |
| `POST` | `/subscription/change-plan` | `INSTITUTION_ADMIN` | Switch plan / billing cycle (records invoice & audit log). |
| `GET` | `/subscription/invoices` | `INSTITUTION_ADMIN` | List tenant billing invoices. |
| `GET` | `/analytics/overview` | `INSTITUTION_ADMIN` | Institutional KPIs (growth, batch/industry stats, mentorships, jobs, events). |
| `GET` | `/analytics/export` | `INSTITUTION_ADMIN` | Export institutional analytics report (`csv` or `json`, plan-gated). |
| `GET` | `/audit-logs` | `INSTITUTION_ADMIN` | Paginated immutable audit logs for the institution. |
---
## 3. Real-Time Socket.IO Contract
**Handshake:** `io(API_URL, { auth: { token: accessToken }, extraHeaders: { 'X-Tenant-Slug': slug } })`
### Client → Server
- `conversation:join` `{ conversationId }` — Verifies `tenantId` & participant membership before joining `tenant:${tenantId}:conv:${conversationId}`.
- `conversation:leave` `{ conversationId }`
- `message:send` `{ conversationId, body, attachments?, clientTempId }` — Persists message, updates `lastMessage`, emits `message:new` & `notification:new`, returns ack `{ ok, message }`.
- `typing:start` / `typing:stop` `{ conversationId }`
- `message:read` `{ conversationId, readAt }`
### Server → Client
- `message:new` `{ message, clientTempId }`
- `typing:update` `{ conversationId, userId, isTyping }`
- `conversation:read_receipt` `{ conversationId, userId, readAt }`
- `notification:new` `{ notification, unreadCount }`
- `presence:update` `{ userId, status: 'ONLINE' | 'OFFLINE' }`
- `session:revoked` `{ reason }`