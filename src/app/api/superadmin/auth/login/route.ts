import { masterPrisma } from "@/lib/prisma/master";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { createSessionToken, COOKIE_NAME, MAX_AGE_SECONDS } from "@/lib/auth/session";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    if (!email || !password)
      return Response.json({ error: "Email and password required" }, { status: 400 });

    const admin = await masterPrisma.superAdmin.findUnique({ where: { email } });
    if (!admin)
      return Response.json({ error: "Invalid credentials" }, { status: 401 });

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid)
      return Response.json({ error: "Invalid credentials" }, { status: 401 });

    const token = await createSessionToken({ adminId: admin.id, email: admin.email, name: admin.name });
    const cookieStore = await cookies();
    cookieStore.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: MAX_AGE_SECONDS,
      path: "/",
    });

    return Response.json({ ok: true, name: admin.name });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
