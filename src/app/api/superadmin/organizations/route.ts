import { masterPrisma } from "@/lib/prisma/master";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const search = searchParams.get("search") ?? "";

  const orgs = await masterPrisma.organization.findMany({
    where: {
      ...(status ? { status: status as never } : {}),
      ...(search ? { name: { contains: search, mode: "insensitive" as never } } : {}),
    },
    include: { subscription: true },
    orderBy: { createdAt: "desc" },
  });
  return Response.json(orgs);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, subdomain, dbUrl, maxBranches, activeModules, subscription } = body;
    if (!name || !subdomain || !dbUrl)
      return Response.json({ error: "name, subdomain, dbUrl required" }, { status: 400 });

    const existing = await masterPrisma.organization.findUnique({ where: { subdomain } });
    if (existing)
      return Response.json({ error: "Subdomain already taken" }, { status: 409 });

    const org = await masterPrisma.organization.create({
      data: {
        name,
        subdomain,
        dbUrl,
        maxBranches: maxBranches ?? 1,
        activeModules: activeModules ?? [],
        ...(subscription
          ? {
              subscription: {
                create: {
                  plan: subscription.plan,
                  expiresAt: new Date(subscription.expiresAt),
                },
              },
            }
          : {}),
      },
      include: { subscription: true },
    });
    return Response.json(org, { status: 201 });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Server error" }, { status: 500 });
  }
}
