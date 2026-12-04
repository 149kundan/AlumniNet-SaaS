# AlumniNet — Phased Development Roadmap & Verification Plan

> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Delivery Rule:** Every phase ships real backend APIs, MongoDB persistence, frontend UI, and automated tests—never stubbed features or fake data.

---

## 1. Phase Dependency Overview

```text
Phase 0 (Monorepo, Shared Contracts, Core Infra, Logging/Health)
   │
   ▼
Phase 1 (Multi-Tenancy, Subscriptions/Entitlements Base, Auth, 4-Role RBAC, Resend)
   │
   ▼
Phase 2 (Cloudinary Signed Uploads, Onboarding Verification, Profiles & Alumni Directory)
   │
   ├──────────────────────────┬──────────────────────────┐
   ▼                          ▼                          ▼
Phase 3A (Connections)  Phase 3B (Mentorship)   Phase 3C (Jobs & Events)
   │                          │                          │
   └──────────────────────────┼──────────────────────────┘
                              ▼
             Phase 4 (Socket.IO Messaging, Notifications & Optional Redis Adapter)
                              │
                              ▼
       Phase 5 (Institution Admin Dashboard, Super Admin Dashboard, Billing & Analytics)
                              │
                              ▼
       Phase 6 (Swagger Audit, Playwright E2E, Security & Performance Hardening)
```

---

## 2. Phase Details & Exit Gates

### Phase 0: Monorepo Bootstrap & Core Infrastructure
- **Shared (`packages/shared`):** 4-role RBAC matrix (`SUPER_ADMIN`, `INSTITUTION_ADMIN`, `ALUMNI`, `STUDENT`), membership statuses, plan tier constants, error codes, and base Zod schemas.
- **Backend (`apps/api`):** Express + TypeScript setup, fail-fast `env.ts`, MongoDB Atlas connection, `AsyncLocalStorage` `tenantContext`, `tenantIsolationPlugin`, Pino logger with PII redaction, `AppError` + `errorHandler`, `/health/live` & `/health/ready`, Swagger base config.
- **Frontend (`apps/web`):** Vite + React + TypeScript + Tailwind CSS + shadcn/ui primitives + Framer Motion layout wrappers + React Router + TanStack Query.
- **Exit Gate:** `tenantIsolationPlugin` Vitest unit tests verify fail-closed tenant isolation; both apps build cleanly.

### Phase 1: Multi-Tenancy, Auth, RBAC & Subscription Foundation
- **Backend:**
  - `Tenant`, `SubscriptionPlan`, `Subscription`, `User`, `RefreshToken`, `AuthActionToken`, `AuditLog` models.
  - `resolveTenant`, `authenticate`, `requireActiveMember`, `requireRole`, `entitlementGuard`.
  - Auth endpoints (register, verify email via Resend, login, refresh rotation + multi-tab grace + reuse detection, logout, forgot/reset password, accept invite, `/auth/me`).
  - Idempotent seed script creating 3 `SubscriptionPlan` tiers, 2 isolated test institutions, and a `SUPER_ADMIN`.
- **Frontend:** `TenantProvider` (dynamic branding CSS vars), `AuthProvider` (memory access token + silent cookie refresh), Auth & Onboarding Status screens.
- **Exit Gate:** Vitest + Supertest integration tests prove cross-tenant JWT rejection (`403`), refresh token reuse family revocation, and `PENDING_APPROVAL`/`SUSPENDED` blocking.

### Phase 2: Verification Queue, Cloudinary Media, Profiles & Advanced Directory
- **Backend:** `UploadService` (Cloudinary signed direct upload + 5-min private signed URLs), `VerificationRequest` queue + Resend notifications, `Profile` & privacy endpoints, `/directory` faceted + `$text` search.
- **Frontend:** Reusable `FileUploadDropzone`, Verification Submission + Admin Verification Queue UI, Profile Editor & Privacy Settings, Alumni Directory with advanced filters.
- **Exit Gate:** Integration tests verify private proof documents cannot be viewed cross-tenant or by non-admins, and directory enforces `showEmailToMembers` & `profileVisibility`.

### Phase 3: Networking & Connections, Mentorship, Jobs & Events
- **3A — Networking & Connections:** `Connection` model (`pairKey`), send/accept/decline/withdraw/block endpoints, peer suggestions, frontend Network & Requests views.
- **3B — Mentorship Management:** `MentorshipRequest` & `MentorshipSession` models, atomic `activeMenteeCount` capacity enforcement, Resend notifications, frontend Mentor Catalog & Session Tracker.
- **3C — Jobs & Events:** `JobPosting` & `JobApplication` (private resume upload + status tracking + optional approval), `Event` & `EventRsvp` (capacity + FIFO waitlist promotion + `.ics` export + Resend confirmations + check-in).
- **Exit Gate:** Integration tests verify connection uniqueness/blocking, mentorship capacity limits, job ownership/approval rules, and event waitlist auto-promotion.

### Phase 4: Real-Time Messaging, Notifications & Optional Redis Scaling
- **Backend:** `Conversation`, `Message`, `Notification` models; Socket.IO handshake auth + tenant rooms; `dmPolicy` & cold-DM rate limiting; `@socket.io/redis-adapter` & Redis rate-limit store activated cleanly when `REDIS_URL` is provided.
- **Frontend:** `SocketProvider`, real-time Inbox (optimistic sends, typing indicators, read receipts), live Notification Bell & Notification Center.
- **Exit Gate:** Socket + REST integration tests verify cross-tenant room isolation, `dmPolicy` enforcement, and message persistence.

### Phase 5: Institution Admin Dashboard, Super Admin Dashboard, Subscriptions & Analytics
- **Backend:**
  - `BillingInvoice` & `SubscriptionService` (plan upgrades/downgrades, usage metering, invoice history, `SUPER_ADMIN` overrides).
  - `ContentReport` moderation queue, CSV bulk member invite/import (streaming/batched validation), `AuditLog` queries.
  - `AnalyticsService` MongoDB aggregation pipelines + CSV/JSON report export.
  - `PlatformModule` (`/platform/tenants`, `/platform/plans`, `/platform/analytics`).
- **Frontend:**
  - Institution Admin Dashboard (Analytics charts & export, Member Management + CSV Import, Moderation Queue, Billing & Subscription management, Branding/Domain Settings, Audit Logs).
  - Super Admin Dashboard (Tenant provisioning/suspension, Plan Catalog editor, Platform KPIs).
- **Exit Gate:** Integration tests verify seat quota enforcement (`maxActiveUsers`), plan feature gating, CSV validation, and strict separation between `INSTITUTION_ADMIN` and `SUPER_ADMIN`.

### Phase 6: Swagger Verification, Playwright E2E & Production Hardening
- **Tasks:**
  - Verify complete OpenAPI 3.0 spec at `/api/v1/docs`.
  - **Playwright E2E Suite** covering:
    1. Multi-tenant data isolation across 2 institutions.
    2. Signup -> Resend verify -> Admin approval -> Active session.
    3. Directory search -> Connection request -> Accept -> Real-time Socket.IO chat.
    4. Mentorship request -> Accept -> Session scheduling.
    5. Job post -> Approval -> Resume application -> Status update.
    6. Event RSVP -> Full capacity -> Waitlist -> Cancel -> Auto-promotion.
    7. Subscription quota enforcement & Super Admin tenant suspension.
  - Production bundle check (zero secrets in `apps/web/dist`), security header/CORS verification, and MongoDB `explain()` index audit on hot queries.
- **Exit Gate:** 100% Vitest unit/integration pass + 100% Playwright E2E pass with zero skipped assertions.
