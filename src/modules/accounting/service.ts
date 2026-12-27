import { Prisma, type PrismaClient } from "../../../prisma/generated/tenant";
import { getLocalizationPack } from "@/modules/accounting/localizations";
import { AccountingDecimal, postingFingerprint, roundedMoney } from "@/modules/accounting/precision";
import { hasFxLedgerValuationConflict } from "@/modules/accounting/fx-guard";
import { createHash } from "node:crypto";

export type PostingLine = {
  accountId: string;
  debit?: string | number;
  credit?: string | number;
  label?: string;
  currency?: string;
  amountCurrency?: string | number;
  exchangeRate?: string | number;
  branchId?: string | null;
  // Subledger settlements must clear the same account the source actually used.
  skipBookMapping?: boolean;
};

export async function ensureAccountingSetup(
  client: PrismaClient,
  input: { organizationId: string; companyId: string; currency: string; packId?: string; countryCode?: string; fiscalYearStartMonth?: number; fiscalYearStartDay?: number; requireJournalApproval?: boolean }
) {
  return client.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))::text`;
    const posted = await tx.journalEntry.count({
      where: { organizationId: input.organizationId, companyId: input.companyId, status: { in: ["POSTED", "REVERSED"] } },
    });
    const company = await tx.company.findFirst({ where: { id: input.companyId, organizationId: input.organizationId } });
    if (!company) throw new AccountingError("Company not found", 404);
    const current = await tx.accountingSettings.findUnique({ where: { companyId: input.companyId } });
    const pack = getLocalizationPack(input.packId ?? current?.localizationPack ?? "generic-v1");

    if (current && posted > 0 && input.packId && input.packId !== current.localizationPack) {
      throw new AccountingError("Localization cannot change after entries are posted", 409);
    }

    if (current && posted > 0 && (current.baseCurrency !== input.currency || (input.countryCode && current.countryCode !== input.countryCode)
      || (input.fiscalYearStartMonth && current.fiscalYearStartMonth !== input.fiscalYearStartMonth)
      || (input.fiscalYearStartDay && current.fiscalYearStartDay !== input.fiscalYearStartDay))) {
      throw new AccountingError("Currency, country and fiscal calendar cannot change after posting", 409);
    }
    const accountIds = new Map<string, string>();
    for (const account of pack.accounts) {
      const existing = await tx.account.findFirst({
        where: { organizationId: input.organizationId, companyId: input.companyId, branchId: null, code: account.code },
      });
      const saved = existing ?? (await tx.account.create({
        data: { organizationId: input.organizationId, companyId: input.companyId, code: account.code, name: account.name, type: account.type },
      }));
      accountIds.set(account.code, saved.id);
    }

    for (const journal of pack.journals) {
      await tx.accountingJournal.upsert({
        where: { companyId_code: { companyId: input.companyId, code: journal.code } },
        update: { name: journal.name, type: journal.type, isActive: true },
        create: { organizationId: input.organizationId, companyId: input.companyId, ...journal },
      });
    }

    await tx.company.update({ where: { id: input.companyId }, data: { status: "ACTIVE", functionalCurrency: input.currency, countryCode: input.countryCode ?? current?.countryCode ?? company.countryCode ?? pack.countryCode, fiscalYearStartMonth: input.fiscalYearStartMonth ?? current?.fiscalYearStartMonth ?? company.fiscalYearStartMonth, fiscalYearStartDay: input.fiscalYearStartDay ?? current?.fiscalYearStartDay ?? company.fiscalYearStartDay } });
    return tx.accountingSettings.upsert({
      where: { companyId: input.companyId },
      update: {
        ...(input.requireJournalApproval === undefined ? {} : { requireJournalApproval: input.requireJournalApproval }),
        roundingAccountId: current?.roundingAccountId ?? accountIds.get("599000"),
        baseCurrency: input.currency,
        countryCode: input.countryCode ?? current?.countryCode ?? pack.countryCode,
        localizationPack: pack.id,
        fiscalYearStartMonth: input.fiscalYearStartMonth ?? current?.fiscalYearStartMonth ?? company.fiscalYearStartMonth,
        fiscalYearStartDay: input.fiscalYearStartDay ?? current?.fiscalYearStartDay ?? company.fiscalYearStartDay,
        defaultReceivableId: accountIds.get("110000"),
        defaultPayableId: accountIds.get("200000"),
        employeePayableId: accountIds.get("210000"),
        exchangeGainAccountId: accountIds.get("490000"),
        exchangeLossAccountId: accountIds.get("590000"),
      },
      create: {
        requireJournalApproval: input.requireJournalApproval ?? true,
        roundingAccountId: accountIds.get("599000"),
        organizationId: input.organizationId,
        companyId: input.companyId,
        baseCurrency: input.currency || pack.currency,
        countryCode: input.countryCode ?? company.countryCode ?? pack.countryCode,
        localizationPack: pack.id,
        fiscalYearStartMonth: input.fiscalYearStartMonth ?? current?.fiscalYearStartMonth ?? company.fiscalYearStartMonth,
        fiscalYearStartDay: input.fiscalYearStartDay ?? current?.fiscalYearStartDay ?? company.fiscalYearStartDay,
        defaultReceivableId: accountIds.get("110000"),
        defaultPayableId: accountIds.get("200000"),
        employeePayableId: accountIds.get("210000"),
        exchangeGainAccountId: accountIds.get("490000"),
        exchangeLossAccountId: accountIds.get("590000"),
      },
    });
  });
}

export async function postJournalEntry(
  client: PrismaClient,
  input: {
    organizationId: string;
    companyId: string;
    bookId?: string;
    branchId?: string | null;
    journalId: string;
    date: Date;
    description: string;
    reference?: string;
    sourceType?: string;
    sourceId?: string;
    idempotencyKey?: string;
    actorUserId: string;
    lines: PostingLine[];
    afterPost?: (tx: Prisma.TransactionClient, entryId: string) => Promise<void>;
  }
) {
  return client.$transaction((tx) => postJournalEntryInTransaction(tx, input));
}

// Operational events commit all enabled books and the source mutation together.
// Book-specific recognition policies may supply different lines through their own services.
type OperationalPosting = Omit<Parameters<typeof postJournalEntry>[1], "bookId"> & {
  eventType?: string;
  eventVersion?: number;
  linesByBook?: Record<string, PostingLine[]>;
  afterPostAll?: (tx: Prisma.TransactionClient, entries: { id: string; bookId: string }[]) => Promise<void>;
};

export async function mapPostingLines<T extends PostingLine>(
  tx: Prisma.TransactionClient,
  scope: { organizationId: string; companyId: string; bookId: string; eventType: string; date: Date },
  lines: T[],
) {
  const { date, ...identity } = scope;
  const mapping = await tx.bookAccountMapping.findMany({
    where: { ...identity, sourceAccountId: { in: [...new Set(lines.filter(line => !line.skipBookMapping).map(line => line.accountId))] }, validFrom: { lte: date }, OR: [{ validTo: null }, { validTo: { gte: date } }] },
  });
  const targets = new Map<string, string>();
  for (const row of mapping) {
    if (targets.has(row.sourceAccountId)) throw new AccountingError("Conflicting effective account mappings", 409);
    targets.set(row.sourceAccountId, row.targetAccountId);
  }
  return lines.map(line => line.skipBookMapping || !targets.has(line.accountId) ? line : { ...line, accountId: targets.get(line.accountId)! });
}

export async function postOperationalEntries(client: PrismaClient, input: OperationalPosting) {
  return client.$transaction(tx => postOperationalEntriesInTransaction(tx, input));
}

export async function postOperationalEntriesInTransaction(tx: Prisma.TransactionClient, input: OperationalPosting) {
    if (!input.sourceType || !input.sourceId || !input.idempotencyKey) throw new AccountingError("Operational postings require a stable source event and request key", 422);
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))::text`;
    const eventType = input.eventType ?? input.sourceType, eventVersion = input.eventVersion ?? 1;
    if (!Number.isInteger(eventVersion) || eventVersion < 1) throw new AccountingError("Source event version must be a positive integer", 422);
    const fingerprint = createHash("sha256").update(JSON.stringify([postingFingerprint(input), input.sourceType, input.sourceId, eventType, eventVersion, Object.entries(input.linesByBook ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([id, lines]) => [id, postingFingerprint({ ...input, lines })])])).digest("hex");
    const previousEvent = await tx.accountingSourceEvent.findFirst({ where: { organizationId: input.organizationId, companyId: input.companyId, OR: [{ requestKey: input.idempotencyKey }, { sourceType: input.sourceType, sourceId: input.sourceId, eventType, eventVersion }] } });
    if (previousEvent) {
      if (previousEvent.fingerprint !== fingerprint || previousEvent.requestKey !== input.idempotencyKey) throw new AccountingError("Source event or request key was already used for a different posting", 409);
      const result = previousEvent.result as { primaryEntryId?: string } | null;
      if (!result?.primaryEntryId) throw new AccountingError("Source event result is unavailable", 409);
      return tx.journalEntry.findFirstOrThrow({ where: { id: result.primaryEntryId, organizationId: input.organizationId, companyId: input.companyId }, include: { journalItems: { include: { account: true } }, journal: true } });
    }
    const books = await tx.accountingBook.findMany({ where: { organizationId: input.organizationId, companyId: input.companyId, isActive: true }, orderBy: { isPrimary: "desc" } });
    if (!books.length || !books[0].isPrimary) throw new AccountingError("Primary accounting book is unavailable", 409);
    const legacyPrimary = await tx.journalEntry.findFirst({ where: { organizationId: input.organizationId, companyId: input.companyId, bookId: books[0].id, idempotencyKey: input.idempotencyKey } });
    if (Object.keys(input.linesByBook ?? {}).some(id => !books.some(b => b.id === id))) throw new AccountingError("Per-book lines reference an unavailable company book", 422);
    const event = await tx.accountingSourceEvent.create({ data: { organizationId: input.organizationId, companyId: input.companyId, sourceType: input.sourceType, sourceId: input.sourceId, eventType, eventVersion, requestKey: input.idempotencyKey, fingerprint } });
    const entries: { id: string; bookId: string }[] = [];
    let primary;
    for (const book of books) {
      const sourceLines = input.linesByBook?.[book.id] ?? input.lines;
      const lines = await mapPostingLines(tx, { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, eventType, date: input.date }, sourceLines);
      const sourceId = eventVersion === 1 && eventType === input.sourceType ? input.sourceId : `${input.sourceId}:${eventType}:${eventVersion}`;
      const entry = await postJournalEntryInTransaction(tx, { ...input, sourceId, lines, bookId: book.id, afterPost: undefined });
      entries.push({ id: entry.id, bookId: book.id });
      if (book.isPrimary) primary = entry;
    }
    if (!primary) throw new AccountingError("Primary posting failed", 409);
    if (!legacyPrimary) {
      await input.afterPost?.(tx, primary.id);
      await input.afterPostAll?.(tx, entries);
    }
    await tx.accountingSourceEvent.update({ where: { id: event.id }, data: { result: { primaryEntryId: primary.id, entryIds: entries.map(entry => entry.id), bookIds: entries.map(entry => entry.bookId) } } });
    return primary;
}

