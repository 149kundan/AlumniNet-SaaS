# AlumniNet — System Architecture, Folder Structures & Observability

> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Architecture Pattern:** Multi-Tenant Modular Monolith (REST + Socket.IO) with SPA Frontend

---

## 1. High-Level System Architecture

AlumniNet uses a **clean modular monolith** backend (`apps/api`) paired with a **React + TypeScript SPA** (`apps/web`) and a **shared contract package** (`packages/shared`). This avoids premature microservices complexity while maintaining strict domain boundaries.

```text
                        ┌──────────────────────────────────────────┐
                        │           Client Browser (SPA)           │
                        │  React + TS + Vite + Tailwind + shadcn   │
                        │            + Framer Motion               │
                        └─────────────┬──────────────────┬─────────┘
                                      │ HTTPS (REST)     │ WSS (Socket.IO)
                                      ▼                  ▼
                        ┌──────────────────────────────────────────┐
                        │        Edge / Reverse Proxy / CDN        │
                        │  TLS Termination, Subdomain Routing,     │
                        │  CORS & Security Headers                 │
                        └─────────────┬──────────────────┬─────────┘
                                      │                  │
         ┌────────────────────────────▼──────────────────▼────────────────────────────┐
         │                 AlumniNet API Server (Node.js + Express + TS)              │
         │                                                                            │
         │  ┌──────────────────┐   ┌───────────────────┐   ┌───────────────────────┐  │
         │  │ Tenant Resolver  │──►│ Auth & RBAC Guard │──►│  Zod Input Validator  │  │
         │  │ (Subdomain/Hdr)  │   │ (4 Roles+Status)  │   │                       │  │
         │  └────────┬─────────┘   └─────────┬─────────┘   └───────────┬───────────┘  │
         │           │                       │                         │              │
         │           └───────────────────────┼─────────────────────────┘              │
         │                                   ▼                                        │
         │                   AsyncLocalStorage (TenantContext)                        │
         │                                   │                                        │
         │  ┌────────────────────────────────▼─────────────────────────────────────┐  │
         │  │                      15 Domain Modules                               │  │
         │  │  Auth │ Tenants │ Subscriptions │ Users │ Profiles │ Directory       │  │
         │  │  Connections │ Messaging │ Mentorship │ Jobs │ Events                │  │
         │  │  Notifications │ Reports/Moderation │ Analytics │ Platform           │  │
         │  └────────┬────────────────┬──────────────────┬───────────────┬─────────┘  │
         │           │                │                  │               │            │
         └───────────┼────────────────┼──────────────────┼───────────────┼────────────┘
                     │                │                  │               │
                     ▼                ▼                  ▼               ▼
          ┌──────────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────────┐
          │  MongoDB Atlas   │ │    Redis     │ │  Cloudinary  │ │     Resend     │
          │  (Mongoose ODM   │ │ (Optional /  │ │ (Signed      │ │ (Transactional │
          │  + Tenant Plugin)│ │  Multi-Node) │ │  Media/Docs) │ │  Emails & ICS) │
          └──────────────────┘ └──────────────┘ └──────────────┘ └────────────────┘
```

---

## 2. Multi-Tenant Request Lifecycle & Isolation

1. **Tenant Resolution (`resolveTenant`):**
   - Extracts tenant slug from host subdomain (`<slug>.alumninet.app`, excluding `www`, `app`, `api`, `admin`) or `X-Tenant-Slug` header (for local dev and API clients).
   - Loads `Tenant` + active `Subscription` entitlements (via short-TTL cache).
   - Rejects `SUSPENDED` tenants (`403 TENANT_SUSPENDED`).
   - Binds `{ tenantId, tenantSlug, requestId }` into `AsyncLocalStorage` (`tenantContextStore`).
   - *Exception:* `/api/v1/platform/*` (`SUPER_ADMIN`) routes operate outside a single tenant workspace.
2. **Authentication (`authenticate`):**
   - Verifies short-lived JWT Access Token (`15m`).
   - **Tenant Binding Check:** Enforces `jwt.tenantId === req.tenant.id` on all tenant routes (`403 TENANT_MISMATCH` otherwise).
   - Verifies live `membershipStatus === 'ACTIVE'` and `tokenVersion === user.tokenVersion` so suspended or password-reset accounts lose access immediately.
