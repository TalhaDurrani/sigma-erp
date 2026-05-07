# Sigma ERP

Sigma ERP is a multi-tenant ERP foundation built with Next.js, Prisma, PostgreSQL, and React.

The platform uses one master database for the superadmin control plane and one isolated tenant database per organization. A superadmin creates organizations, chooses enabled modules, sets branch limits, and creates the first organization admin. Tenant users then sign in on their organization subdomain.

## Architecture

- Master database: stores superadmins, organizations, subscriptions, active modules, branch limits, organization lifecycle, and tenant database URLs.
- Tenant database: stores one organization's operational ERP data: branches, users, roles, HR, assets, expenses, accounting, attendance, leave, and audit logs.
- Proxy: resolves the tenant from the subdomain, blocks suspended/archived/expired/unprovisioned organizations, verifies sessions, and injects organization/user context into route handlers.
- Provisioning: creates the tenant database when needed, applies tenant migrations, creates the tenant organization row, head-office branch, hardcoded `Admin` role, and the first organization admin user.

## Packages

- `next`: App Router, route handlers, proxy, server rendering, and builds.
- `react`, `react-dom`: UI rendering.
- `typescript`: static typing.
- `prisma`: schema, migrations, and client generation.
- `@prisma/client`: generated database client runtime.
- `@prisma/adapter-pg`, `pg`: PostgreSQL driver adapter used by Prisma 7.
- `bcryptjs`: password hashing and password verification.
- `jose`: signed JWT session tokens.
- `lucide-react`: UI icons.
- `tailwindcss`, `@tailwindcss/postcss`: styling.
- `clsx`, `tailwind-merge`: class name composition.
- `eslint`, `eslint-config-next`: linting and Next.js rules.
- `dotenv`: environment variable loading for Prisma config.

## Environment

Create `.env` with:

```env
MASTER_DATABASE_URL="postgresql://postgres:password@localhost:5432/sigma_master"
TENANT_DATABASE_URL="postgresql://postgres:password@localhost:5432/sigma_tenant"
SESSION_SECRET="change-this-superadmin-secret-at-least-32-chars"
TENANT_SESSION_SECRET="change-this-tenant-secret-at-least-32-chars"
```

`MASTER_DATABASE_URL` must use a PostgreSQL role that can create databases if tenant database auto-creation is enabled.

## Commands

```bash
npm run dev
npm run build
npm run lint
npm run db:migrate:master
npm run db:migrate:tenant
npm run db:generate:master
npm run db:generate:tenant
```

## Security Model

- Superadmin routes are protected by the superadmin JWT cookie.
- Tenant routes are protected by tenant JWT cookies scoped to one organization.
- Tenant access is blocked when the master organization is not `ACTIVE`.
- Tenant access is blocked until `provisionStatus` is `READY`.
- Subscription expiry blocks tenant access.
- Tenant branch mutations require the hardcoded tenant `Admin` role.
- Branch switching validates the target branch belongs to the tenant and is active.
- Branch archive is soft-delete via `Branch.status = ARCHIVED`.
- Organization archive is soft-delete via `Organization.status = ARCHIVED`.
- Module IDs are normalized against the supported module list: `hr`, `assets`, `expenses`, `accounting`.

No web application can be guaranteed “never breached”; this code aims for strong tenant isolation and secure defaults. Production still needs HTTPS-only cookies, rate limiting, CSRF strategy for browser mutations, secrets rotation, backups, monitoring, and least-privilege database users.

## Modules

- `hr`: users, employee profiles, departments, designations, department moves, leave, attendance.
- `assets`: asset types, assets, assignments, maintenance records, asset documents.
- `expenses`: expense categories, expenses, comments, responsibility history, approvals, payments.
- `accounting`: accounts, journal entries, journal items, links from expenses to debit/credit accounts.

## Database Diagram

```mermaid
erDiagram
  MASTER_ORGANIZATION ||--o| SUBSCRIPTION : has
  MASTER_ORGANIZATION {
    string id PK
    string name
    string subdomain UK
    string dbUrl
    json activeModules
    int maxBranches
    OrgStatus status
    ProvisionStatus provisionStatus
    datetime archivedAt
  }
  SUPER_ADMIN {
    string id PK
    string name
    string email UK
    string passwordHash
  }
  SUBSCRIPTION {
    string id PK
    string organizationId UK
    string plan
    SubStatus status
    datetime expiresAt
  }

  ORGANIZATION ||--o{ BRANCH : owns
  ORGANIZATION ||--o{ USER : owns
  ORGANIZATION ||--o{ ROLE : owns
  ORGANIZATION ||--o{ DEPARTMENT : owns
  ORGANIZATION ||--o{ DESIGNATION : owns
  ORGANIZATION ||--o{ EMPLOYEE_PROFILE : owns
  ORGANIZATION ||--o{ ASSET : owns
  ORGANIZATION ||--o{ EXPENSE : owns
  ORGANIZATION ||--o{ ACCOUNT : owns
  ORGANIZATION ||--o{ JOURNAL_ENTRY : owns

  BRANCH ||--o{ USER : contains
  BRANCH ||--o{ DEPARTMENT : contains
  BRANCH ||--o{ ASSET : contains
  BRANCH ||--o{ EXPENSE : contains
  BRANCH ||--o{ ACCOUNT : contains

  ROLE ||--o{ USER : assigned
  USER ||--o| EMPLOYEE_PROFILE : has
  USER ||--o{ AUDIT_LOG : acts
  DEPARTMENT ||--o{ EMPLOYEE_PROFILE : groups
  DESIGNATION ||--o{ EMPLOYEE_PROFILE : titles
  EMPLOYEE_PROFILE ||--o{ ATTENDANCE : records
  EMPLOYEE_PROFILE ||--o{ LEAVE_REQUEST : requests

  ASSET_TYPE ||--o{ ASSET : categorizes
  ASSET ||--o{ ASSET_ASSIGNMENT : assigned
  ASSET ||--o{ MAINTENANCE_RECORD : maintained
  ASSET ||--o{ ASSET_DOCUMENT : documents

  EXPENSE_CATEGORY ||--o{ EXPENSE : categorizes
  EXPENSE ||--o{ EXPENSE_COMMENT : comments
  EXPENSE ||--o{ EXPENSE_RESPONSIBILITY_HISTORY : tracks
  ACCOUNT ||--o{ JOURNAL_ITEM : posts
  JOURNAL_ENTRY ||--o{ JOURNAL_ITEM : contains
```

## Provisioning Flow

1. Superadmin submits organization, branch limit, module list, subscription, and first admin credentials.
2. Master organization is created with `provisionStatus = PROVISIONING`.
3. Tenant database is created or reused.
4. Tenant migrations are applied.
5. Tenant organization, head-office branch, `Admin` role, and admin user are created.
6. Master organization is marked `READY`.
7. If provisioning fails, the organization is suspended and marked `FAILED` with `provisionError`.
