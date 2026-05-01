import { masterPrisma } from "@/lib/prisma/master";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const org = await masterPrisma.organization.findUnique({
    where: { id },
    include: { subscription: true },
  });
  if (!org) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(org);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, dbUrl, maxBranches, activeModules, status, subscription } = body;

    const org = await masterPrisma.organization.update({
      where: { id },
      data: {
        ...(name ? { name } : {}),
        ...(dbUrl ? { dbUrl } : {}),
        ...(maxBranches != null ? { maxBranches } : {}),
        ...(activeModules ? { activeModules } : {}),
        ...(status ? { status } : {}),
        ...(subscription
          ? {
              subscription: {
                upsert: {
                  create: {
                    plan: subscription.plan,
                    expiresAt: new Date(subscription.expiresAt),
                    status: subscription.status ?? "ACTIVE",
                  },
                  update: {
                    plan: subscription.plan,
                    expiresAt: new Date(subscription.expiresAt),
                    status: subscription.status ?? "ACTIVE",
                  },
                },
              },
            }
          : {}),
      },
      include: { subscription: true },
    });
    return Response.json(org);
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    // Soft-delete via status change (archive)
    const org = await masterPrisma.organization.update({
      where: { id },
      data: { status: "SUSPENDED" },
    });
    return Response.json(org);
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
