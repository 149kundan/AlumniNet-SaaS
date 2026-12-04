# AlumniNet — Project Overview, Requirements & Risk Analysis

> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Product Type:** Production-Oriented Multi-Tenant SaaS Platform

---

## 1. Product Vision & Scope

**AlumniNet** is a multi-tenant B2B2C SaaS platform that connects educational institutions, alumni, students, and administrators inside isolated institutional workspaces.

Each educational institution (**Tenant**) operates its own logically isolated environment containing its members, profiles, connections, real-time messages, mentorship programs, job/internship opportunities, events, notifications, analytics, and subscription entitlements.

A global **Super Admin** control plane manages institution onboarding, SaaS subscription plans, feature entitlements, tenant health, and platform-level analytics without compromising per-institution isolation.

---

## 2. User Roles & Permission Matrix

AlumniNet defines **4 core roles** combined with an orthogonal **Membership Lifecycle Status** and **Resource Ownership checks**.

### 2.1 Role Definitions

| Role | Scope | Description |
| :--- | :--- | :--- |
| **`SUPER_ADMIN`** | Platform (Global) | SaaS operator. Creates/manages institutions, subscription plans, billing/entitlements, platform analytics, and global system health. Cannot silently mix into tenant workspaces without explicit, audited administrative actions. |
| **`INSTITUTION_ADMIN`** | Single Institution | College/university administrator. Manages institution branding, domain auto-approval rules, student/alumni verification, user suspensions, CSV imports, jobs/events moderation, subscription upgrades, and institutional analytics/reports. |
| **`ALUMNI`** | Single Institution | Verified graduate. Full access to directory, peer connections, real-time messaging, offering/receiving mentorship, posting/applying to jobs & referrals, event RSVPs, and notifications. |
| **`STUDENT`** | Single Institution | Verified current student. Access to directory (subject to institutional/member privacy), connection requests, messaging, requesting mentorship, applying to internships/jobs, event RSVPs, and notifications. |

### 2.2 Membership Lifecycle Statuses
Every institution-scoped user carries `membershipStatus`:
- `PENDING_EMAIL` — Registered; awaiting email verification via Resend.
- `PENDING_APPROVAL` — Email verified; awaiting `INSTITUTION_ADMIN` approval (when email domain does not match institutional auto-approve domains).
- `ACTIVE` — Verified member; role permissions apply.
- `SUSPENDED` — Suspended by `INSTITUTION_ADMIN` or `SUPER_ADMIN`; active sessions revoked immediately.
- `REJECTED` — Onboarding verification denied with recorded reason.

### 2.3 RBAC Permission Matrix (`resource:action`)

| Capability / Permission | `SUPER_ADMIN` | `INSTITUTION_ADMIN` | `ALUMNI` | `STUDENT` |
| :--- | :---: | :---: | :---: | :---: |
| `platform:tenants:manage` | Yes | No | No | No |
| `platform:plans:manage` | Yes | No | No | No |
| `platform:analytics:read` | Yes | No | No | No |
| `tenant:settings:manage` | No | Yes | No | No |
| `tenant:subscription:manage` | Yes (override) | Yes (own tenant) | No | No |
| `tenant:analytics:read` | Platform summary | Yes | No | No |
| `tenant:audit:read` | Platform | Yes | No | No |
| `users:verify_and_manage` | No | Yes | No | No |
| `users:import_csv` | No | Yes | No | No |
| `directory:search` | No | Yes | Yes | Yes |
| `profile:manage:own` | Yes | Yes | Yes | Yes |
| `connections:manage` | No | Yes | Yes | Yes |
| `messaging:use` | No | Yes | Yes | Yes |
| `mentorship:offer` | No | No | Yes | No |
| `mentorship:request` | No | No | Yes | Yes |
| `jobs:create` | No | Yes | Yes | No |
| `jobs:approve` | No | Yes | No | No |
| `jobs:apply` | No | No | Yes | Yes |
| `events:create_and_manage` | No | Yes | No | No |
| `events:rsvp` | No | Yes | Yes | Yes |
| `notifications:manage:own` | Yes | Yes | Yes | Yes |

---

## 3. Core Modules (15 Modules)

