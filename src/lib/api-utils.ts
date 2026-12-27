import { headers } from "next/headers";
import { cookies } from "next/headers";
import { TENANT_COOKIE_NAME, verifyTenantToken } from "@/lib/auth/tenant-session";
import { hasPermission, type Permission } from "@/lib/permissions";
import { getCachedOrganizationById } from "@/lib/master-data";
import { hasModule, type ModuleId } from "@/lib/modules";
import { tenantPrismaManager } from "@/lib/prisma/tenant";
import type { PrismaClient } from "../../prisma/generated/tenant";

export async function getOrgContext() {
  const headersList = await headers();
  const orgId = headersList.get("x-organization-id");
  const subdomain = headersList.get("x-subdomain");
  const roleName = headersList.get("x-role-name");
  // Grabbing branchId from headers is useful if users switch branches contextually
  const branchId = headersList.get("x-branch-id") || null;
  const userId = headersList.get("x-user-id");
  const roleId = headersList.get("x-role-id");

  if (!orgId) return null;

  const org = await getCachedOrganizationById(orgId);
  if (!org || (subdomain && org.subdomain !== subdomain)) return null;
  if (org.status !== "ACTIVE" || org.provisionStatus !== "READY") return null;
  if (org.subscription && (org.subscription.status !== "ACTIVE" || new Date(org.subscription.expiresAt) < new Date())) return null;

  return { orgId, org, roleName, branchId, userId, roleId };
}

export async function getTenantSessionContext() {
  const [context, cookieStore] = await Promise.all([getOrgContext(), cookies()]);
  if (!context) return null;

  const token = cookieStore.get(TENANT_COOKIE_NAME)?.value;
  const session = token ? await verifyTenantToken(token) : null;
  if (!session || session.organizationId !== context.orgId) return null;

  return { ...context, session };
}

export async function tenantHasPermission(permission: Permission) {
  const context = await getTenantSessionContext();
  if (!context) return null;

  const allowed =
    context.session.roleName === "Admin" ||
    hasPermission(context.session.permissions, permission);

  return allowed ? context : null;
}

export type TenantRouteContext = NonNullable<Awaited<ReturnType<typeof getTenantSessionContext>>> & {
  tenantPrisma: PrismaClient;
  currentUser: {
    id: string;
    branchId: string | null;
    roleId: string;
    roleName: string;
    permissions: Record<string, boolean>;
  };
};

type TenantRouteOptions = {
  module?: ModuleId;
  permission?: Permission;
  mutation?: boolean;
};

export async function withTenantRoute(
  request: Request,
  options: TenantRouteOptions,
  handler: (context: TenantRouteContext) => Promise<Response>
) {
  const context = await getTenantSessionContext();
  if (!context) return Response.json({ error: "Not authenticated" }, { status: 401 });

  if (options.module && !hasModule(context.org.activeModules, options.module)) {
    return Response.json({ error: "Module is not active" }, { status: 403 });
  }

  if (options.mutation && !hasTrustedOrigin(request)) {
    return Response.json({ error: "Invalid request origin" }, { status: 403 });
  }

  return tenantPrismaManager.withClient(context.org.dbUrl, async (tenantPrisma) => {
    const user = await tenantPrisma.user.findFirst({
      where: { id: context.session.userId, organizationId: context.orgId, deletedAt: null },
      select: {
        id: true,
        branchId: true,
        roleId: true,
        status: true,
        role: { select: { name: true, permissions: true } },
        customPermissions: true,
      },
    });

    if (!user || user.status !== "ACTIVE") {
      return Response.json({ error: "Session is no longer active" }, { status: 401 });
    }

    if (user.role.name !== "Admin" && user.branchId !== context.session.branchId) {
      return Response.json({ error: "Branch access changed; sign in again" }, { status: 401 });
    }

    const permissions = {
      ...((user.role.permissions as Record<string, boolean>) ?? {}),
      ...((user.customPermissions as Record<string, boolean>) ?? {}),
    };
    if (options.permission && user.role.name !== "Admin" && !hasPermission(permissions, options.permission)) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    return handler({
      ...context,
      tenantPrisma,
      currentUser: {
        id: user.id,
        branchId: user.branchId,
        roleId: user.roleId,
        roleName: user.role.name,
        permissions,
      },
    });
  });
}

function hasTrustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return process.env.NODE_ENV !== "production";
  const host = request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
