import { cookies } from "next/headers";
import { TENANT_COOKIE_NAME } from "@/lib/auth/tenant-session";

export async function POST() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(TENANT_COOKIE_NAME);
    return Response.json({ ok: true });
  } catch (err) {
    console.error("Logout error:", err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
