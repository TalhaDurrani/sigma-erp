---
name: sigma-erp-maintainer
description: Maintain, debug, optimize, or extend modules in the Sigma ERP repository. Use for Sigma ERP API, UI, Prisma, tenant provisioning, permissions, caching, performance, migrations, and module-by-module implementation work; do not use for unrelated repositories.
---

# Sigma ERP Maintainer

Make each requested module secure, branch-aware, migration-safe, and usable end to end. Preserve existing user changes and avoid expanding a module beyond the requested scope.

## Start with repository truth

- Read `AGENTS.md` and inspect the working tree before editing. Existing changes may be unfinished user work.
- This repository uses Next.js 16 with breaking changes. Read the relevant guide under `node_modules/next/dist/docs/` before changing Next.js APIs, caching, proxy behavior, routing, or rendering.
- Trace the page, Route Handler, permission mapping, Prisma models, and provisioning/migration path together. A screen is not complete when only its UI works.

## Preserve the multi-tenant boundary

- The master database is the control plane: superadmins, organizations, subscriptions, tenant database URLs, enabled modules, and provisioning state.
- Every organization has an isolated tenant database containing branches, users, roles, HR, and operational ERP data.
- Treat Proxy checks as optimistic navigation protection. Recheck the signed tenant session and permissions inside Route Handlers with helpers from `src/lib/api-utils.ts`.
- Scope every tenant query by `organizationId`. Scope non-Admin access by the signed session's `branchId` where the resource is branch-owned.
- Validate related IDs in the same organization and branch before writing. Never trust organization, branch, role, employee, department, or approver IDs from the request body alone.
- Do not expose password hashes, database URLs, or unrestricted Prisma records in API responses.

## Implement modules in dependency order

Prefer this order unless the user chooses another: core organization/branch/user/role flows, HR, attendance and leave, payroll, recruitment/performance, then operational modules such as assets, expenses, accounting, inventory, purchasing, sales, CRM, projects, and fleet.

For each module:

1. Confirm the schema and migration already support the flow.
2. Define view/manage permissions and add exact route mappings in `src/lib/permissions.ts`.
3. Implement secured Route Handlers with input validation, organization/branch scoping, safe response shapes, and reliable client disconnection.
4. Connect the UI only to working routes. Keep unfinished module cards visibly unavailable instead of routing them to unrelated pages.
5. Exercise create, list, update/status, authorization, empty-state, and error flows as applicable.

## Cache conservatively

- The project intentionally does not enable global `cacheComponents`. Do not enable it without a dedicated migration and full route review.
- Use targeted server data caching for slow, repeatedly read data. Master organization caching lives in `src/lib/master-data.ts`; permission-gated HR reference caching lives in `src/lib/tenant-data.ts`.
- Cache keys must include every value that changes the result. Never cache cookies, raw sessions, authorization decisions, or cross-user response bodies.
- Keep organization access/status caches short-lived and invalidate the `master-organizations` tag immediately after every organization or subscription mutation.
- Keep employee/department reference caches branch-keyed and invalidate them after employee, department, or branch mutations. Avoid caching transactional HR data such as attendance, leave state, balances, or approval turns unless every mutation has immediate, tested invalidation.
- Reduce request waterfalls by consolidating related dashboard reads and running independent database queries with `Promise.all`.
- Debounce search requests and avoid refetching data that a successful mutation already returns when a local state update is simpler and correct.

Read these installed-version references when changing caching:

- `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/unstable_cache.md`
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md`

## Handle Prisma and migrations safely

- `prisma/schemas/master.prisma` and `prisma/migrations/master/` are only for control-plane changes.
- `prisma/schemas/tenant.prisma` and `prisma/migrations/tenant/` are only for tenant operational changes.
- Tenant schema changes require regenerating the tenant client with `npm run db:generate:tenant` and adding an additive tenant migration.
- Inspect generated migration SQL for destructive `DROP TABLE`, `DROP COLUMN`, or enum replacement operations before accepting it.
- Provisioning applies tenant migrations through `src/lib/tenant-provisioning.ts`; keep migration tracking compatible with existing tenant databases.
- Never apply migrations, reset databases, delete data, or rewrite migration history unless the user explicitly authorizes that mutation and the exact targets have been verified.

## Verification

Before declaring a changed module complete, run checks proportional to the change. For ordinary application work, run all three:

```powershell
npm run lint
.\node_modules\.bin\tsc.cmd --noEmit --pretty false
npm run build
```

For authentication, navigation, or interactive flows, also smoke-test the local app in a browser and inspect browser/server errors. Report any flow that could not be tested because required tenant data or infrastructure is absent.
