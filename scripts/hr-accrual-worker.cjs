require("dotenv").config({ quiet: true });
const { Client } = require("pg");
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("../prisma/generated/tenant");
const { applyBranchAccrual } = require("../src/modules/hr/accrual.cjs");

let stopping = false;
let wake;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { stopping = true; wake?.(); });

async function run() {
  const once = process.argv.includes("--once");
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL, connectionTimeoutMillis: 10_000 });
  await master.connect();
  try {
    do {
      let failed = false;
      try {
        const tenants = await master.query(`SELECT o.id,o."dbUrl",o."activeModules" FROM "Organization" o
          LEFT JOIN "Subscription" s ON s."organizationId"=o.id
          WHERE o.status='ACTIVE' AND o."provisionStatus"='READY'
            AND (s.id IS NULL OR (s.status='ACTIVE' AND s."expiresAt">NOW())) ORDER BY o.id`);
        for (const tenant of tenants.rows) {
          if (stopping) break;
          if (!Array.isArray(tenant.activeModules) || !tenant.activeModules.some(name => name === "hr" || name === "leave")) continue;
          const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: tenant.dbUrl, max: 3, connectionTimeoutMillis: 10_000 }) });
          try {
            const [migration] = await prisma.$queryRaw`SELECT to_regclass('public."HrLeaveAccrualPolicy"')::text AS name`;
            if (!migration?.name) {
              console.error(JSON.stringify({ organizationId: tenant.id, status: "MIGRATION_REQUIRED" }));
              failed = true;
              continue;
            }
            const branches = await prisma.branch.findMany({ where: { organizationId: tenant.id, status: "ACTIVE",
              accrualPolicies: { some: { organizationId: tenant.id, isActive: true } } },
              select: { id: true, company: { select: { id: true, timezone: true, isDefault: true } } },
            });
            for (const branch of branches) {
              if (stopping) break;
              try {
                const result = await applyBranchAccrual(prisma, { organizationId: tenant.id, branchId: branch.id }, branch.company);
                if (once || Object.values(result).some(Boolean)) console.log(JSON.stringify({ organizationId: tenant.id, branchId: branch.id, ...result }));
              } catch {
                console.error(JSON.stringify({ organizationId: tenant.id, branchId: branch.id, status: "ACCRUAL_FAILED" }));
                failed = true;
              }
            }
          } catch {
            console.error(JSON.stringify({ organizationId: tenant.id, status: "ACCRUAL_TENANT_FAILED" }));
            failed = true;
          } finally { await prisma.$disconnect(); }
        }
      } catch {
        console.error("Leave accrual could not read its control database");
        failed = true;
      }
      if (once) { if (failed) process.exitCode = 1; break; }
      if (!stopping) await new Promise(resolve => {
        const timer = setTimeout(resolve, failed ? 60_000 : 15 * 60_000);
        wake = () => { clearTimeout(timer); resolve(); };
      });
      wake = undefined;
    } while (!stopping);
  } finally { await master.end(); }
}

run().catch(() => { console.error("Leave accrual worker could not connect to its control database"); process.exitCode = 1; });
