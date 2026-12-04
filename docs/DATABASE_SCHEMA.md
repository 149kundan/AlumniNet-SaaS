# AlumniNet — Database Schema & Indexing Strategy (MongoDB Atlas + Mongoose)

> **Document Status:** Technical Architecture & Planning Phase (Pre-Implementation)
> **Database:** MongoDB Atlas (M10+ Replica Set) + Mongoose ODM
> **Tenancy Pattern:** Shared Collections with Mandatory `tenantId` Discriminator

---

## 1. Core Schema & Indexing Principles

1. **Tenant-First Compound Indexes (ESR Rule):** Every tenant-scoped index leads with `tenantId` (Equality), followed by filter fields (Equality), sort fields (Sort), and range/array filters (Range). This ensures every tenant query hits an isolated index slice in WiredTiger memory.
2. **Fail-Closed `tenantIsolationPlugin`:** Every tenant-scoped schema uses the isolation plugin, which reads `tenantId` from `AsyncLocalStorage` and injects `{ tenantId }` on reads, updates, deletes, and aggregations—throwing an error if context is absent (unless `{ _allowCrossTenant: true }` is explicitly passed by an audited `SUPER_ADMIN` service).
3. **Top-Level Referenced Collections for Unbounded Data:** Connections, messages, job applications, event RSVPs, and notifications live in separate collections rather than embedded arrays to stay well below MongoDB's 16 MB document limit and avoid write contention.
4. **TTL & Soft Deletes:** Ephemeral tokens (`refresh_tokens`, `auth_action_tokens`) and expiring notifications use MongoDB TTL indexes; core entities (`users`, `job_postings`, `events`) support `deletedAt` soft deletes.

---

## 2. Entity Relationship Overview

```text
[SubscriptionPlan] 1────* [Subscription] *────1 [Tenant] 1────* [BillingInvoice]
                                                   │
   ┌───────────────────┬───────────────────┬───────┴───────────┬───────────────────┐
   ▼                   ▼                   ▼                   ▼                   ▼
[User]             [Connection]      [Conversation]      [JobPosting]          [Event]
   │                   │                   │                   │                   │
   ├─► [RefreshToken]  │                   └─► [Message]       └─► [JobApplication] └─► [EventRsvp]
   ├─► [VerificationRequest]
   ├─► [MentorshipRequest] ──► [MentorshipSession]
   ├─► [Notification]
   └─► [ContentReport]
```

---

## 3. Platform & SaaS Subscription Collections

### 3.1 `subscription_plans` (Global Catalog — No `tenantId`)
```ts
{
  _id: ObjectId,
  code: 'STARTER' | 'GROWTH' | 'ENTERPRISE',
  name: string,
  description: string,
  monthlyPriceCents: number,
  annualPriceCents: number,
  currency: string,                      // e.g., 'USD'
  quotas: {
    maxActiveUsers: number,              // e.g., 500 | 5000 | 100000
    maxStorageMb: number,                // e.g., 2048 | 20480 | 204800
    maxMonthlyEmails: number
  },
  features: {
    mentorshipEnabled: boolean,
    jobsBoardEnabled: boolean,
    eventsEnabled: boolean,
    messagingEnabled: boolean,
    customDomainEnabled: boolean,
    analyticsExportEnabled: boolean
  },
  isActive: boolean,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ code: 1 }` (`unique: true`), `{ isActive: 1 }`.

### 3.2 `tenants` (Platform-Level — No `tenantId`)
```ts
{
  _id: ObjectId,
  name: string,                          // "Pacific Institute of Technology"
  slug: string,                          // URL-safe lowercase, e.g., "pacific-tech"
  customDomain?: string,                 // Optional CNAME, e.g., "alumni.pacific.edu"
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_SETUP',
  allowedEmailDomains: string[],         // ["pacific.edu", "alumni.pacific.edu"]
  autoApproveMatchingDomains: boolean,
  branding: {
    logoPublicId?: string,
    logoUrl?: string,
    bannerUrl?: string,
    primaryColor: string,
    accentColor: string,
    welcomeMessage?: string
  },
  settings: {
    studentDirectoryAccess: boolean,
    moderateJobsBeforePublish: boolean,
    allowStudentColdDMs: boolean
  },
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ slug: 1 }` (`unique: true`), `{ customDomain: 1 }` (`unique: true, sparse: true`), `{ status: 1, createdAt: -1 }`.

