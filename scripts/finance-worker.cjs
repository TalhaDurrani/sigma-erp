/* eslint-disable @typescript-eslint/no-require-imports -- Independent production Node worker. */
require("dotenv").config({ quiet: true });
const { Client } = require("pg");
const { claimJob, processJob, finishJob } = require("../src/modules/accounting/job-queue.cjs");
let stopping = false;
process.on("SIGINT", () => { stopping = true; });
process.on("SIGTERM", () => { stopping = true; });
async function run() {
  const master = new Client({ connectionString: process.env.MASTER_DATABASE_URL }); await master.connect();
  try {
    do {
      const tenants = await master.query(`SELECT o.id,o.name,o."dbUrl",o."activeModules" FROM "Organization" o LEFT JOIN "Subscription" s ON s."organizationId"=o.id
        WHERE o.status='ACTIVE' AND o."provisionStatus"='READY' AND (s.id IS NULL OR (s.status='ACTIVE' AND s."expiresAt">NOW())) ORDER BY o.id`);
      for (const tenant of tenants.rows) {
        if (stopping) break;
        if (!Array.isArray(tenant.activeModules) || !tenant.activeModules.some(m => m === "accounting" || m === "expenses")) continue;
        const db = new Client({ connectionString: tenant.dbUrl });
        try {
          await db.connect();
          const ready = (await db.query("SELECT to_regclass('public.\"FinanceJob\"') AS name")).rows[0].name;
          if (!ready) { console.log(JSON.stringify({ organizationId: tenant.id, status: "MIGRATION_REQUIRED" })); continue; }
          for (let i = 0; i < 100 && !stopping; i++) {
            const job = await claimJob(db, tenant.id); if (!job) break;
            try { await processJob(db, job); } catch { await finishJob(db, job, "FAILED", "Worker processing failed; inspect provider configuration"); }
            console.log(JSON.stringify({ organizationId: tenant.id, jobId: job.id, kind: job.kind, attempt: job.attempts }));
          }
        } catch { console.error(JSON.stringify({ organizationId: tenant.id, status: "WORKER_ERROR" })); }
        finally { await db.end().catch(() => {}); }
      }
      if (process.argv.includes("--once")) break;
      if (!stopping) await new Promise(resolve => setTimeout(resolve, 2000));
    } while (!stopping);
  } finally { await master.end(); }
}
run().catch(() => { console.error("Finance worker could not connect to its control database"); process.exitCode = 1; });
