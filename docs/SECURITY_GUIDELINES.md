# AlumniNet — Security Architecture & Guidelines

> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Security Posture:** Multi-Tenant SaaS (Defense-in-Depth, Fail-Closed Defaults)

---

## 1. Five-Layer Multi-Tenant Isolation

1. **Tenant Resolution (`resolveTenant`):** Resolves institution from subdomain or `X-Tenant-Slug` before any controller runs; rejects unknown or `SUSPENDED` tenants (`403`).
2. **JWT-to-Tenant Binding (`authenticate`):** Every tenant-scoped JWT carries `{ sub, tenantId, role, tokenVersion }`. Middleware verifies `jwt.tenantId === req.tenant.id` (`403 FORBIDDEN_TENANT_MISMATCH` on cross-tenant token replay).
3. **Database Query Isolation (`tenantIsolationPlugin`):** Applied to all tenant-scoped Mongoose schemas. Injects `tenantId` from `AsyncLocalStorage` on reads, updates, deletes, and aggregations, and throws an error if context is missing (unless `{ _allowCrossTenant: true }` is explicitly passed by an audited `SUPER_ADMIN` service). Client-supplied `tenantId` fields are always stripped by Zod.
4. **Socket.IO Isolation:** Handshake enforces JWT + `tenantId` binding + `ACTIVE` status; rooms are prefixed `tenant:<tenantId>:...`; `conversation:join` verifies DB participant membership.
5. **Storage Isolation (Cloudinary):** Signed upload signatures restrict uploads to `alumninet/<tenantId>/<purpose>/<userId>`. Backend verifies the `publicId` prefix matches the active `tenantId` before persisting references.

---

## 2. Authentication & Session Hardening

- **Password Hashing:** Argon2id (`passwordHash` excluded from queries via `select: false`). Enforce minimum 10-character password policy.
- **Short-Lived Access Token:** 15-minute JWT stored in React memory (never `localStorage`).
- **Refresh Token Rotation & Reuse Detection:**
  - Opaque 256-bit random token stored in `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth` cookie; SHA-256 hash stored in `refresh_tokens`.
  - Each refresh rotates the token within a `familyId`.
  - **Multi-Tab Race Window & Replay Detection:** A rotated parent token has a tiny grace window (e.g., 10s) to handle simultaneous multi-tab refresh calls cleanly; any reuse outside that window revokes the entire `familyId`, forces logout, and writes a `TOKEN_REUSE_DETECTED` audit entry.
- **Immediate Revocation:** `User.tokenVersion` increments on password reset, suspension, or account deletion, invalidating active sessions immediately and emitting `session:revoked` over Socket.IO.

---

## 3. Authorization (4-Role RBAC + Membership + Ownership)

- **Middleware Chain:** `resolveTenant -> authenticate -> requireActiveMember -> requireRole / requirePermission`.
- **4 Core Roles:** `SUPER_ADMIN`, `INSTITUTION_ADMIN`, `ALUMNI`, `STUDENT`. Public registration only ever assigns `ALUMNI` or `STUDENT`.
- **Ownership & Privacy Checks (IDOR Prevention):**
  - `Connection` responses allowed only for `recipientId`.
  - `Conversation` / `Message` access allowed only for `participants`.
  - `MentorshipRequest` respond allowed only for `mentorId`; sessions allowed only for mentor/mentee pair.
  - `JobApplication` resumes accessible only to `job.postedBy`, `INSTITUTION_ADMIN`, or the applicant.
  - Messaging initiation enforces `recipient.privacy.dmPolicy` (`CONNECTIONS_ONLY`, `NO_STUDENTS`, `ANY_MEMBER`) and `BLOCKED` connection state.
- **Entitlement & Quota Tamper Prevention:** Seat limits (`maxActiveUsers`) and feature flags (`mentorshipEnabled`, `jobsBoardEnabled`) are verified server-side from `Subscription` + `SubscriptionPlan`—never trusted from client UI state.

---

## 4. Input Validation, Injection & XSS Controls

- **Strict Zod Validation:** All `body`, `query`, and `params` validated via Zod `.strict()` schemas in `packages/shared`.
- **NoSQL Injection Prevention:** `mongoose.set('sanitizeFilter', true)`, strip `$`-prefixed keys from request inputs, never pass raw `req.query` to `.find()`, and avoid unescaped user strings in `$regex`.
- **XSS & URL Safety:** React escapes rendered text by default; `dangerouslySetInnerHTML` is prohibited for user content. External URLs (`socialLinks`, `externalApplyUrl`, `meetingUrl`) are validated to permit only `http:` and `https:`.
- **CSV Import Sanitization:** Admin CSV imports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@` prefixes) on export and validate every row with Zod before DB writes.

---

## 5. HTTP, CORS, CSRF, Rate Limiting & File Uploads

- **Helmet & CSP:** Strict `X-Frame-Options: DENY`, `nosniff`, HSTS in production, and CSP allowing only self, API, WSS, and Cloudinary CDN.
- **Dynamic CORS:** Allowlist verified against `*.alumninet.app`, configured dev origins, and verified `Tenant.customDomain` entries.
- **CSRF Defense:** Cookie-bearing endpoints (`/auth/refresh`, `/auth/logout`) validate `Origin`/`Referer` and require a custom header (`X-Tenant-Slug` or `X-Requested-With`).
- **Rate Limiting:** Backed by Redis when `REDIS_URL` is configured (or in-memory in single-node dev):
  - Auth endpoints (`/login`, `/register`, `/forgot-password`): strict IP + email limits.
  - Direct message thread creation: daily anti-spam cap.
  - Upload signatures: per-user rate limit.
- **File Upload Safety:** Allowlist `image/jpeg`, `image/png`, `image/webp` (`<= 5 MB`) for images and `application/pdf` (`<= 10 MB`) for resumes/proof docs. Block SVG uploads. Store resumes and verification IDs as Cloudinary `private` assets served only via 5-minute backend-signed URLs.

---

## 6. Secrets, Logging & Audit Compliance

- **Zero Exposed Secrets:** All credentials (`MONGODB_URI`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`) live strictly in server environment variables validated on startup via `apps/api/src/config/env.ts`. Frontend uses only public `VITE_*` variables.
- **Redis Security:** When enabled in production, connect over TLS (`rediss://`) with ACL/password authentication.
- **Log Redaction:** Pino automatically redacts authorization headers, cookies, passwords, and tokens.
- **Immutable Audit Logs:** Every administrative, subscription, moderation, and security-sensitive event is recorded in `audit_logs` with `actorId`, `tenantId`, `requestId`, and sanitized metadata.