3. **Authorization (`requireRole` / `requirePermission`):**
   - Evaluates the 4-role RBAC matrix (`SUPER_ADMIN`, `INSTITUTION_ADMIN`, `ALUMNI`, `STUDENT`) plus service-layer resource ownership checks.
4. **Database Isolation (`tenantIsolationPlugin`):**
   - A custom Mongoose plugin attached to every tenant-scoped model inspects `AsyncLocalStorage` on `find`, `findOne`, `countDocuments`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, and `aggregate`.
   - Automatically injects `tenantId` and **fails closed** (throws `InternalIsolationError`) if `TenantContext` is absent—unless `{ _allowCrossTenant: true }` is explicitly passed by an audited `SUPER_ADMIN` service.

---

## 3. Redis Justification & Architectural Role

Following the principle of preferring simple, maintainable solutions over unnecessary complexity, **Redis is optional in single-instance deployments** and **activated automatically when `REDIS_URL` is configured** for multi-instance production scaling:

| Capability | Without Redis (Single Instance / Dev) | With Redis (Multi-Instance Production) | Why Justified in Prod |
| :--- | :--- | :--- | :--- |
| **Socket.IO Pub/Sub** | Default in-memory adapter | `@socket.io/redis-adapter` | Without Redis, a user connected to API Pod A will never receive real-time messages or notifications emitted on API Pod B. |
| **Rate Limiting** | In-memory store (`rate-limit-memory`) | `rate-limit-redis` store | Prevents attackers from bypassing auth/DM rate limits by hitting different load-balanced instances. |
| **Revocation & Tenant Cache** | Process-local LRU cache (30–60s TTL) | Shared Redis keyspace + pub/sub invalidation | Ensures instant cross-node propagation when a `SUPER_ADMIN` suspends a tenant or an admin suspends a user. |

All three sit behind clean TypeScript interfaces (`ISocketAdapter`, `IRateLimitStore`, `ICacheProvider`) so local development and CI run seamlessly with zero Redis dependency unless testing multi-node behavior.

---

## 4. Real-Time, Media, Email & Subscription Integrations

- **Socket.IO:** Handshake validates JWT + `tenantId` + `ACTIVE` status. Rooms use tenant-prefixed keys: `tenant:${tenantId}:user:${userId}`, `tenant:${tenantId}:conv:${conversationId}`, and `tenant:${tenantId}:presence`.
- **Cloudinary:** Client requests short-lived upload signature from `/api/v1/uploads/signature`. Backend scopes the signature to `alumninet/${tenantId}/${purpose}/${userId}` with MIME/byte limits. Sensitive files (`RESUME`, `VERIFICATION_DOC`) use `private`/`authenticated` delivery with 5-minute backend-signed URLs.
- **Resend:** Wrapped behind `EmailService` with typed HTML templates (email verification, password reset, onboarding approval/rejection, mentorship requests, event RSVP + `.ics` attachment, subscription billing notices).
- **SaaS Subscriptions & Entitlements:** `EntitlementGuard` middleware/service checks the tenant's active `Subscription` (`maxActiveUsers`, `maxStorageMb`, `mentorshipEnabled`, `jobsBoardEnabled`, `eventsEnabled`, `analyticsExportEnabled`) before permitting gated actions or seat additions.

---

## 5. Logging & Monitoring Strategy

### 5.1 Structured Application Logging
- **Library:** `pino` (JSON logs in production, pretty-printed in local dev).
- **Correlation Context:** Every log line automatically includes `{ requestId, tenantId, userId, method, path, statusCode, durationMs }` read from `AsyncLocalStorage`.
- **PII & Secret Redaction:** Pino `redact` paths strip `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.passwordHash`, `*.refreshToken`, and `*.token`.

### 5.2 Health, Metrics & Alerting
- **Health Endpoints:**
  - `GET /api/v1/health/live` — Process liveness (fast 200 OK).
  - `GET /api/v1/health/ready` — Verifies MongoDB Atlas ping (and Redis ping if enabled); returns `503` if unhealthy so load balancers drain traffic cleanly.
