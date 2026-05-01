import { verifyTenantToken, createTenantToken, TENANT_COOKIE_NAME, TENANT_MAX_AGE_SECONDS } from "@/lib/auth/tenant-session";
import { cookies } from "next/headers";

export async function POST(request: Request) {
  try {
    const { branchId } = await request.json();
    
    if (!branchId) {
      return Response.json({ error: "branchId required" }, { status: 400 });
    }

    const cookieStore = await cookies();
    const token = cookieStore.get(TENANT_COOKIE_NAME)?.value;
    
    if (!token) {
      return Response.json({ error: "Not authenticated" }, { status: 401 });
    }

    const session = await verifyTenantToken(token);
    if (!session) {
      return Response.json({ error: "Invalid session" }, { status: 401 });
    }

    // Create new token with updated branch
    const newToken = await createTenantToken({
      userId: session.userId,
      email: session.email,
      name: session.name,
      organizationId: session.organizationId,
      branchId,
      roleId: session.roleId,
      roleName: session.roleName,
      permissions: session.permissions,
    });

    // Update cookie
    cookieStore.set(TENANT_COOKIE_NAME, newToken, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: TENANT_MAX_AGE_SECONDS,
      path: "/",
    });

    return Response.json({ ok: true });
  } catch (err) {
    console.error("Error switching branch:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
