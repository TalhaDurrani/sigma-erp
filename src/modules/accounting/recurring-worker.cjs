/* eslint-disable @typescript-eslint/no-require-imports -- Transactional production worker handler. */
const { randomUUID } = require("node:crypto");
const { postingFingerprint } = require("./posting-fingerprint.cjs");
const { calendarDay, nextOccurrence, zonedStart } = require("./recurrence.cjs");
async function generateRecurringDraft(db, job, finish) {
  await db.query("BEGIN");
  try {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", ["recurring:" + (job.payload?.templateId ?? job.id)]);
    const held = await db.query('SELECT id FROM "FinanceJob" WHERE id=$1 AND "organizationId"=$2 AND "leaseToken"=$3 AND status=\'RUNNING\' AND "leasedUntil">=clock_timestamp() FOR UPDATE', [job.id, job.organizationId, job.leaseToken]);
    if (!held.rowCount) { await db.query("ROLLBACK"); return false; }
    const template = (await db.query(`SELECT t.*,t."startDate"::text AS "startDate",t."nextDate"::text AS "nextDate",t."endDate"::text AS "endDate",c.timezone,u.status AS "userStatus",u."deletedAt",u."branchId" AS "userBranch",r.name AS "roleName",r.permissions AS "rolePermissions",u."customPermissions",m.permissions AS "companyPermissions",m."isActive" AS "membershipActive",b."isActive" AS "bookActive",br.status AS "branchStatus"
      FROM "RecurringJournalTemplate" t JOIN "Company" c ON c.id=t."companyId" AND c."organizationId"=t."organizationId"
      JOIN "User" u ON u.id=t."preparedById" AND u."organizationId"=t."organizationId" JOIN "Role" r ON r.id=u."roleId"
      JOIN "AccountingBook" b ON b.id=t."bookId" AND b."companyId"=t."companyId"
      JOIN "Branch" br ON br.id=t."branchId" AND br."companyId"=t."companyId"
      LEFT JOIN "CompanyMembership" m ON m."companyId"=t."companyId" AND m."userId"=t."preparedById" AND m."organizationId"=t."organizationId"
      WHERE t.id=$1 AND t."organizationId"=$2 AND t."companyId"=$3 AND t."bookId"=$4 FOR UPDATE OF t`, [job.payload?.templateId, job.organizationId, job.companyId, job.bookId])).rows[0];
    const rolePermissions = { ...(template?.rolePermissions ?? {}), ...(template?.customPermissions ?? {}) }, companyPermissions = template?.companyPermissions ?? {};
    const permitted = template && template.branchId === job.branchId && template.userStatus === "ACTIVE" && !template.deletedAt && template.membershipActive && template.bookActive && template.branchStatus === "ACTIVE"
      && companyPermissions["*"] !== false && companyPermissions["accounting.prepare"] !== false
      && rolePermissions["accounting.prepare"] !== false && (template.roleName === "Admin" || ((rolePermissions["*"] || rolePermissions["accounting.prepare"] || rolePermissions["accounting.entries.manage"]) && template.userBranch === template.branchId));
    if (!permitted || !template.isActive) {
      const result = await finish(db, job, "CANCELLED", "Recurring template is paused or its preparer/company access is no longer active"); await db.query("COMMIT"); return result;
    }
    const occurrence = calendarDay(job.payload.accountingDate);
    if (calendarDay(template.nextDate) !== occurrence || (template.endDate && occurrence > calendarDay(template.endDate))) {
      const result = await finish(db, job, "CANCELLED", "Recurring occurrence is outside the active schedule"); await db.query("COMMIT"); return result;
    }
    const payload = { ...template.payload, branchId: template.branchId, date: occurrence + "T00:00:00.000Z" };
    const accountIds = [...new Set(payload.lines.map(l => l.accountId))];
    const accounts = await db.query('SELECT id FROM "Account" WHERE id=ANY($1::text[]) AND "organizationId"=$2 AND "companyId"=$3 AND "isActive"=TRUE AND ("branchId" IS NULL OR "branchId"=$4)', [accountIds, job.organizationId, job.companyId, template.branchId]);
    const journal = await db.query('SELECT id FROM "AccountingJournal" WHERE id=$1 AND "organizationId"=$2 AND "companyId"=$3 AND "isActive"=TRUE AND ("branchId" IS NULL OR "branchId"=$4)', [payload.journalId, job.organizationId, job.companyId, template.branchId]);
    if (accounts.rowCount !== accountIds.length || !journal.rowCount) {
      const result = await finish(db, job, "UNCONFIGURED", "Recurring journal accounts or journal are unavailable"); await db.query("COMMIT"); return result;
    }
    const draftId = randomUUID();
    await db.query('INSERT INTO "JournalDraft" (id,"organizationId","companyId","bookId","branchId",kind,payload,fingerprint,"preparedById","originJobId","sourceTemplateId","updatedAt") VALUES ($1,$2,$3,$4,$5,\'RECURRING\',$6,$7,$8,$9,$10,NOW()) ON CONFLICT ("originJobId") DO NOTHING', [draftId, job.organizationId, job.companyId, job.bookId, template.branchId, JSON.stringify(payload), postingFingerprint(payload), template.preparedById, job.id, template.id]);
    await db.query('INSERT INTO "AuditLog" (id,"organizationId","branchId","actorUserId",action,"entityType","entityId",payload,"createdAt") VALUES ($1,$2,$3,$4,\'GENERATE\',\'RecurringJournalTemplate\',$5,$6,NOW())', [randomUUID(), job.organizationId, template.branchId, template.preparedById, template.id, JSON.stringify({ draftId, accountingDate: occurrence, jobId: job.id })]);
    const next = nextOccurrence(occurrence, template.frequency, template.startDate);
    const active = !template.endDate || next <= calendarDay(template.endDate);
    await db.query('UPDATE "RecurringJournalTemplate" SET "nextDate"=$2::date,"isActive"=$3 WHERE id=$1', [template.id, next, active]);
    if (active) await db.query('INSERT INTO "FinanceJob" (id,"organizationId","companyId","bookId","branchId",kind,"deduplicationKey",payload,"availableAt","updatedAt") VALUES ($1,$2,$3,$4,$5,\'GENERATE_JOURNAL_DRAFT\',$6,$7,$8,NOW()) ON CONFLICT ("organizationId","companyId","deduplicationKey") DO NOTHING', [randomUUID(), job.organizationId, job.companyId, job.bookId, template.branchId, `recurring:${template.id}:${next}`, JSON.stringify({ templateId: template.id, accountingDate: next }), zonedStart(next, template.timezone)]);
    const result = await finish(db, job, "SUCCEEDED");
    if (!result) { await db.query("ROLLBACK"); return false; }
    await db.query("COMMIT"); return true;
  } catch (e) { await db.query("ROLLBACK"); throw e; }
}
module.exports = { generateRecurringDraft };
