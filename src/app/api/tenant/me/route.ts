import { verifyTenantToken, TENANT_COOKIE_NAME } from "@/lib/auth/tenant-session";
import { cookies } from "next/headers";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(TENANT_COOKIE_NAME)?.value;
    
    if (!token) {
      return Response.json({ error: "Not authenticated" }, { status: 401 });
    }

    const session = await verifyTenantToken(token);
    if (!session) {
      return Response.json({ error: "Invalid session" }, { status: 401 });
    }

    return Response.json({
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.roleName,
        roleId: session.roleId,
        branchId: session.branchId,
        permissions: session.permissions,
      },
    });
  } catch (err) {
    console.error("Error fetching user:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