export async function postJournalEntryInTransaction(
  tx: Prisma.TransactionClient,
  input: Parameters<typeof postJournalEntry>[1]
) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))::text`;
    const settings = await tx.accountingSettings.findUnique({ where: { companyId: input.companyId } });
    if (!settings) throw new AccountingError("Accounting is not configured", 409);
    if (!Number.isFinite(input.date.valueOf())) throw new AccountingError("Invalid accounting date", 422);
    const fingerprint = postingFingerprint(input);
    if (settings.organizationId !== input.organizationId) throw new AccountingError("Company not found", 404);
    const book = await tx.accountingBook.findFirst({ where: { organizationId: input.organizationId, companyId: input.companyId, isActive: true, ...(input.bookId ? { id: input.bookId } : { isPrimary: true }) } });
    if (!book) throw new AccountingError("Accounting book not found", 422);
    if (input.idempotencyKey) {
      const existing = await tx.journalEntry.findFirst({
        where: { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, idempotencyKey: input.idempotencyKey },
        include: { journalItems: true },
      });
      if (existing) {
        if (existing.requestFingerprint) {
          if (existing.requestFingerprint !== fingerprint || existing.sourceType !== (input.sourceType ?? null) || existing.sourceId !== (input.sourceId ?? null)) throw new AccountingError("Idempotency key was already used for a different posting", 409);
          return existing;
        }
        const same = existing.journalId === input.journalId
          && existing.date.getTime() === input.date.getTime()
          && existing.branchId === (input.branchId ?? null)
          && existing.description === input.description
          && existing.sourceType === (input.sourceType ?? null)
          && existing.sourceId === (input.sourceId ?? null)
          && existing.reference === (input.reference ?? null)
          && existing.journalItems.length === input.lines.length
          && JSON.stringify(existing.journalItems.map((line) => JSON.stringify([
            line.accountId, line.debit.toString(), line.credit.toString(), line.label,
            line.branchId, line.currency, line.amountCurrency?.toString() ?? null, line.exchangeRate?.toString() ?? null,
          ])).sort()) === JSON.stringify(input.lines.map((line) => JSON.stringify([
            line.accountId, new Prisma.Decimal(line.debit ?? 0).toString(), new Prisma.Decimal(line.credit ?? 0).toString(), line.label ?? null,
            line.branchId ?? input.branchId ?? null, line.currency ?? settings.baseCurrency,
            line.amountCurrency == null ? null : new Prisma.Decimal(line.amountCurrency).toString(),
            line.exchangeRate == null ? null : new Prisma.Decimal(line.exchangeRate).toString(),
          ])).sort());
        if (!same) throw new AccountingError("Idempotency key was already used for a different posting", 409);
        return existing;
      }
    }

    if (input.sourceType === "MANUAL_JOURNAL") {
      const approval = await tx.journalDraft.findFirst({ where: { id: input.sourceId, organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, status: { in: ["APPROVED", "POSTED"] } } });
      if (!approval || !approval.approvedById || approval.approvedById === approval.preparedById || approval.fingerprint !== fingerprint) throw new AccountingError("An approved, unchanged journal is required", 409);
    } else if (settings.requireJournalApproval && !input.sourceType) {
      throw new AccountingError("Prepare and approve a journal before posting in this company", 409);
    }
    if (input.sourceType && input.sourceId && await tx.journalEntry.findFirst({ where: { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, sourceType: input.sourceType, sourceId: input.sourceId } })) {
      throw new AccountingError("Source event is already posted with a different request key", 409);
    }
    if (!Number.isFinite(input.date.valueOf())) throw new AccountingError("Invalid accounting date", 422);
    if (input.lines.length < 2) throw new AccountingError("At least two journal lines are required", 422);
    if (settings.lockDate && input.date <= settings.lockDate) {
      throw new AccountingError("The accounting date is locked", 409);
    }

    const closedPeriod = await tx.fiscalPeriod.findFirst({
      where: { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, status: "CLOSED", startsAt: { lte: input.date }, endsAt: { gte: input.date } },
      select: { id: true },
    });
    if (closedPeriod) throw new AccountingError("The fiscal period is closed", 409);
    const branchIds = [...new Set([input.branchId, ...input.lines.map((line) => line.branchId)].filter((id): id is string => !!id))];
    if (branchIds.length && await tx.branch.count({ where: { id: { in: branchIds }, organizationId: input.organizationId, companyId: input.companyId, status: "ACTIVE" } }) !== branchIds.length) {
      throw new AccountingError("Invalid or inactive posting branch", 422);
    }
    if (input.branchId && input.lines.some((line) => line.branchId && line.branchId !== input.branchId)) {
      throw new AccountingError("Journal lines must belong to the posting branch", 422);
    }
    const journal = await tx.accountingJournal.findFirst({
      where: { id: input.journalId, organizationId: input.organizationId, companyId: input.companyId, isActive: true },
    });
    if (!journal || (journal.branchId && journal.branchId !== input.branchId)) throw new AccountingError("Journal not found in posting branch", 422);

    const accountIds = [...new Set(input.lines.map((line) => line.accountId))];
    const accounts = await tx.account.findMany({
      where: { id: { in: accountIds }, organizationId: input.organizationId, companyId: input.companyId, isActive: true },
    });
    if (accounts.length !== accountIds.length || input.lines.some((line) => {
      const account = accounts.find((account) => account.id === line.accountId);
      return !account || (account.branchId && account.branchId !== (line.branchId ?? input.branchId));
    })) throw new AccountingError("Invalid account in posting branch", 422);

    const normalized = input.lines.map((line) => ({
      ...line,
      debit: new AccountingDecimal(line.debit ?? 0),
      credit: new AccountingDecimal(line.credit ?? 0),
    }));
    for (const line of normalized) {
      if (!line.debit.isFinite() || !line.credit.isFinite() || line.debit.decimalPlaces() > 6 || line.credit.decimalPlaces() > 6 || line.debit.abs().gte("1000000000000000000") || line.credit.abs().gte("1000000000000000000")) {
        throw new AccountingError("Amounts must be finite with at most six decimal places", 422);
      }
      if (line.debit.isNegative() || line.credit.isNegative() || (!line.debit.isZero() && !line.credit.isZero())) {
        throw new AccountingError("Each line must contain one non-negative debit or credit", 422);
      }
      if (line.currency && !Intl.supportedValuesOf("currency").includes(line.currency)) throw new AccountingError("Unsupported journal line currency", 422);
      const amountCurrency = line.amountCurrency == null ? null : new Prisma.Decimal(line.amountCurrency);
      const exchangeRate = line.exchangeRate == null ? null : new Prisma.Decimal(line.exchangeRate);
      if (amountCurrency && (!amountCurrency.isFinite() || amountCurrency.decimalPlaces() > 6 || amountCurrency.abs().gte("1000000000000000000"))) throw new AccountingError("Invalid document currency amount", 422);
      if (exchangeRate && (!exchangeRate.isFinite() || !exchangeRate.isPositive() || exchangeRate.decimalPlaces() > 12 || exchangeRate.gte("10000000000000000"))) throw new AccountingError("Invalid exchange rate", 422);
      if (line.currency && line.currency !== settings.baseCurrency) {
        const functional = line.debit.minus(line.credit);
        const conversion = amountCurrency && exchangeRate ? new AccountingDecimal(amountCurrency).mul(exchangeRate) : null;
        if (!conversion || (!conversion.toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP).equals(functional) && !roundedMoney(conversion, settings.baseCurrency).equals(functional))) {
          throw new AccountingError("Foreign currency lines require signed amounts and a reconciling conversion rate", 422);
        }
      }
    }
    if (await hasFxLedgerValuationConflict(tx, { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, branchId: input.branchId, functionalCurrency: settings.baseCurrency }, input.date, normalized)) {
      throw new AccountingError("Reverse the active FX revaluation before changing a covered monetary position", 409);
    }
    const debit = normalized.reduce((sum, line) => sum.plus(line.debit), new AccountingDecimal(0));
    const credit = normalized.reduce((sum, line) => sum.plus(line.credit), new AccountingDecimal(0));
    if (debit.isZero() || !debit.equals(credit)) throw new AccountingError("Journal entry is not balanced", 422);
    for (const line of normalized) {
      line.debit = roundedMoney(line.debit, settings.baseCurrency);
      line.credit = roundedMoney(line.credit, settings.baseCurrency);
    }
    const roundedDebit = normalized.reduce((sum, line) => sum.plus(line.debit), new AccountingDecimal(0));
    const roundedCredit = normalized.reduce((sum, line) => sum.plus(line.credit), new AccountingDecimal(0));
    if (roundedDebit.isZero() && roundedCredit.isZero()) throw new AccountingError("Posting rounds to zero in the functional currency", 422);
    const residual = roundedDebit.minus(roundedCredit);
    if (!residual.isZero()) {
      const roundingAccount = settings.roundingAccountId ? await tx.account.findFirst({ where: { id: settings.roundingAccountId, organizationId: input.organizationId, companyId: input.companyId, isActive: true, type: { in: ["INCOME", "EXPENSE"] }, OR: [{ branchId: null }, { branchId: input.branchId ?? null }] } }) : null;
      if (!roundingAccount) throw new AccountingError("Configure a rounding income/expense account before posting rounding differences", 409);
      normalized.push({ accountId: roundingAccount.id, branchId: input.branchId, label: "Currency rounding", debit: residual.isNegative() ? residual.abs() : new Prisma.Decimal(0), credit: residual.isPositive() ? residual : new Prisma.Decimal(0) });
    }

    const year = input.date.getUTCFullYear();
    const sequence = await tx.documentSequence.upsert({
      where: { organizationId_key: { organizationId: input.organizationId, key: `JE:${input.companyId}:${book.id}:${journal.code}:${year}` } },
      update: { nextNumber: { increment: 1 } },
      create: { organizationId: input.organizationId, key: `JE:${input.companyId}:${book.id}:${journal.code}:${year}`, prefix: `${journal.code}/${year}/`, nextNumber: 2 },
    });
    const entryNumber = `${sequence.prefix}${String(sequence.nextNumber - 1).padStart(sequence.padding, "0")}`;

    const draftEntry = await tx.journalEntry.create({
      data: {
        organizationId: input.organizationId,
        companyId: input.companyId,
        bookId: book.id,
        branchId: input.branchId,
        journalId: journal.id,
        entryNumber,
        date: input.date,
        reference: input.reference,
        description: input.description,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        idempotencyKey: input.idempotencyKey,
        requestFingerprint: fingerprint,
        status: "DRAFT",
        createdById: input.actorUserId,
        journalItems: {
          create: normalized.map((line) => ({
            organizationId: input.organizationId,
            branchId: line.branchId ?? input.branchId,
            accountId: line.accountId,
            debit: line.debit,
            credit: line.credit,
            label: line.label,
            currency: line.currency ?? settings.baseCurrency,
            amountCurrency: line.amountCurrency == null ? null : new Prisma.Decimal(line.amountCurrency),
            exchangeRate: line.exchangeRate == null ? null : new Prisma.Decimal(line.exchangeRate),
          })),
        },
      },
      include: { journalItems: { include: { account: true } }, journal: true },
    });
    const entry = await tx.journalEntry.update({ where: { id: draftEntry.id }, data: { status: "POSTED", postedAt: new Date() }, include: { journalItems: { include: { account: true } }, journal: true } });

    await tx.auditLog.create({
      data: {
        organizationId: input.organizationId,
        branchId: input.branchId,
        actorUserId: input.actorUserId,
        action: "POST",
        entityType: "JournalEntry",
        entityId: entry.id,
        payload: { entryNumber, debit: Prisma.Decimal.max(roundedDebit, roundedCredit).toString(), unroundedDebit: debit.toString(), roundingDifference: residual.toString(), sourceType: input.sourceType, sourceId: input.sourceId },
      },
    });
    await tx.financeJob.create({ data: { organizationId: input.organizationId, companyId: input.companyId, bookId: book.id, branchId: input.branchId, kind: "LEDGER_POSTED", deduplicationKey: `ledger:${entry.id}`, payload: { entryId: entry.id, entryNumber, sourceType: input.sourceType ?? null, sourceId: input.sourceId ?? null } } });
    await input.afterPost?.(tx, entry.id);
    return entry;
}

type JournalReversal = { organizationId: string; companyId: string; bookId: string; entryId: string; date: Date; actorUserId: string; reason: string; branchId?: string | null };

export async function reverseJournalEntry(client: PrismaClient, input: JournalReversal) {
  return client.$transaction(tx => reverseEntryInTransaction(tx, input));
}

export async function reverseOwnedJournalInTransaction(tx: Prisma.TransactionClient, input: JournalReversal & { sourceType: string }) {
  return reverseEntryInTransaction(tx, input, input.sourceType);
}

export async function reverseOperationalEntriesInTransaction(
  tx: Prisma.TransactionClient,
  input: Omit<JournalReversal, "bookId" | "entryId"> & { sourceType: string; sourceId: string; eventType?: string; eventVersion?: number },
) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))::text`;
  const event = await tx.accountingSourceEvent.findFirst({
    where: { organizationId: input.organizationId, companyId: input.companyId, sourceType: input.sourceType, sourceId: input.sourceId, eventType: input.eventType ?? input.sourceType, eventVersion: input.eventVersion ?? 1 },
  });
  const posted = event?.result as { entryIds?: string[]; bookIds?: string[] } | undefined;
  if (!posted?.entryIds?.length || posted.entryIds.length !== posted.bookIds?.length) throw new AccountingError("Posted operational event not found", 404);
  const reversals: { entryId: string; bookId: string }[] = [];
  for (const [i, bookId] of posted.bookIds.entries()) {
    const entry = await reverseOwnedJournalInTransaction(tx, { ...input, entryId: posted.entryIds[i], bookId });
    reversals.push({ entryId: entry.id, bookId });
  }
  return reversals;
}

