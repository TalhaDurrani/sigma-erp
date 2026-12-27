import { SignJWT, jwtVerify, type JWTPayload } from "jose";

const tenantSecret =
  process.env.TENANT_SESSION_SECRET ??
  (process.env.SESSION_SECRET
    ? `${process.env.SESSION_SECRET}:tenant`
    : "sigma-tenant-fallback-secret-min-32-chars");

const TENANT_SECRET = new TextEncoder().encode(tenantSecret);

export const TENANT_COOKIE_NAME = "sigma_tenant_session";
export const TENANT_MAX_AGE_SECONDS = 60 * 60 * 24; // 1 day

export interface TenantSessionPayload extends JWTPayload {
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  branchId: string | null;
  companyId?: string;
  bookId?: string;
  roleId: string;
  roleName: string;
  permissions: Record<string, boolean>;
}

export async function createTenantToken(
  payload: TenantSessionPayload
): Promise<string> {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TENANT_MAX_AGE_SECONDS}s`)
    .sign(TENANT_SECRET);
}

export async function verifyTenantToken(token: string): Promise<TenantSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, TENANT_SECRET, {
      algorithms: ["HS256"],
    });
    
    return {
      userId: payload.userId as string,
      email: payload.email as string,
      name: payload.name as string,
      organizationId: payload.organizationId as string,
      branchId: payload.branchId as string | null,
      companyId: typeof payload.companyId === "string" ? payload.companyId : undefined,
      bookId: typeof payload.bookId === "string" ? payload.bookId : undefined,
      roleId: payload.roleId as string,
      roleName: payload.roleName as string,
      permissions: payload.permissions as Record<string, boolean>,
    };
  } catch {
    return null;
  }
}
