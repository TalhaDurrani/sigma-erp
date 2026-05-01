import { masterPrisma } from "@/lib/prisma/master";
import bcrypt from "bcryptjs";

// Creates the first SuperAdmin — only works if zero super admins exist
export async function POST(request: Request) {
  try {
    const count = await masterPrisma.superAdmin.count();
    if (count > 0)
      return Response.json({ error: "Setup already complete" }, { status: 400 });

    const { name, email, password } = await request.json();
    if (!name || !email || !password)
      return Response.json({ error: "name, email, password required" }, { status: 400 });

    const passwordHash = await bcrypt.hash(password, 10);
    const admin = await masterPrisma.superAdmin.create({
      data: { name, email, passwordHash },
    });

    return Response.json({ ok: true, id: admin.id, email: admin.email });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function GET() {
  const count = await masterPrisma.superAdmin.count();
  return Response.json({ setupRequired: count === 0 });
}