async function reverseEntryInTransaction(tx: Prisma.TransactionClient, input: JournalReversal, sourceType?: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${input.organizationId}, 0))::text`;
  await tx.$queryRaw`SELECT "id" FROM "JournalEntry" WHERE "id" = ${input.entryId} AND "organizationId" = ${input.organizationId} FOR UPDATE`;
  const original = await tx.journalEntry.findFirst({
    where: { id: input.entryId, organizationId: input.organizationId, companyId: input.companyId, bookId: input.bookId, ...(input.branchId === undefined ? {} : { branchId: input.branchId }), status: { in: ["POSTED", "REVERSED"] } },
    include: { journalItems: true },
  });
  if (!original || !original.journalId) throw new AccountingError("Posted journal entry not found", 404);
  if (sourceType ? original.sourceType !== sourceType : original.sourceType && !["JOURNAL_REVERSAL", "MANUAL_JOURNAL"].includes(original.sourceType)) throw new AccountingError("Reverse an operational document through its owning module so every book and source state remain consistent", 409);
  if (original.reversedEntryId) {
    const existing = await tx.journalEntry.findUniqueOrThrow({ where: { id: original.reversedEntryId }, include: { journalItems: true } });
    if (existing.date.getTime() !== input.date.getTime() || existing.description !== `Reversal: ${input.reason}`) throw new AccountingError("Entry was already reversed with a different date or reason", 409);
    return existing;
  }
  if (input.date < original.date) throw new AccountingError("Reversal date cannot precede the original entry", 422);

  const reversal = await postJournalEntryInTransaction(tx, {
    organizationId: input.organizationId,
    companyId: original.companyId,
    bookId: original.bookId,
    branchId: original.branchId,
    journalId: original.journalId,
    date: input.date,
    description: `Reversal: ${input.reason}`,
    reference: original.entryNumber ?? original.reference ?? undefined,
    sourceType: sourceType ? "OWNED_JOURNAL_REVERSAL" : "JOURNAL_REVERSAL",
    sourceId: original.id,
    idempotencyKey: `reverse:${original.id}`,
    actorUserId: input.actorUserId,
    lines: original.journalItems.map((line) => ({
      accountId: line.accountId,
      debit: line.credit.toString(),
      credit: line.debit.toString(),
      label: line.label ?? undefined,
      currency: line.currency,
      amountCurrency: line.amountCurrency?.negated().toString(),
      exchangeRate: line.exchangeRate?.toString(),
      branchId: line.branchId,
    })),
  });
  await tx.journalEntry.update({
    where: { id: original.id },
    data: { status: "REVERSED", reversedEntryId: reversal.id },
  });
  return reversal;
}

export class AccountingError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}
