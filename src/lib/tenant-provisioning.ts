import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { Client } from "pg";
import { createTenantClient } from "@/lib/prisma/tenant";

type ProvisionTenantInput = {
  organizationId: string;
  organizationName: string;
  subdomain: string;
  dbUrl: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  currency?: string;
};

const TENANT_MIGRATIONS_DIR = path.join(
  process.cwd(),
  "prisma",
  "migrations",
  "tenant"
);

export function buildTenantDatabaseUrl(subdomain: string): string {
  const masterUrl = process.env.MASTER_DATABASE_URL;
  if (!masterUrl) {
    throw new Error("MASTER_DATABASE_URL is required to derive tenant database URLs");
  }

  const url = new URL(masterUrl);
  url.pathname = `/${tenantDatabaseName(subdomain)}`;
  return url.toString();
}

export async function provisionTenant(input: ProvisionTenantInput) {
  await ensureTenantDatabase(input.dbUrl);
  await ensureTenantSchema(input.dbUrl);

  const tenantPrisma = createTenantClient(input.dbUrl);
  try {
    const passwordHash = await bcrypt.hash(input.adminPassword, 10);

    await tenantPrisma.$transaction(async (tx) => {
      const organization = await tx.organization.upsert({
        where: { subdomain: input.subdomain },
        update: {
          name: input.organizationName,
          currency: input.currency ?? "USD",
        },
        create: {
          id: input.organizationId,
          name: input.organizationName,
          subdomain: input.subdomain,
          currency: input.currency ?? "USD",
        },
      });

      const branch = await tx.branch.upsert({
        where: {
          organizationId_name: {
            organizationId: organization.id,
            name: "Head Office",
          },
        },
        update: {
          isHeadOffice: true,
          status: "ACTIVE",
          archivedAt: null,
        },
        create: {
          organizationId: organization.id,
          name: "Head Office",
          isHeadOffice: true,
          status: "ACTIVE",
        },
      });

      const existingAdminRole = await tx.role.findFirst({
        where: {
          organizationId: organization.id,
          branchId: null,
          name: "Admin",
        },
      });

      const adminRole = existingAdminRole
        ? await tx.role.update({
            where: { id: existingAdminRole.id },
            data: {
              isSystem: true,
              permissions: { "*": true },
            },
          })
        : await tx.role.create({
            data: {
              organizationId: organization.id,
              name: "Admin",
              isSystem: true,
              permissions: { "*": true },
            },
          });

      await tx.user.upsert({
        where: {
          organizationId_email: {
            organizationId: organization.id,
            email: input.adminEmail,
          },
        },
        update: {
          name: input.adminName,
          passwordHash,
          roleId: adminRole.id,
          branchId: branch.id,
          status: "ACTIVE",
          deletedAt: null,
        },
        create: {
          organizationId: organization.id,
          branchId: branch.id,
          name: input.adminName,
          email: input.adminEmail,
          passwordHash,
          roleId: adminRole.id,
          status: "ACTIVE",
        },
      });
    });
  } finally {
    await tenantPrisma.$disconnect();
  }
}

async function ensureTenantDatabase(dbUrl: string) {
  const targetUrl = new URL(dbUrl);
  const databaseName = targetUrl.pathname.replace(/^\//, "");
  const adminUrl = new URL(process.env.MASTER_DATABASE_URL ?? dbUrl);

  const client = new Client({ connectionString: adminUrl.toString() });
  await client.connect();
  try {
    const existing = await client.query<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)",
      [databaseName]
    );

    if (!existing.rows[0]?.exists) {
      await client.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    }
  } finally {
    await client.end();
  }
}

async function ensureTenantSchema(dbUrl: string) {
  const client = new Client({ connectionString: dbUrl });
  await client.connect();
  try {
    const existing = await client.query<{ exists: boolean }>(
      "SELECT to_regclass('public.\"Organization\"') IS NOT NULL AS exists"
    );

    if (!existing.rows[0]?.exists) {
      const migrations = await readdir(TENANT_MIGRATIONS_DIR, { withFileTypes: true });
      const migrationDirs = migrations
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();

      for (const migrationDir of migrationDirs) {
        const migrationSql = await readFile(
          path.join(TENANT_MIGRATIONS_DIR, migrationDir, "migration.sql"),
          "utf8"
        );
        await client.query(migrationSql);
      }
      return;
    }

    const hasBranchStatus = await client.query<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Branch' AND column_name = 'status')"
    );

    if (!hasBranchStatus.rows[0]?.exists) {
      const migrationSql = await readFile(
        path.join(
          TENANT_MIGRATIONS_DIR,
          "20260502000100_branch_archive_and_user_status",
          "migration.sql"
        ),
        "utf8"
      );
      await client.query(migrationSql);
    }
  } finally {
    await client.end();
  }
}

function tenantDatabaseName(subdomain: string) {
  return `sigma_${subdomain.toLowerCase().replace(/[^a-z0-9_]/g, "_")}`;
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}