- **Telemetry & Monitoring Targets:**
  - **HTTP Metrics:** Request rate, p50/p95/p99 latency, 4xx/5xx error rates per route and tenant.
  - **Database Metrics (MongoDB Atlas):** Slow query alerts (`> 100ms`), index scan ratio (`COLLSCAN` detection), connection pool saturation.
  - **Real-Time Metrics:** Active Socket.IO connections per tenant, reconnect spikes, message emit latency.
  - **External Dependency Probes:** Cloudinary signature failures and Resend bounce/API error rates.
  - **Error Tracking:** Global `errorHandler` assigns a `requestId` to unexpected 5xx errors and supports pluggable error reporting (e.g., Sentry DSN via env var).

---

## 6. Monorepo & Folder Structures

```text
alumninet/
├── docs/                                # Architecture, schema, API, security & roadmap docs
├── packages/
│   └── shared/                          # Single source of truth for types, roles, schemas
│       ├── package.json
│       └── src/
│           ├── constants/
│           │   ├── roles.ts             # 4 roles, RBAC permission matrix, membership statuses
│           │   └── plans.ts             # Subscription tiers, default quotas & feature flags
│           ├── schemas/                 # Shared Zod validation schemas
│           ├── types/                   # Response envelopes & DTO interfaces
│           └── index.ts
├── apps/
│   ├── api/                             # Backend (Node.js + Express + TypeScript + Socket.IO)
│   └── web/                             # Frontend (React + Vite + TS + Tailwind + shadcn/ui)
├── package.json
└── .env.example
```

### 6.1 Backend Folder Structure (`apps/api`)

```text
apps/api/
├── src/
│   ├── config/
│   │   ├── env.ts                       # Zod-validated environment variables (fail-fast)
│   │   ├── database.ts                  # MongoDB Atlas connection & graceful close
│   │   ├── redis.ts                     # Optional Redis client factory (active if REDIS_URL set)
│   │   ├── cloudinary.ts                # Cloudinary SDK setup
│   │   ├── resend.ts                    # Resend SDK setup
│   │   ├── swagger.ts                   # OpenAPI 3.0 spec generator
│   │   └── cors.ts                      # Dynamic multi-tenant origin allowlist
│   ├── core/
│   │   ├── context/tenantContext.ts     # AsyncLocalStorage store
│   │   ├── errors/                      # AppError hierarchy & errorCodes
│   │   ├── logger/logger.ts             # Pino structured logger + PII redaction
│   │   ├── middleware/                  # requestId, resolveTenant, authenticate, authorize,
│   │   │                                # entitlement, validate, rateLimiter, errorHandler
│   │   ├── plugins/tenantIsolationPlugin.ts
│   │   ├── security/                    # password (Argon2id), jwt, crypto (SHA-256)
│   │   └── services/                    # email.service, upload.service, audit.service, cache.service
│   ├── modules/
│   │   ├── auth/                        # Register, login, refresh rotation, verify, reset
│   │   ├── tenants/                     # Tenant settings, branding, domains, public resolve
│   │   ├── subscriptions/               # Plans, tenant subscriptions, entitlements, invoices
│   │   ├── platform/                    # SUPER_ADMIN tenant provisioning & platform dashboard
│   │   ├── users/                       # Member management, verification queue, CSV import
│   │   ├── profiles/                    # User academic/career profiles & privacy settings
│   │   ├── directory/                   # Faceted search & discovery
│   │   ├── connections/                 # Connection requests, network graph, mutuals, blocking
│   │   ├── messaging/                   # Conversations, messages, read cursors
│   │   ├── mentorship/                  # Mentor opt-in, requests, matching, sessions
│   │   ├── jobs/                        # Job/internship board, approvals, applications
│   │   ├── events/                      # Events, RSVPs, FIFO waitlist, .ics export, check-in
│   │   ├── notifications/               # In-app notification feed & email preferences
│   │   ├── reports/                     # Content/user abuse reporting & admin resolution
│   │   └── analytics/                   # Institutional & platform aggregation reports
│   ├── sockets/
│   │   ├── index.ts                     # Socket.IO server, JWT+tenant auth, optional Redis adapter
│   │   ├── socketEmitter.ts             # Typed emitter interface for services
│   │   └── handlers/                    # chat.handler.ts, presence.handler.ts
│   ├── app.ts                           # Express app assembly
│   └── server.ts                        # HTTP + Socket.IO bootstrap & graceful shutdown
└── tests/
    ├── unit/
    └── integration/
```

