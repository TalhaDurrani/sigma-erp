-- Additive POS ledger. Existing catalog, stock, sales and accounting tables are reused.
CREATE TABLE "PosRegister" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE RESTRICT,
  "companyId" TEXT NOT NULL REFERENCES "Company"(id) ON DELETE RESTRICT,
  "branchId" TEXT NOT NULL REFERENCES "Branch"(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  currency TEXT NOT NULL,
  config JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("organizationId", "companyId", "branchId", name),
  UNIQUE (id, "organizationId", "companyId", "branchId")
);
CREATE TABLE "PosShift" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "registerId" TEXT NOT NULL,
  "cashierId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED','RECONCILED')),
  "openingCash" NUMERIC(24,6) NOT NULL CHECK ("openingCash" >= 0),
  "expectedCash" NUMERIC(24,6),
  "countedCash" NUMERIC(24,6) CHECK ("countedCash" >= 0),
  variance NUMERIC(24,6),
  "closeNote" TEXT,
  "reconcileNote" TEXT,
  "reconciledById" TEXT REFERENCES "User"(id) ON DELETE RESTRICT,
  "varianceEntryId" TEXT REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  "openedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "closedAt" TIMESTAMPTZ,
  "reconciledAt" TIMESTAMPTZ,
  UNIQUE (id, "organizationId", "companyId", "branchId"),
  FOREIGN KEY ("registerId", "organizationId", "companyId", "branchId") REFERENCES "PosRegister"(id, "organizationId", "companyId", "branchId") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "PosShift_one_open_register" ON "PosShift"("registerId") WHERE status = 'OPEN';
CREATE UNIQUE INDEX "PosShift_one_open_cashier" ON "PosShift"("organizationId","companyId","cashierId") WHERE status = 'OPEN';
CREATE TABLE "PosTicket" (
  id TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE RESTRICT,
  "requestKey" TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('SALE','RETURN','VOID')),
  "originalId" TEXT UNIQUE REFERENCES "PosTicket"(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL,
  net NUMERIC(24,6) NOT NULL CHECK (net >= 0),
  tax NUMERIC(24,6) NOT NULL CHECK (tax >= 0),
  total NUMERIC(24,6) NOT NULL CHECK (total > 0),
  cash NUMERIC(24,6) NOT NULL CHECK (cash >= 0),
  card NUMERIC(24,6) NOT NULL CHECK (card >= 0),
  "change" NUMERIC(24,6) NOT NULL CHECK ("change" >= 0),
  lines JSONB NOT NULL,
  tenders JSONB NOT NULL,
  reason TEXT,
  "fiscalReference" TEXT,
  "entryId" TEXT NOT NULL REFERENCES "JournalEntry"(id) ON DELETE RESTRICT,
  "salesOrderId" TEXT REFERENCES "SalesOrder"(id) ON DELETE RESTRICT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (net + tax = total AND cash + card = total),
  CHECK ((kind = 'SALE' AND "originalId" IS NULL) OR (kind <> 'SALE' AND "originalId" IS NOT NULL AND reason IS NOT NULL)),
  UNIQUE ("organizationId", "companyId", "requestKey"),
  FOREIGN KEY ("shiftId", "organizationId", "companyId", "branchId") REFERENCES "PosShift"(id, "organizationId", "companyId", "branchId") ON DELETE RESTRICT
);
CREATE INDEX "PosTicket_scope_created" ON "PosTicket"("organizationId","companyId","branchId","createdAt");
-- Corrections are separate linked documents; issued receipts cannot be rewritten.
CREATE FUNCTION sigma_pos_immutable_ticket() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Issued POS tickets are immutable; issue a linked correction'; END;
$$;
CREATE TRIGGER "PosTicket_immutable" BEFORE UPDATE OR DELETE ON "PosTicket" FOR EACH ROW EXECUTE FUNCTION sigma_pos_immutable_ticket();