| # | Module | Primary Responsibilities | Key Dependencies |
| :---: | :--- | :--- | :--- |
| 1 | **Authentication & Authorization** | Register, login, Argon2id hashing, 15m JWT access token, rotating `HttpOnly` refresh token with reuse detection, RBAC + tenant-binding guards, password reset & email verification. | Tenants, Email (Resend), AuditLog |
| 2 | **Multi-Tenant Institution Management** | Tenant resolution (subdomain / `X-Tenant-Slug`), branding (logo, colors), email domain policies, feature flags, quota checks. | Subscriptions, Cloudinary |
| 3 | **Student & Alumni Management** | Onboarding verification queue (manual + domain auto-approve), proof document review, CSV bulk invite/import, role & status management. | Auth, Tenants, Cloudinary, Resend, AuditLog |
| 4 | **User Profiles** | Academic history (batch, degree, department), career history (company, title, industry), skills, social links, avatar/cover, privacy preferences. | Users, Cloudinary |
| 5 | **Alumni Directory & Advanced Search** | Multi-facet filtering (graduation year, department, company, industry, location, skills, role, mentor availability) + full-text search respecting privacy flags. | Users/Profiles, Tenants |
| 6 | **Networking & Connections** | Send/accept/decline/withdraw connection requests, mutual connection discovery, remove/block connection, connection-gated messaging option. | Users, Notifications, Messaging |
| 7 | **Real-Time Messaging** | 1:1 direct & mentorship threads via Socket.IO + REST history, typing indicators, read receipts, online presence, anti-spam DM controls. | Connections, Mentorship, Notifications, Redis (optional adapter) |
| 8 | **Mentorship Management** | Alumni mentor opt-in (capacity & topics), structured mentorship requests, accept/decline/complete state machine, session scheduling & notes. | Users, Connections/Messaging, Notifications, Resend |
| 9 | **Jobs & Internship Portal** | Full-time, internship, contract & referral listings, optional admin approval workflow, filterable board, in-app resume applications & status tracking. | Users, Cloudinary, Notifications |
| 10 | **Event Management** | Virtual/in-person/hybrid events, capacity limits, FIFO waitlist promotion, RSVPs, `.ics` calendar export, Resend reminders, attendance check-in. | Users, Cloudinary, Resend, Notifications |
| 11 | **Notifications** | Unified in-app notification feed + unread counter + Socket.IO real-time push + user notification preferences + transactional email triggers. | Socket.IO, Resend |
| 12 | **Institution Admin Dashboard** | Verification queue, member table, bulk CSV invites, job/content moderation, institutional KPIs, reports, audit logs, branding settings. | Analytics, Users, Jobs, Events, AuditLog |
| 13 | **Super Admin Dashboard** | Tenant provisioning, status control (active/suspended), subscription plan catalog management, platform-wide KPIs & health monitoring. | Tenants, Subscriptions, Analytics |
| 14 | **SaaS Subscription Management** | Plan tiers (`STARTER`, `GROWTH`, `ENTERPRISE`), seat/storage/feature entitlements, trial/billing cycle state, usage metering, upgrade/downgrade & invoice history. | Tenants, AuditLog, Resend |
| 15 | **Analytics & Reporting** | MongoDB aggregation pipelines for member growth, verified ratios, batch/industry/geo distribution, mentorship match rates, job conversion, event turnout, CSV/JSON report export. | Users, Mentorship, Jobs, Events, Subscriptions |

---

## 4. Missing Requirements Identified & Architectural Recommendations

The initial brief defines the core domain well, but several production-SaaS details were unspecified. Below are the gaps identified and the recommended decisions:

