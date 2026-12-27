ALTER TABLE "PostedTaxDetail"
  ADD COLUMN "postedAccountId" TEXT REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "postedFunctionalAmount" DECIMAL(24,6) NOT NULL DEFAULT 0,
  ADD CONSTRAINT "PostedTaxDetail_linked_amount_check" CHECK ("postedAccountId" IS NOT NULL OR "postedFunctionalAmount" = 0);

CREATE FUNCTION "sigma_validate_tax_ledger_link"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."postedAccountId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "JournalItem" item
    JOIN "Account" account ON account."id" = item."accountId"
    WHERE item."journalEntryId" = NEW."journalEntryId" AND item."organizationId" = NEW."organizationId"
      AND item."accountId" = NEW."postedAccountId" AND item."debit" - item."credit" = NEW."postedFunctionalAmount"
      AND account."organizationId" = NEW."organizationId" AND account."companyId" = NEW."companyId"
  ) THEN
    RAISE EXCEPTION 'Tax ledger link must match the posted account and signed amount';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "PostedTaxDetail_ledger_link" BEFORE INSERT ON "PostedTaxDetail" FOR EACH ROW EXECUTE FUNCTION "sigma_validate_tax_ledger_link"();
