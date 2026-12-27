-- Existing templates keep an opaque legacy identity; no schedule or draft is recreated.
ALTER TABLE "RecurringJournalTemplate" ADD COLUMN "requestKey" TEXT, ADD COLUMN "fingerprint" TEXT;
UPDATE "RecurringJournalTemplate" SET "requestKey"='legacy:' || id, "fingerprint"='legacy:' || id;
ALTER TABLE "RecurringJournalTemplate" ALTER COLUMN "requestKey" SET NOT NULL, ALTER COLUMN "fingerprint" SET NOT NULL;
CREATE UNIQUE INDEX "RecurringJournalTemplate_companyId_bookId_requestKey_key" ON "RecurringJournalTemplate"("companyId","bookId","requestKey");
CREATE UNIQUE INDEX "RecurringJournalTemplate_companyId_bookId_fingerprint_key" ON "RecurringJournalTemplate"("companyId","bookId","fingerprint");