### 3.3 `subscriptions` (One Active Record per Tenant)
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,                    // ref: Tenant (unique)
  planId: ObjectId,                      // ref: SubscriptionPlan
  planCode: 'STARTER' | 'GROWTH' | 'ENTERPRISE',
  billingCycle: 'MONTHLY' | 'ANNUAL',
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED',
  trialEndsAt?: Date,
  currentPeriodStart: Date,
  currentPeriodEnd: Date,
  cancelAtPeriodEnd: boolean,
  externalProvider?: 'MANUAL' | 'STRIPE',
  externalCustomerId?: string,
  externalSubscriptionId?: string,
  usage: {
    activeUsersCount: number,
    storageUsedMb: number
  },
  overrideQuotas?: {                     // optional enterprise custom overrides
    maxActiveUsers?: number,
    maxStorageMb?: number
  },
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ tenantId: 1 }` (`unique: true`), `{ status: 1, currentPeriodEnd: 1 }`.

### 3.4 `billing_invoices`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  subscriptionId: ObjectId,
  invoiceNumber: string,                 // e.g., "INV-2026-00042"
  planCode: string,
  amountCents: number,
  currency: string,
  status: 'DRAFT' | 'OPEN' | 'PAID' | 'VOID',
  periodStart: Date,
  periodEnd: Date,
  paidAt?: Date,
  externalInvoiceUrl?: string,
  createdAt: Date
}
```
- **Indexes:** `{ tenantId: 1, createdAt: -1 }`, `{ invoiceNumber: 1 }` (`unique: true`).

---

## 4. Identity, Verification & Security Collections

### 4.1 `users` (Tenant-Scoped except `SUPER_ADMIN`)
```ts
{
  _id: ObjectId,
  tenantId: ObjectId | null,             // null ONLY for SUPER_ADMIN
  email: string,                         // normalized lowercase
  passwordHash: string,                  // Argon2id (select: false)
  role: 'SUPER_ADMIN' | 'INSTITUTION_ADMIN' | 'ALUMNI' | 'STUDENT',
  membershipStatus: 'PENDING_EMAIL' | 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED',
  emailVerifiedAt?: Date,
  verifiedAt?: Date,
  verifiedBy?: ObjectId,
  tokenVersion: number,
  lastLoginAt?: Date,

  profile: {
    firstName: string,
    lastName: string,
    fullName: string,
    headline?: string,
    bio?: string,
    avatarPublicId?: string,
    avatarUrl?: string,
    coverUrl?: string,
    graduationYear?: number,
    degree?: string,
    department?: string,
    rollNumber?: string,
    company?: string,
    jobTitle?: string,
    industry?: string,
    location: { city?: string, country?: string },
    skills: string[],
    socialLinks: { linkedin?: string, github?: string, website?: string }
  },

  mentorship: {
    isMentor: boolean,                   // true allowed only for ALUMNI
    isAcceptingMentees: boolean,
    maxMentees: number,
    activeMenteeCount: number,
    topics: string[],
    mentorshipBio?: string
  },

  privacy: {
    showEmailToMembers: boolean,
    dmPolicy: 'ANY_MEMBER' | 'CONNECTIONS_ONLY' | 'NO_STUDENTS',
    profileVisibility: 'ALL_MEMBERS' | 'ALUMNI_ONLY'
  },

  notificationPreferences: {
    emailOnConnectionRequest: boolean,
    emailOnMentorshipUpdate: boolean,
    emailOnJobStatus: boolean,
    emailOnEventReminder: boolean
  },

  deletedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:**
  - `{ tenantId: 1, email: 1 }` (`unique: true`)
  - `{ tenantId: 1, membershipStatus: 1, role: 1 }`
  - `{ tenantId: 1, 'profile.graduationYear': 1, 'profile.department': 1 }`
  - `{ tenantId: 1, 'profile.industry': 1, 'profile.location.country': 1 }`
  - `{ tenantId: 1, 'mentorship.isMentor': 1, 'mentorship.isAcceptingMentees': 1 }`
  - `{ tenantId: 1, 'profile.skills': 1 }`
  - Text index: `{ 'profile.fullName': 'text', 'profile.company': 'text', 'profile.headline': 'text', 'profile.skills': 'text' }`

### 4.2 `refresh_tokens`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId | null,
  userId: ObjectId,
  tokenHash: string,                     // SHA-256
  familyId: string,
  isRevoked: boolean,
  rotatedAt?: Date,                      // enables short multi-tab grace window
  expiresAt: Date,
  createdAt: Date
}
```
- **Indexes:** `{ tokenHash: 1 }` (`unique: true`), `{ tenantId: 1, userId: 1, familyId: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0`).

