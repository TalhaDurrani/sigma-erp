import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { journalEntrySchema } from "@/modules/accounting/schemas";
import { AccountingError, postJournalEntryInTransaction } from "@/modules/accounting/service";
import { postingFingerprint, roundedMoney } from "@/modules/accounting/precision";

export type JournalScope = { organizationId: string; companyId: string; bookId: string; branchId?: string | null; actorUserId: string };
function readPayload(value: unknown) {
  const result = journalEntrySchema.safeParse(value);
  if (!result.success) throw new AccountingError("Invalid journal payload", 422);
  return result.data;
}

export async function journalPreview(tx: Prisma.TransactionClient, scope: JournalScope, value: unknown, requireBalance = true) {
  const payload = readPayload(value);
  if (scope.branchId !== undefined && payload.branchId !== scope.branchId) throw new AccountingError("Journal branch access denied", 403);
  const [settings, book, journal, accounts] = await Promise.all([
    tx.accountingSettings.findFirst({ where: { companyId: scope.companyId, organizationId: scope.organizationId } }),
    tx.accountingBook.findFirst({ where: { id: scope.bookId, companyId: scope.companyId, organizationId: scope.organizationId, isActive: true } }),
    tx.accountingJournal.findFirst({ where: { id: payload.journalId, companyId: scope.companyId, organizationId: scope.organizationId, isActive: true } }),
    tx.account.findMany({ where: { id: { in: payload.lines.map(l => l.accountId) }, companyId: scope.companyId, organizationId: scope.organizationId, isActive: true } }),
  ]);
  if (!settings || !book) throw new AccountingError("Configure company accounting and an active book first", 409);
  if (!journal || (journal.branchId && journal.branchId !== payload.branchId)) throw new AccountingError("Journal is unavailable in this company/branch", 422);
  if (payload.branchId && !await tx.branch.findFirst({ where: { id: payload.branchId, organizationId: scope.organizationId, companyId: scope.companyId, status: "ACTIVE" } })) throw new AccountingError("Invalid company branch", 422);
  if (payload.lines.some(l => !accounts.some(a => a.id === l.accountId && (!a.branchId || a.branchId === payload.branchId)))) throw new AccountingError("Invalid account in the journal company/branch", 422);
  let debit = new Prisma.Decimal(0), credit = new Prisma.Decimal(0), roundedDebit = new Prisma.Decimal(0), roundedCredit = new Prisma.Decimal(0);
  const lines = payload.lines.map(l => {
    const d = new Prisma.Decimal(l.debit ?? 0), c = new Prisma.Decimal(l.credit ?? 0);
    if (!d.isZero() && !c.isZero()) throw new AccountingError("A journal line cannot contain both debit and credit", 422);
    debit = debit.plus(d); credit = credit.plus(c);
    const rd = roundedMoney(d, settings.baseCurrency), rc = roundedMoney(c, settings.baseCurrency);
    roundedDebit = roundedDebit.plus(rd); roundedCredit = roundedCredit.plus(rc);
    return { ...l, debit: rd.toFixed(6), credit: rc.toFixed(6), account: accounts.find(a => a.id === l.accountId)!.name };
  });
  if (requireBalance && (debit.isZero() || !debit.equals(credit))) throw new AccountingError("Journal entry is not balanced", 422);
  if (requireBalance && roundedDebit.isZero() && roundedCredit.isZero()) throw new AccountingError("Posting rounds to zero", 422);
  const difference = roundedDebit.minus(roundedCredit);
  if (requireBalance && !difference.isZero() && !settings.roundingAccountId) throw new AccountingError("Configure a rounding account before submitting this journal", 409);
  const closed = await tx.fiscalPeriod.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, status: "CLOSED", startsAt: { lte: payload.date }, endsAt: { gte: payload.date } } });
  if (requireBalance && (closed || (settings.lockDate && payload.date <= settings.lockDate))) throw new AccountingError("The accounting date is locked or the fiscal period is closed", 409);
  return { payload, lines, currency: settings.baseCurrency, debit: debit.toFixed(6), credit: credit.toFixed(6), roundedDebit: roundedDebit.toFixed(6), roundedCredit: roundedCredit.toFixed(6), roundingDifference: difference.toFixed(6), roundingAccountId: settings.roundingAccountId };
}

export async function saveJournalDraft(client: PrismaClient, scope: JournalScope, value: unknown, existing?: { id: string; revision: number }, kind: "MANUAL" | "OPENING" | "ALLOCATION" = "MANUAL", requestKey?: string) {
  return client.$transaction(tx => saveJournalDraftInTransaction(tx, scope, value, existing, kind, requestKey));
}