### 6.2 Frontend Folder Structure (`apps/web`)

```text
apps/web/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── providers/                   # QueryProvider, TenantProvider, AuthProvider, SocketProvider
│   │   └── router/                      # routes.tsx, ProtectedRoute.tsx, RoleGuard.tsx
│   ├── shared/
│   │   ├── api/                         # httpClient.ts (auto-refresh), uploadClient.ts
│   │   ├── components/
│   │   │   ├── ui/                      # shadcn/ui primitives
│   │   │   ├── layout/                  # AppShell, Sidebar, Topbar, PageHeader
│   │   │   ├── motion/                  # Framer Motion transitions & animated wrappers
│   │   │   ├── data-display/            # DataTable, StatCard, EmptyState, UserAvatar, Pagination
│   │   │   └── forms/                   # FormField, FileUploadDropzone, TagInput
│   │   ├── hooks/                       # useDebounce, usePermission, useEntitlement
│   │   └── lib/                         # cn(), date/currency formatters, URL validators
│   └── features/
│       ├── auth/                        # Login, Register, VerifyEmail, ResetPassword, PendingGate
│       ├── profile/                     # Profile view/edit, Privacy & Notification preferences
│       ├── directory/                   # Searchable alumni/student directory & filter sidebar
│       ├── connections/                 # Network page, pending requests, My Connections, mutuals
│       ├── messaging/                   # Real-time Inbox, thread list, typing, read receipts
│       ├── mentorship/                  # Mentor discovery, requests, active mentorships, sessions
│       ├── jobs/                        # Job/Internship portal, post modal, application tracker
│       ├── events/                      # Events calendar/list, RSVP, waitlist, .ics download
│       ├── notifications/               # Notification bell dropdown & full notification center
│       ├── admin/                       # Institution Admin Dashboard:
│       │   ├── OverviewAnalytics/       # KPIs, charts, CSV/JSON report export
│       │   ├── VerificationQueue/       # Pending member approvals & private doc viewer
│       │   ├── MemberManagement/        # Members table, CSV bulk invite, suspensions
│       │   ├── ModerationQueue/         # Pending job approvals & abuse reports
│       │   ├── BillingSubscription/     # Current plan, usage meters, upgrade/invoices
│       │   └── InstitutionSettings/     # Branding, email domains, feature toggles, audit logs
│       └── platform/                    # Super Admin Dashboard:
│           ├── TenantsConsole/          # Provision/suspend institutions
│           ├── PlansManagement/         # Configure SaaS tiers & quotas
│           └── PlatformAnalytics/       # Cross-tenant SaaS KPIs & health
└── tests/
    ├── unit/
    └── e2e/                             # Playwright multi-tenant, RBAC, and real-time specs
```

---

## 7. Architectural Decisions Summary

| Decision | Selected Approach | Why It Fits AlumniNet |
| :--- | :--- | :--- |
| **Multi-Tenancy** | Shared MongoDB collections + `tenantId` + Mongoose isolation plugin | Scales to hundreds of institutions on Atlas without connection-pool exhaustion; enforces fail-closed isolation. |
| **Backend Pattern** | Modular Monolith (`modules/*`) | Simple, maintainable, zero distributed-transaction overhead; clean service boundaries allow future extraction. |
| **Redis Usage** | Optional in dev/single-node; enabled for multi-node Socket.IO + rate limiting | Avoids operational complexity early while remaining horizontally scalable on day one of multi-pod deployment. |
| **Auth Tokens** | Memory JWT (`15m`) + `HttpOnly` rotating refresh cookie | Protects long-lived credentials from XSS while supporting seamless multi-tab sessions with reuse detection. |
| **Media Storage** | Direct signed Cloudinary uploads + private signed URLs | Keeps Node.js memory lean and protects resumes/ID documents behind short-lived authenticated URLs. |