### 4.3 `auth_action_tokens`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId | null,
  userId?: ObjectId,
  email: string,
  purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET' | 'MEMBER_INVITE',
  tokenHash: string,
  presetRole?: 'INSTITUTION_ADMIN' | 'ALUMNI' | 'STUDENT',
  presetProfile?: { firstName?: string, lastName?: string, graduationYear?: number, department?: string },
  usedAt?: Date,
  expiresAt: Date,
  createdAt: Date
}
```
- **Indexes:** `{ tokenHash: 1 }` (`unique: true`), `{ tenantId: 1, email: 1, purpose: 1 }`, `{ expiresAt: 1 }` (`expireAfterSeconds: 0`).

### 4.4 `verification_requests`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  userId: ObjectId,
  submittedGraduationYear: number,
  submittedDepartment: string,
  submittedRollNumber?: string,
  proofDocument?: { publicId: string, fileName: string, mimeType: string },
  notes?: string,
  status: 'PENDING' | 'APPROVED' | 'REJECTED',
  reviewedBy?: ObjectId,
  reviewedAt?: Date,
  rejectionReason?: string,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ tenantId: 1, status: 1, createdAt: 1 }`, `{ tenantId: 1, userId: 1 }`.

---

## 5. Networking, Messaging & Mentorship Collections

### 5.1 `connections` (Networking & Connections)
Models directed connection requests and undirected accepted friendships within an institution using a deterministic `pairKey` (`min(idA, idB) + ':' + max(idA, idB)`).

```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  pairKey: string,                       // sorted "userId1:userId2" prevents duplicate edges
  requesterId: ObjectId,                 // ref: User
  recipientId: ObjectId,                 // ref: User
  note?: string,                         // optional intro note (max 300 chars)
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'BLOCKED',
  blockedBy?: ObjectId,
  respondedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:**
  - `{ tenantId: 1, pairKey: 1 }` (`unique: true`) — guarantees at most one relationship edge per pair.
  - `{ tenantId: 1, recipientId: 1, status: 1, createdAt: -1 }` — incoming pending requests.
  - `{ tenantId: 1, requesterId: 1, status: 1, createdAt: -1 }` — outgoing requests & connections.

### 5.2 `conversations` & `messages`

#### `conversations`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  type: 'DIRECT' | 'MENTORSHIP',
  participants: [ObjectId],              // 2 participants in v1
  participantKey: string,                // sorted "idA:idB" + ":" + type
  mentorshipId?: ObjectId,
  lastMessage?: {
    messageId: ObjectId,
    senderId: ObjectId,
    preview: string,
    sentAt: Date
  },
  readCursors: [{ userId: ObjectId, lastReadAt: Date }],
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ tenantId: 1, participants: 1, updatedAt: -1 }`, `{ tenantId: 1, participantKey: 1 }` (`unique: true`).

