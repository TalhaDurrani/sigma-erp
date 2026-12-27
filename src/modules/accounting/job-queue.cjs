/* eslint-disable @typescript-eslint/no-require-imports -- Shared Node worker queue. */
const { randomUUID } = require("node:crypto");

async function claimJob(db, organizationId, leaseSeconds = 60) {
  if (!Number.isInteger(leaseSeconds) || leaseSeconds < 1 || leaseSeconds > 3600) throw Error("Invalid lease duration");
  const token = randomUUID();
  await db.query("BEGIN");
  try {
    const expired = await db.query('UPDATE "FinanceJob" SET status=\'FAILED\',"lastError"=\'Lease expired after final attempt\',"leasedUntil"=NULL,"leaseToken"=NULL,"updatedAt"=NOW() WHERE "organizationId"=$1 AND status=\'RUNNING\' AND "leasedUntil"<NOW() AND attempts >= "maxAttempts" RETURNING id', [organizationId]);
    if (expired.rowCount) await db.query('UPDATE "FinanceJobAttempt" SET status=\'LEASE_EXPIRED\',error=\'Worker lease expired\',"finishedAt"=NOW() WHERE "jobId"=ANY($1::text[]) AND status=\'RUNNING\'', [expired.rows.map(r => r.id)]);
    const result = await db.query(`WITH candidate AS (
      SELECT id FROM "FinanceJob" WHERE "organizationId"=$1 AND attempts < "maxAttempts"
       AND ((status='PENDING' AND "availableAt"<=NOW()) OR (status='RUNNING' AND "leasedUntil"<NOW()))
      ORDER BY "availableAt",id FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE "FinanceJob" j SET status='RUNNING',attempts=attempts+1,"leaseToken"=$2,
     "leasedUntil"=NOW()+($3::int * INTERVAL '1 second'),"updatedAt"=NOW()
     FROM candidate c WHERE j.id=c.id RETURNING j.*`, [organizationId, token, leaseSeconds]);
    const job = result.rows[0];
    if (job) {
      await db.query('UPDATE "FinanceJobAttempt" SET status=\'LEASE_EXPIRED\',error=\'Worker lease expired\',"finishedAt"=NOW() WHERE "jobId"=$1 AND status=\'RUNNING\'', [job.id]);
      await db.query('INSERT INTO "FinanceJobAttempt" (id,"jobId",attempt,"leaseToken",status) VALUES ($1,$2,$3,$4,\'RUNNING\')', [randomUUID(), job.id, job.attempts, token]);
    }
    await db.query("COMMIT"); return job ?? null;
  } catch (e) { await db.query("ROLLBACK"); throw e; }
}

async function finishJob(db, job, status, error = null) {
  await db.query("BEGIN");
  try {
    const result = await finishJobInTransaction(db, job, status, error);
    await db.query("COMMIT"); return result;
  } catch (e) { await db.query("ROLLBACK"); throw e; }
}
async function finishJobInTransaction(db, job, status, error = null) {
    if (!["SUCCEEDED", "FAILED", "UNCONFIGURED", "CANCELLED"].includes(status)) throw Error("Invalid job result");
    const updated = await db.query(`UPDATE "FinanceJob" SET
      status=CASE WHEN $4='FAILED' AND attempts<"maxAttempts" THEN 'PENDING'::"FinanceJobStatus" ELSE $4::"FinanceJobStatus" END,
      "lastError"=$5,"leasedUntil"=NULL,"leaseToken"=NULL,"updatedAt"=NOW(),
      "availableAt"=CASE WHEN $4='FAILED' THEN NOW()+(LEAST(3600,POWER(2,attempts)*5)::int * INTERVAL '1 second') ELSE "availableAt" END,
      "completedAt"=CASE WHEN $4 IN ('SUCCEEDED','CANCELLED') THEN NOW() ELSE NULL END
      WHERE id=$1 AND "organizationId"=$2 AND "leaseToken"=$3 AND status='RUNNING' AND "leasedUntil">=NOW() RETURNING id`,
    [job.id, job.organizationId, job.leaseToken, status, error ? String(error).slice(0, 600) : null]);
    if (updated.rowCount) await db.query('UPDATE "FinanceJobAttempt" SET status=$3,error=$4,"finishedAt"=NOW() WHERE "jobId"=$1 AND "leaseToken"=$2 AND status=\'RUNNING\'', [job.id, job.leaseToken, status, error ? String(error).slice(0, 600) : null]);
    return updated.rowCount === 1;
}

async function processJob(db, job) {
  if (job.kind === "GENERATE_JOURNAL_DRAFT") return require("./recurring-worker.cjs").generateRecurringDraft(db, job, finishJobInTransaction);
  // No external financial delivery is claimed until a configured adapter is available.
  return finishJob(db, job, "UNCONFIGURED", "No configured handler/provider for " + job.kind);
}
module.exports = { claimJob, finishJob, processJob };