export async function saveJournalDraftInTransaction(tx: Prisma.TransactionClient, scope: JournalScope, value: unknown, existing?: { id: string; revision: number }, kind: "MANUAL" | "OPENING" | "ALLOCATION" = "MANUAL", requestKey?: string, preparationFingerprint?: string) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const preview = await journalPreview(tx, scope, value, false);
    if (!existing && requestKey) {
      const previous = await tx.journalDraft.findFirst({ where: { organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, requestKey } });
      if (previous) {
        if (previous.kind !== kind || previous.fingerprint !== postingFingerprint(preview.payload) || previous.preparedById !== scope.actorUserId || previous.branchId !== (preview.payload.branchId ?? null)) throw new AccountingError("Draft request key conflicts with an existing preparation", 409);
        return previous;
      }
    }
    if (existing) {
      const draft = await tx.journalDraft.findFirst({ where: { id: existing.id, organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, ...(scope.branchId === undefined ? {} : { branchId: scope.branchId }) } });
      if (!draft) throw new AccountingError("Journal draft not found", 404);
      if (draft.preparedById !== scope.actorUserId || !["DRAFT", "REJECTED"].includes(draft.status) || draft.revision !== existing.revision) throw new AccountingError("Draft changed, is locked, or belongs to another preparer", 409);
    }
    const data = { branchId: preview.payload.branchId, payload: JSON.parse(JSON.stringify(preview.payload)) as Prisma.InputJsonValue, fingerprint: postingFingerprint(preview.payload), approvedById: null, approvedAt: null, rejectionReason: null, status: "DRAFT" as const };
    const draft = existing ? await tx.journalDraft.update({ where: { id: existing.id }, data: { ...data, revision: { increment: 1 } } }) : await tx.journalDraft.create({ data: { ...data, kind, requestKey, preparationFingerprint, organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, preparedById: scope.actorUserId } });
    await tx.auditLog.create({ data: { organizationId: scope.organizationId, branchId: draft.branchId, actorUserId: scope.actorUserId, action: existing ? "UPDATE" : "CREATE", entityType: "JournalDraft", entityId: draft.id, payload: { revision: draft.revision, fingerprint: draft.fingerprint } } });
    return draft;
}

export async function journalCommand(client: PrismaClient, scope: JournalScope, id: string, action: "submit" | "approve" | "reject" | "post" | "cancel", reason?: string) {
  return client.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${scope.organizationId}, 0))::text`;
    const draft = await tx.journalDraft.findFirst({ where: { id, organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, ...(scope.branchId === undefined ? {} : { branchId: scope.branchId }) } });
    if (!draft) throw new AccountingError("Journal draft not found", 404);
    if (action === "post" && draft.status === "POSTED") return draft;
    if (["submit", "cancel"].includes(action) && draft.preparedById !== scope.actorUserId) throw new AccountingError("Only the preparer may submit or cancel this journal", 403);
    if (["approve", "reject"].includes(action) && draft.preparedById === scope.actorUserId) throw new AccountingError("You cannot review your own journal", 403);
    if (action === "submit" && draft.status !== "DRAFT") throw new AccountingError("Only draft journals may be submitted", 409);
    if (["approve", "reject"].includes(action) && draft.status !== "SUBMITTED") throw new AccountingError("Only submitted journals may be reviewed", 409);
    if (action === "post" && draft.status !== "APPROVED") throw new AccountingError("Only approved journals may be posted", 409);
    if (action === "cancel" && !["DRAFT", "REJECTED"].includes(draft.status)) throw new AccountingError("Only draft or rejected journals may be cancelled", 409);
    if (action === "reject" && (!reason || reason.trim().length < 3)) throw new AccountingError("Provide a rejection reason", 422);
    const preview = ["submit", "approve", "post"].includes(action) ? await journalPreview(tx, scope, draft.payload) : null;
    let postedEntryId: string | undefined;
    if (action === "post" && preview) {
      const entry = await postJournalEntryInTransaction(tx, { ...preview.payload, organizationId: scope.organizationId, companyId: scope.companyId, bookId: scope.bookId, actorUserId: scope.actorUserId, sourceType: "MANUAL_JOURNAL", sourceId: draft.id, idempotencyKey: `draft:${draft.id}` });
      postedEntryId = entry.id;
    }
    const status = { submit: "SUBMITTED", approve: "APPROVED", reject: "REJECTED", post: "POSTED", cancel: "CANCELLED" }[action] as "SUBMITTED" | "APPROVED" | "REJECTED" | "POSTED" | "CANCELLED";
    const saved = await tx.journalDraft.update({ where: { id }, data: { status, ...(action === "submit" ? { submittedAt: new Date() } : {}), ...(action === "approve" ? { approvedById: scope.actorUserId, approvedAt: new Date() } : {}), ...(action === "reject" ? { rejectionReason: reason } : {}), ...(postedEntryId ? { postedEntryId } : {}) } });
    await tx.auditLog.create({ data: { organizationId: scope.organizationId, branchId: draft.branchId, actorUserId: scope.actorUserId, action: action.toUpperCase(), entityType: "JournalDraft", entityId: draft.id, payload: { revision: draft.revision, fingerprint: draft.fingerprint, reason: reason ?? null, postedEntryId: postedEntryId ?? null } } });
    return saved;
  });
}