| Area | Missing Requirement | Recommended Architectural Decision |
| :--- | :--- | :--- |
| **Tenant Identification** | How the system knows which institution a user is visiting before login. | Support **subdomain resolution** (`<slug>.alumninet.app`) in production and `X-Tenant-Slug` header in development/API clients, plus a public `/tenants/public/resolve` endpoint for pre-login branding. |
| **Alumni Verification Policy** | How institutions prevent fake alumni/student signups. | Hybrid model per tenant: **Auto-approve** when verified email matches `allowedEmailDomains`, otherwise route to **Admin Verification Queue** (`VerificationRequest`) with graduation year, roll number, and optional private Cloudinary proof upload. |
| **Billing & Payment Gateway** | Whether SaaS subscriptions integrate live Stripe billing or start with entitlement management. | Design `Subscription` + `SubscriptionPlan` + `BillingInvoice` around a provider-agnostic `BillingProvider` interface (supporting manual/enterprise invoicing & simulated/webhook lifecycle in v1, cleanly pluggable into Stripe Checkout/Webhooks without schema rewrites). |
| **Messaging Anti-Spam & Privacy** | Whether any student can cold-DM any alumni indefinitely. | Default `privacy.dmPolicy`: `'CONNECTIONS_ONLY' | 'ANY_MEMBER' | 'NO_STUDENTS'`, paired with daily new-thread rate limits so alumni are protected from unsolicited bulk DMs. |
| **Multi-Institution Users** | Whether someone who did B.Tech at College A and MBA at College B can use the same email. | Compound unique index `{ tenantId: 1, email: 1 }` instead of global unique `email`. Each institution membership has its own isolated user record, profile, and password/session. |
| **Delegated Moderation** | Whether large universities need staff below `INSTITUTION_ADMIN`. | Keep RBAC strictly to the 4 core roles (`SUPER_ADMIN`, `INSTITUTION_ADMIN`, `ALUMNI`, `STUDENT`) for simplicity in v1; if staff delegation is needed later, add scoped capability flags rather than complicating the core role hierarchy. |
| **Data Export & Account Deletion** | GDPR / institutional compliance for member departure. | Provide self-service profile data export (JSON) and soft-delete/anonymization workflow (`deletedAt` + PII scrubbing) that preserves aggregate analytics without breaking thread references. |

---

## 5. Potential Technical Challenges & Risks

| Risk / Challenge | Impact | Likelihood | Mitigation Strategy |
| :--- | :--- | :---: | :--- |
| **Cross-Tenant Data Leakage (IDOR / Missing Filter)** | Critical security breach | Medium | Defense-in-depth: `resolveTenant` -> JWT `tenantId` binding -> `AsyncLocalStorage` + Mongoose `tenantIsolationPlugin` failing closed on missing `tenantId` -> mandatory Vitest/Playwright cross-tenant isolation tests. |
| **Socket.IO Multi-Instance State Divergence** | Messages/notifications missed when scaling >1 API instance | Medium | Abstract emissions behind `ISocketEmitter`. Run single-instance in-memory in dev/early prod; enable `@socket.io/redis-adapter` + Redis when horizontal scaling (>1 API replica) is required. |
| **Refresh Token Race Conditions Across Browser Tabs** | Users randomly logged out when 2 tabs refresh simultaneously | High | Implement a short grace window (e.g., 10 seconds) for recently rotated parent tokens before triggering reuse revocation, and deduplicate concurrent refresh calls in the frontend `httpClient`. |
| **Unbounded Document Growth in MongoDB** | Hitting 16 MB BSON limit on popular posts, events, or chats | High | Store `messages`, `event_rsvps`, `job_applications`, and `connections` in separate top-level collections with `tenantId`-prefixed indexes and atomic `$inc` counters on parent docs. |
| **Directory Search Latency & Cost on Large Alumni Bases** | Slow faceted queries at 50k+ alumni per tenant | Medium | Lead every compound index with `tenantId`, enforce `limit <= 50`, project only card fields in list queries, and use MongoDB `$text` index (or Atlas Search `$search` when needed). |
| **CSV Bulk Import Partial Failures & Memory Spikes** | Timeouts or half-imported batches during onboarding | Medium | Cap CSV import batch size (e.g., 1,000 rows/request), stream-parse rows, validate with Zod per row, execute idempotent upserts, and return row-level success/error summaries. |
| **Orphaned Cloudinary Assets** | Wasted storage quota when users abandon forms after uploading | Low–Med | Tag temporary uploads or verify/track asset `publicId`s on save; run periodic cleanup or delete old asset on avatar/resume replacement. |
| **Email Deliverability & Rate Limits (Resend)** | Verification/reset emails landing in spam or failing bursts | Medium | Verify SPF/DKIM/DMARC on sending domain, decouple non-critical notifications from HTTP response latency, and log delivery failures cleanly. |