#### `messages`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  conversationId: ObjectId,
  senderId: ObjectId,
  body: string,
  attachments: [{ publicId: string, fileName: string, mimeType: string }],
  deletedAt?: Date,
  createdAt: Date
}
```
- **Indexes:** `{ tenantId: 1, conversationId: 1, createdAt: -1 }`.

### 5.3 `mentorship_requests` & `mentorship_sessions`

#### `mentorship_requests`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  mentorId: ObjectId,
  menteeId: ObjectId,
  topic: string,
  goalStatement: string,
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'COMPLETED' | 'CANCELLED',
  responseNote?: string,
  conversationId?: ObjectId,
  respondedAt?: Date,
  completedAt?: Date,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:**
  - `{ tenantId: 1, mentorId: 1, status: 1, createdAt: -1 }`
  - `{ tenantId: 1, menteeId: 1, status: 1, createdAt: -1 }`
  - Partial unique index on `{ tenantId: 1, mentorId: 1, menteeId: 1 }` where `status` in `['PENDING', 'ACCEPTED']`.

#### `mentorship_sessions`
```ts
{
  _id: ObjectId,
  tenantId: ObjectId,
  mentorshipId: ObjectId,
  scheduledAt: Date,
  durationMinutes: number,
  meetingLink?: string,
  agenda: string,
  notes?: string,
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED',
  createdBy: ObjectId,
  createdAt: Date,
  updatedAt: Date
}
```
- **Indexes:** `{ tenantId: 1, mentorshipId: 1, scheduledAt: 1 }`.

---

## 6. Jobs, Events, Notifications & Governance Collections

### 6.1 `job_postings` & `job_applications`
- `job_postings`: `{ _id, tenantId, postedBy, title, company, location, workMode, jobType, experienceLevel, salaryRange?, description, skills[], applyMode, externalApplyUrl?, referralAvailable, approvalStatus ('PENDING_APPROVAL'|'APPROVED'|'REJECTED'), approvedBy?, status ('OPEN'|'CLOSED'), applicationCount, expiresAt?, deletedAt?, createdAt, updatedAt }`
  - **Indexes:** `{ tenantId: 1, approvalStatus: 1, status: 1, createdAt: -1 }`, `{ tenantId: 1, jobType: 1, workMode: 1, createdAt: -1 }`, `{ tenantId: 1, postedBy: 1, createdAt: -1 }`.
- `job_applications`: `{ _id, tenantId, jobId, applicantId, coverNote?, resume: { publicId, fileName }, status ('APPLIED'|'SHORTLISTED'|'REJECTED'|'HIRED'|'WITHDRAWN'), reviewerNote?, reviewedBy?, createdAt, updatedAt }`
  - **Indexes:** `{ tenantId: 1, jobId: 1, applicantId: 1 }` (`unique: true`), `{ tenantId: 1, applicantId: 1, createdAt: -1 }`.

### 6.2 `events` & `event_rsvps`
- `events`: `{ _id, tenantId, organizerId, title, description, eventType, format, venue?, meetingUrl?, coverImageUrl?, startsAt, endsAt, timezone, capacity?, goingCount, waitlistCount, status ('UPCOMING'|'ONGOING'|'COMPLETED'|'CANCELLED'), deletedAt?, createdAt, updatedAt }`
  - **Indexes:** `{ tenantId: 1, status: 1, startsAt: 1 }`.
- `event_rsvps`: `{ _id, tenantId, eventId, userId, status ('GOING'|'INTERESTED'|'WAITLISTED'|'CANCELLED'), checkedInAt?, createdAt, updatedAt }`
  - **Indexes:** `{ tenantId: 1, eventId: 1, userId: 1 }` (`unique: true`), `{ tenantId: 1, eventId: 1, status: 1, createdAt: 1 }` (FIFO waitlist promotion).

### 6.3 `notifications`, `content_reports`, & `audit_logs`
- `notifications`: `{ _id, tenantId, recipientId, actorId?, type, title, body, linkUrl?, isRead, readAt?, createdAt }`
  - **Indexes:** `{ tenantId: 1, recipientId: 1, isRead: 1, createdAt: -1 }`, `{ createdAt: 1 }` (90-day TTL).
- `content_reports`: `{ _id, tenantId, reporterId, targetType ('USER'|'JOB'|'MESSAGE'), targetId, reason, details?, status ('OPEN'|'ACTION_TAKEN'|'DISMISSED'), resolvedBy?, resolutionNote?, resolvedAt?, createdAt, updatedAt }`
  - **Indexes:** `{ tenantId: 1, status: 1, createdAt: -1 }`.
- `audit_logs`: `{ _id, tenantId (nullable for platform), actorId, actorRole, action, targetType, targetId?, metadata, ipAddress?, userAgent?, requestId, createdAt }`
  - **Indexes:** `{ tenantId: 1, createdAt: -1 }`, `{ tenantId: 1, action: 1, createdAt: -1 }`.

---

## 7. Database Indexing & Query Performance Strategy

- **Mandatory Query Projection:** Directory, connections, and list endpoints use explicit `.select(...)` projections (excluding `bio`, `passwordHash`, and hidden email fields) to minimize network transfer and memory allocation.
- **No Unbounded Regex Scans:** Directory search uses MongoDB `$text` index for keyword queries (`q`) combined with exact-match equality filters (`tenantId`, `graduationYear`, `department`) so MongoDB executes indexed lookups rather than `COLLSCAN`.
- **Atlas Performance Guardrails:** During integration tests and staging checks, `explain('executionStats')` is verified on hot paths (directory filter, inbox threads, job board) to ensure `totalDocsExamined` stays proportional to `nReturned`.
