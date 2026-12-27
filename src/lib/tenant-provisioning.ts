import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { Client } from "pg";
import { createDedicatedTenantClient } from "@/lib/prisma/tenant";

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

  const tenantPrisma = createDedicatedTenantClient(input.dbUrl);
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

      const company = await tx.company.upsert({
        where: { organizationId_code: { organizationId: organization.id, code: "DEFAULT" } },
        update: {},
        create: { organizationId: organization.id, code: "DEFAULT", name: input.organizationName, functionalCurrency: input.currency ?? "USD", reportingCurrency: input.currency ?? "USD", isDefault: true,
          books: { create: { organizationId: organization.id, code: "IFRS", name: "Primary IFRS book", basis: "IFRS", isPrimary: true } } },
      });
      const branch = await tx.branch.upsert({
        where: {
          companyId_name: {
            companyId: company.id,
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
          companyId: company.id,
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

      const admin = await tx.user.upsert({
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
      await tx.companyMembership.upsert({ where: { companyId_userId: { companyId: company.id, userId: admin.id } }, update: { isActive: true }, create: { organizationId: organization.id, companyId: company.id, userId: admin.id } });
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
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_SigmaMigration" (
        "name" TEXT PRIMARY KEY,
        "appliedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const migrations = await readdir(TENANT_MIGRATIONS_DIR, { withFileTypes: true });
    const migrationDirs = migrations
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const migrationDir of migrationDirs) {
      const applied = await client.query<{ exists: boolean }>(
        'SELECT EXISTS (SELECT 1 FROM "_SigmaMigration" WHERE "name" = $1) AS exists',
        [migrationDir]
      );
      if (applied.rows[0]?.exists) continue;

      if (await canBaselineExistingMigration(client, migrationDir)) {
        await recordMigration(client, migrationDir);
        continue;
      }

      const migrationSql = await readFile(
        path.join(TENANT_MIGRATIONS_DIR, migrationDir, "migration.sql"),
        "utf8"
      );

      await client.query("BEGIN");
      try {
        await client.query(migrationSql);
        await recordMigration(client, migrationDir);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

async function canBaselineExistingMigration(client: Client, migrationName: string) {
  if (migrationName === "20260501181204_init") {
    return await tableExists(client, "Organization");
  }

  if (migrationName === "20260502000100_branch_archive_and_user_status") {
    return await columnExists(client, "Branch", "status");
  }

  if (migrationName === "20260831000100_expand_tenant_erp_schema") {
    return await tableExists(client, "SalaryHistory");
  }

  if (migrationName === "20260907000100_accounting_expenses_core") {
    return await tableExists(client, "AccountingSettings");
  }

  return false;
}

async function tableExists(client: Client, tableName: string) {
  const result = await client.query<{ exists: boolean }>(
    "SELECT to_regclass($1) IS NOT NULL AS exists",
    [`public.${quoteIdentifier(tableName)}`]
  );
  return result.rows[0]?.exists === true;
}

async function columnExists(client: Client, tableName: string, columnName: string) {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
    ) AS exists`,
    [tableName, columnName]
  );
  return result.rows[0]?.exists === true;
}

async function recordMigration(client: Client, migrationName: string) {
  await client.query(
    'INSERT INTO "_SigmaMigration" ("name") VALUES ($1) ON CONFLICT ("name") DO NOTHING',
    [migrationName]
  );
}

function tenantDatabaseName(subdomain: string) {
  return `sigma_${subdomain.toLowerCase().replace(/[^a-z0-9_]/g, "_")}`;
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}
