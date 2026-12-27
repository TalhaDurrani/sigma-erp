# ERP Accounting / Finance: A-to-Z research catalog

Research cutoff and access date: **5 November 2026 (Asia/Karachi)**. Research only; no application implementation or repository audit is implied.

## 1. How ERP finance works

1. Finance shares controlled master and transaction data with sales, purchasing, inventory, projects, expenses and payroll. [O01], [E01]
2. Account determination maps each business event to accounts, tax treatment, dimensions and the relevant company/book. [B01], [D02]
3. A posting engine validates the event and creates balanced debit/credit entries; drafts do not necessarily affect the books. [O02], [E04]
4. Subledgers retain customer, supplier, asset and other operational detail; reconciliation/control accounts connect this detail to the GL. [P03], [E02]
5. Some products post directly from source documents; Oracle Fusion also documents explicit accounting, transfer and GL-posting stages. [E01], [F03]
6. A sale can debit receivables and credit revenue/tax; receiving cash normally settles that receivable rather than recognizing revenue again. [E05], [O02]
7. Inventory receipt, supplier invoice and payment are separate events; receipt-accrual and settlement mappings prevent duplicate costs or liabilities. [E01], [E05]
8. Bank reconciliation matches external statement evidence with internal vouchers; payment allocation settles open items and serves a different purpose. [E17], [O05]
9. Close completes subledgers, reconciliations, accruals, depreciation, FX and consolidation before reporting and period restrictions. [D20], [N12]
10. “Shared database” describes a connected financial record, not a universal physical schema; SAP's Universal Journal is one documented architecture. [P01]
11. A SaaS tenant, legal company and branch are different boundaries; the tenant-isolation model below is an analyst recommendation, not a vendor-equivalence claim. [O09], [D16]

## 2. A-to-Z feature catalog, grouped by sub-module

### Reading the evidence

- **Scope:** a comprehensive research inventory of the requested finance areas and additional verified capabilities, not a claim that every feature of every release, industry package or national localization has been exhausted.
- Feature names are alphabetized **within each sub-module**. Counts refer to catalog entries; cross-cutting reporting, controls and execution capabilities can describe different aspects of the same business process.
- **Core / Important / Advanced** are analyst priorities for a mid-size multi-tenant ERP, not vendor package names. Pakistan regulatory items are Core where the tenant's activities make them applicable; specialist treasury, fund and lease capabilities remain scope-dependent.
- “Vendors confirmed” names only products supported by the linked evidence. **Every unlisted vendor–feature combination is UNVERIFIED, not unsupported.** A vendor feature claim does not establish native availability, inclusion in a license, deployment availability or successful compliance.
- Vendor mapping: **Odoo** = the cited release of Accounting/Invoicing; **SAP** = the cited S/4HANA deployment; **NetSuite** = Oracle NetSuite; **Oracle Fusion** = Oracle Fusion Cloud Financials 25D; **Dynamics Finance** and **Dynamics BC** are separate products; **Sage** = Sage Intacct. Source prefixes O/P/N/F/D/B/A/E/S identify those products. R = regulator; T = accounting standards authority.
- **Odoo editions:** the public 19.0 Community source confirms the Invoicing module and underlying journal-entry model [O03], [O04]. The official editions comparison distinguishes Community and Enterprise [O21]. Other Accounting documentation is **not evidence that the feature is included in Community**. Odoo 18.0 and saas-17.2 evidence is explicitly historical in section 5; do not silently upgrade those confirmations to 19.0.
- **Dependencies:** NetSuite multi-book and automated intercompany functions have OneWorld conditions [N02], [N09]; dunning and fixed assets use SuiteApps [N07], [N10]. Sage Planning and Lease Accounting are additional products/subscriptions [S08], [S09]. Acumatica's edition matrix marks several capabilities optional [A09]. Frappe HR is a companion app [E25]–[E28]; Dynamics SCM cost evidence is labeled accordingly [D32].
- **Versions:** ERPNext's living documentation sometimes explicitly describes `develop`; released-version applicability is UNVERIFIED unless separately stated. Microsoft and NetSuite living pages often do not pin a product release. SAP Public and Private/on-premise evidence is not interchangeable.
- A source link in every row is a direct URL through the reference definitions at the end. For rows with several vendors, use the source prefix to identify each vendor's evidence; normative or regulator evidence does not confirm vendor implementation.

### 2.1. Architecture, integration and posting engine (12 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F001 | Account determination | Map business events to revenue, expense, tax, control and clearing accounts. | Dynamics Finance; Dynamics BC; ERPNext | Core | [B01], [D02], [E01] |
| F002 | Accounting event to subledger to GL | Create subledger accounting, transfer it, then post to the general ledger. | Oracle Fusion | Core | [F03], [F04] |
| F003 | Accrual and cash-basis views | Provide documented accrual and cash-basis accounting/reporting options. | Odoo; Sage | Important | [O01], [S06] |
| F004 | Automatic operational postings | Generate balanced entries from invoices, purchases, expenses and stock activity. | Odoo; ERPNext; Sage | Core | [O01], [E01], [S01] |
| F005 | Control-account reconciliation | Connect customer and supplier subledgers to their GL reconciliation accounts. | SAP; ERPNext | Core | [P03], [E02] |
| F006 | Cross-module document traceability | Follow a posted amount back to the business voucher that produced it. | Acumatica; ERPNext | Core | [E02], [A01] |
| F007 | Draft versus posted status | Keep drafts distinct from transactions that affect the accounting ledger. | Odoo; ERPNext | Core | [E04], [O04] |
| F008 | Opening-balance migration | Import and reconcile opening GL balances and outstanding operational balances. | Odoo; ERPNext | Core | [E21], [O20] |
| F009 | Posting validation | Require balanced debits and credits before recording a journal. | Odoo; ERPNext | Core | [O02], [E04] |
| F010 | Shared financial data | Reuse connected financial and operational records to avoid disconnected departmental books. | Odoo; SAP | Core | [P01], [O01] |
| F011 | Subledger transfer scheduling | Transfer and post subledger batches immediately or at a later controlled step. | Oracle Fusion | Important | [F03] |
| F012 | Unified financial and management ledger | Use common line items for financial accounting, assets, controlling and margin analysis. | SAP | Advanced | [P01], [P02] |

### 2.2. General ledger, chart of accounts and journals (16 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F013 | Account categories and hierarchy | Organize posting accounts into asset, liability, equity, income and expense groups. | Odoo; Dynamics BC; ERPNext | Core | [O02], [E01], [B01] |
| F014 | Account structure and dimension validation | Validate legal account and dimension combinations using posting rules. | Dynamics Finance | Important | [D02] |
| F015 | Adjustment journals | Record accruals, corrections, write-offs and other controlled manual adjustments. | ERPNext | Core | [E04] |
| F016 | Allocations: fixed and variable | Distribute balances or transactions across accounts and dimensions. | Dynamics Finance; Sage | Important | [D01], [D25], [S01] |
| F017 | Chart of accounts management | Maintain company account codes, names, types and reporting structure. | Odoo; NetSuite; Acumatica; Sage | Core | [O02], [N01], [A01], [S01] |
| F018 | Fiscal calendars and reporting periods | Define the periods used for accounting and financial reporting. | NetSuite; Acumatica; Sage | Core | [A01], [N01], [S01] |
| F019 | GL account settlement | Match offsetting transactions within eligible ledger accounts. | Dynamics Finance | Important | [D01] |
| F020 | Journal approval | Route journal entries through configured review and approval controls. | Acumatica; Sage | Core | [A01], [S06] |
| F021 | Journal books and transaction types | Separate accounting records by journal and document purpose. | Odoo; Sage | Core | [O03], [S01] |
| F022 | Journal import and spreadsheet entry | Load journals through supported integration or spreadsheet mechanisms. | Oracle Fusion; Dynamics Finance | Important | [D30], [F03] |
| F023 | Manual journal entries | Enter debit and credit lines with dates, references and accounts. | NetSuite; ERPNext; Sage | Core | [E04], [S01], [N01] |
| F024 | Multiple accounting books | Maintain parallel accounting records or books for different reporting bases. | SAP; NetSuite; Oracle Fusion; Sage | Advanced | [N02], [S06], [F04], [P05] |
| F025 | Recurring journals | Reuse periodic journal information or recurring journal processes. | Dynamics Finance; Acumatica | Important | [D30], [A01] |
| F026 | Reversing and correction entries | Reverse posted accounting effects with traceable corrective entries. | Dynamics Finance; ERPNext | Core | [E04], [D30] |
| F027 | Source references and numbering | Preserve the originating voucher and journal identity for traceability. | Odoo; Oracle Fusion; ERPNext | Core | [E02], [O04], [F04] |
| F028 | Statistical accounts and journals | Store nonmonetary measures alongside financial analysis. | Sage | Advanced | [S01] |

### 2.3. Accounts payable and procure-to-pay (19 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F029 | AP account mapping by vendor | Assign vendors or vendor groups to appropriate payable control accounts. | Dynamics Finance; Acumatica | Core | [A02], [D03] |
| F030 | Bill attachments and preview | Keep invoice evidence beside the payable transaction during review. | Acumatica | Core | [A02] |
| F031 | Bill capture and manual entry | Record supplier invoices from user entry or supported document intake. | SAP; NetSuite; Dynamics Finance; Acumatica; Sage | Core | [D03], [A02], [N05], [S02], [P10] |
| F032 | Credit and debit adjustments | Record AP credits or adjustments and apply them when paying vendors. | Acumatica; Sage | Core | [A02], [S02] |
| F033 | Duplicate supplier-reference warning | Warn about repeated vendor invoice reference numbers. | NetSuite | Core | [N05] |
| F034 | Electronic invoice intake | Receive supplier invoices through supported structured integrations. | Odoo; Dynamics Finance | Important | [D03], [O18] |
| F035 | Invoice approval workflow | Review and approve bills before further payment processing. | Dynamics Finance; Acumatica | Core | [D03], [A02] |
| F036 | Invoice matching: three-way | Match invoice, purchase order and product receipt information. | Dynamics Finance | Important | [D04] |
| F037 | Invoice matching: two-way | Compare billed prices with purchase-order data. | Dynamics Finance | Important | [D04] |
| F038 | Matching tolerances and exceptions | Flag quantity, price, total or charge discrepancies against configured tolerances. | Dynamics Finance | Important | [D04] |
| F039 | Payment batch preparation | Select eligible invoices and prepare payments in bulk. | Dynamics Finance; Acumatica | Core | [D03], [A02] |
| F040 | Payment export files | Produce documented electronic bank payment formats such as ACH files. | Acumatica | Important | [A02] |
| F041 | Payment hold | Exclude a held bill from the payable payment-selection process. | NetSuite | Core | [N05] |
| F042 | Payment proposals | Generate vendor-payment suggestions for review and execution. | Dynamics Finance | Important | [D03] |
| F043 | Recurring supplier bills | Create repeatable supplier-bill schedules. | SAP; Sage | Important | [S02], [P10] |
| F044 | Supplier advances and allocations | Record supplier advances and apply payments to referenced transactions. | ERPNext | Core | [E05] |
| F045 | Supplier master and classifications | Maintain vendor identity, grouping, terms and payable settings. | Acumatica; Sage | Core | [S02], [A02] |
| F046 | Supplier payment terms and discounts | Track due dates and discounts to support payment timing. | Odoo; Acumatica; Sage | Core | [O16], [A02], [S02] |
| F047 | Supplier payments and partial settlement | Record outgoing payments and allocate them across one or more invoices. | ERPNext; Sage | Core | [E05], [S02] |

### 2.4. Accounts receivable, billing, credit and collections (24 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F048 | AR adjustments and credit balances | Record receivable adjustments independently of ordinary invoice entry. | Sage | Core | [S03] |
| F049 | Bad-debt write-off | Write off uncollectible receivables through documented accounting workflows. | Dynamics Finance | Core | [D34] |
| F050 | Cash application | Allocate receipts to invoices and retain unresolved amounts for later matching. | Acumatica; ERPNext | Core | [E05], [A03] |
| F051 | Collections workbench | Review overdue balances and organize collection activities centrally. | Dynamics Finance | Important | [D06] |
| F052 | Credit attributes and assessment | Store customer credit attributes for credit-management decisions. | Dynamics Finance | Important | [D06] |
| F053 | Credit limits and sales-order blocking | Apply credit limits and rules to the progression of sales orders. | SAP; Dynamics Finance | Important | [D06], [P10] |
| F054 | Customer advances | Record prepayments separately and apply them to later receivables. | ERPNext; Sage | Core | [E05], [S03] |
| F055 | Customer collection pools and agents | Assign collection populations and activities to responsible agents. | Dynamics Finance | Important | [D34] |
| F056 | Customer invoices | Create sales-order-based or standalone customer invoices. | Odoo; Dynamics Finance; Sage | Core | [D05], [S03], [O01] |
| F057 | Customer master and classifications | Maintain customer records, groups, bank data and terms. | Dynamics Finance; Sage | Core | [S03], [D29] |
| F058 | Customer portal and payment links | Give customers documented self-service balance and invoice-payment options. | Acumatica; ERPNext | Important | [A03], [E06] |
| F059 | Customer refunds | Process documented reimbursements to customers. | Dynamics Finance | Core | [D34] |
| F060 | Customer statements | Generate and deliver account statements for outstanding balances. | Acumatica | Core | [A03] |
| F061 | Dunning and reminder escalation | Send staged reminders based on overdue age and configured thresholds. | Odoo; SAP; NetSuite | Important | [O17], [N07], [P04] |
| F062 | Dunning procedure assignment | Assign procedures or levels to customers or eligible invoices. | SAP; NetSuite; Sage | Important | [N07], [P04], [S03] |
| F063 | Installment schedules | Split one invoice balance into scheduled due amounts. | Odoo | Important | [O16] |
| F064 | Interest and late fees | Configure interest notes or overdue finance charges. | Dynamics Finance; Acumatica | Important | [D29], [A03] |
| F065 | Multiple receipt methods | Record receipts using supported cash, checks and other payment methods. | Dynamics Finance | Core | [D05] |
| F066 | Partial receipts and overpayments | Allocate partial receipts and keep surplus customer money unallocated. | ERPNext | Core | [E05] |
| F067 | Payment terms and early discounts | Calculate due dates and settlement-discount eligibility. | Odoo; Sage | Core | [O16], [S03] |
| F068 | Recurring customer invoices | Generate scheduled recurring invoices. | Acumatica; Sage | Important | [S03], [A03] |
| F069 | Returned / NSF receipts | Handle documented insufficient-funds payments in collections. | Dynamics Finance | Important | [D34] |
| F070 | Small-balance write-offs | Clear eligible small residual receivable balances. | Acumatica | Important | [A03] |
| F071 | Temporary credit-limit changes | Apply time-limited increases or decreases to customer credit limits. | Dynamics Finance | Advanced | [D06] |

### 2.5. Banking, cash management and treasury (21 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F072 | Bank and cash account masters | Link real bank or cash accounts to accounting and party records. | SAP; ERPNext; Sage | Core | [E17], [S04], [P11] |
| F073 | Bank charges and interest | Record bank fees, interest and missing transactions during reconciliation. | Acumatica; ERPNext; Sage | Core | [E16], [A04], [S04] |
| F074 | Bank feeds | Import bank activity using documented bank-feed services or connectors. | NetSuite; Sage | Important | [N04], [S04] |
| F075 | Bank reconciliation | Match statement transactions against recorded accounting movements. | Odoo; NetSuite; Acumatica; ERPNext | Core | [O05], [E16], [N04], [A04] |
| F076 | Bank statement formats | Import documented formats including ISO20022/CAMT, BAI2, MT940 or OFX as supported. | NetSuite; Dynamics Finance | Important | [D07], [N04] |
| F077 | Bank statement import mapping | Store imported statement lines separately from accounting vouchers. | ERPNext | Core | [E17] |
| F078 | Bank-account lifecycle approvals | Govern bank-account opening, changes, closure and review through dual-control processes. | SAP | Important | [P11] |
| F079 | Cash balance visibility | Review current cash positions with transaction-level drill-down. | SAP; Acumatica | Core | [A04], [P11] |
| F080 | Cash forecasting | Forecast short-term cash needs from connected financial activity. | SAP; Dynamics Finance; Acumatica | Important | [A04], [D14], [P11] |
| F081 | Credit-card accounts and reconciliation | Manage charge-card activity and reconcile card statements. | NetSuite; Sage | Important | [S04], [N04] |
| F082 | Deposits and other receipts | Record deposits and miscellaneous incoming cash. | Sage | Core | [S04] |
| F083 | Electronic payment connectivity | Use documented financial-connectivity plug-ins or bank-file interfaces. | NetSuite; Acumatica | Important | [N04], [A02] |
| F084 | Funds in transit | Track transfers between cash accounts while funds are in transit. | Odoo; Acumatica | Important | [A04], [O06] |
| F085 | Internal funds transfers | Move cash between company bank/cash accounts with balanced postings. | Acumatica; ERPNext; Sage | Core | [E05], [A04], [S04] |
| F086 | Loan amortization schedules | Calculate, import or maintain principal and interest schedules. | Odoo | Important | [O15] |
| F087 | Loan interest and principal accounting | Generate scheduled accounting for borrowing-related amounts. | Odoo | Important | [O15] |
| F088 | Manual and automatic matching rules | Apply configurable statement matching and reconciliation rules. | Odoo; Dynamics Finance | Important | [O06], [D07] |
| F089 | Payable/receivable netting | Offset eligible incoming and outgoing balances for the same partner. | Odoo | Important | [O05] |
| F090 | Positive pay / check-fraud controls | Export issued-check information for bank-side comparison and exception review. | Dynamics Finance | Advanced | [D33] |
| F091 | Reconciliation approval | Approve or reject bank-reconciliation statements using configured workflows. | Acumatica | Important | [A04] |
| F092 | Treasury debt and investment instruments | Manage documented money-market, borrowing and investment transactions. | SAP | Advanced | [P09] |

### 2.6. Fixed assets and depreciation (17 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F093 | Acquisition and capitalization | Create asset records from acquisitions and capitalize their cost. | SAP; NetSuite; Acumatica | Core | [P08], [A07], [N10] |
| F094 | Asset categories and default books | Apply default depreciation and account settings through asset groups. | NetSuite; Dynamics Finance | Core | [D12], [N10] |
| F095 | Asset history and supporting records | Maintain acquisition, depreciation and retirement information per asset. | NetSuite | Core | [N10] |
| F096 | Asset retirement and disposal | Record asset retirement or disposal and its accounting effect. | SAP; NetSuite; Dynamics Finance | Core | [P08], [D11], [N10] |
| F097 | Assets under construction | Collect construction costs before transferring to a completed asset. | SAP; Acumatica | Important | [A07], [P08] |
| F098 | Capitalization thresholds | Set a threshold affecting capitalization and depreciation treatment. | Dynamics Finance | Important | [D11] |
| F099 | Declining-balance depreciation | Calculate accelerated depreciation using documented declining-balance methods. | Odoo; Acumatica; ERPNext | Important | [O10], [A07], [E10] |
| F100 | Depreciation automation | Generate and post depreciation entries on scheduled dates. | Odoo; ERPNext | Core | [O10], [E10] |
| F101 | Depreciation forecast and simulation | Forecast depreciation and future asset values. | SAP | Important | [P08] |
| F102 | Depreciation life and residual value | Define useful life, salvage value and depreciation frequency. | ERPNext | Core | [E09], [E10] |
| F103 | Depreciation prorating | Calculate documented partial-period or daily prorated depreciation. | ERPNext | Important | [E10] |
| F104 | Financial and tax depreciation books | Keep separate asset valuations or depreciation policies by book. | SAP; Dynamics Finance; Acumatica | Important | [P05], [A07], [D12] |
| F105 | Legacy and mid-life asset import | Bring existing assets and depreciation history into the system. | SAP; NetSuite | Important | [N10], [P08] |
| F106 | Manual/custom depreciation methods | Use documented manual or user-defined depreciation schedules. | NetSuite; Acumatica; ERPNext | Advanced | [E10], [N10], [A07] |
| F107 | Revaluation and value adjustment | Change asset carrying value through approved adjustment accounting. | NetSuite; ERPNext | Important | [E22], [N10] |
| F108 | Straight-line depreciation | Allocate depreciable cost evenly over the useful life. | Odoo; Acumatica; ERPNext | Core | [O10], [A07], [E10] |
| F109 | Sum-of-years-digits and usage methods | Use additional documented depreciation methods where appropriate. | NetSuite; Acumatica | Advanced | [A07], [N10] |

### 2.7. Taxes, electronic invoicing and global compliance (21 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F110 | Cash-basis tax recognition | Support the documented cash-basis tax workflow where configured. | Odoo | Important | [O20] |
| F111 | Compound and multi-leg taxes | Apply grouped or cascading tax legs with explicit ordering and tax-base effects. | Odoo | Important | [O08], [O20] |
| F112 | Electronic invoice status handling | Track structured invoice transmission and response status through supported services. | Odoo; Dynamics Finance | Important | [O18], [D15] |
| F113 | Electronic invoicing and EDI | Exchange structured invoices using documented formats or networks. | Odoo; Dynamics Finance | Important | [O18], [D15] |
| F114 | Input and output tax accounting | Post tax amounts to designated recoverable or liability accounts. | Odoo; SAP; Acumatica | Core | [O08], [A05], [P12] |
| F115 | Item tax categories and overrides | Determine transaction taxes from item, party and tax-category configuration. | Acumatica; ERPNext | Core | [E08], [A05] |
| F116 | Jurisdiction and tax-zone determination | Select applicable taxes through configured tax zones or rule context. | Acumatica; ERPNext | Core | [A05], [E08] |
| F117 | Peppol sending and receipt | Register for Peppol and process supported outgoing and incoming invoices. | Odoo | Important | [O18] |
| F118 | Reverse-charge VAT | Calculate and account for documented reverse VAT cases. | Acumatica | Important | [A05] |
| F119 | Sales, use and withholding taxes | Configure documented sales, use and withholding tax types. | Acumatica | Core | [A05] |
| F120 | Tax adjustment for settlement discounts | Adjust tax on documented cash-discount and deduction postings. | SAP | Important | [P12] |
| F121 | Tax adjustments | Enter controlled manual tax adjustments. | SAP; Acumatica | Core | [A05], [P12] |
| F122 | Tax agency and payable settlement | Generate documented payable transactions to settle reported taxes. | Acumatica | Important | [A05] |
| F123 | Tax amount validation | Check document-level calculated tax before posting. | SAP | Core | [P12] |
| F124 | Tax effective dates and limits | Maintain tax rates by validity period and configured amount limits. | Acumatica; ERPNext | Core | [A05], [E07] |
| F125 | Tax localization framework | Use country/edition-specific setup rather than assume one global tax implementation. | Odoo; NetSuite | Core | [N11], [O20] |
| F126 | Tax registration and code rules | Configure multiple tax IDs and tax-code determination using documented tax services. | Dynamics Finance | Important | [D15] |
| F127 | Tax reporting and reconciliation | Prepare tax reports and reconcile tax accounts for filing. | Odoo; Acumatica | Core | [A05], [O20] |
| F128 | Tax-inclusive and exclusive bases | Calculate taxes from gross or net amounts as configured. | Acumatica | Core | [A05] |
| F129 | Withholding category and thresholds | Determine withholding from effective rates, transaction/cumulative thresholds and accounts. | ERPNext | Core | [E07] |
| F130 | Withholding taxable-base choice | Apply the documented gross/net withholding basis selected in configuration. | ERPNext | Important | [E07] |

### 2.8. Pakistan: FBR, sales tax and withholding (12 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F131 | Digital invoice ERP integration | Integrate eligible ERP invoice data with FBR through the documented licensed-integrator framework. | None confirmed — UNVERIFIED | Core | [R01], [R02], [R03] |
| F132 | Electronic credit and debit notes | Support structured correction notes within the applicable FBR invoicing framework. | None confirmed — UNVERIFIED | Core | [R01] |
| F133 | FBR integration onboarding | Register and configure ERP integration under the official digital-invoicing process. | None confirmed — UNVERIFIED | Core | [R02], [R03] |
| F134 | FBR POS applicability | Assess Tier-1 POS obligations separately from general digital-invoicing requirements. | None confirmed — UNVERIFIED | Important | [R10], [R01] |
| F135 | Federal sales-tax configuration | Configure applicable federal sales-tax rules from the enacted consolidated law. | None confirmed — UNVERIFIED | Core | [R07], [R08] |
| F136 | Income-tax withholding classification | Determine withholding by the relevant statutory transaction/payment section. | None confirmed — UNVERIFIED | Core | [R06], [R05] |
| F137 | Licensed integrator selection | Check the current FBR licensed-integrator list for an authorized integration provider. | None confirmed — UNVERIFIED | Core | [R03] |
| F138 | Provincial services-tax separation | Handle services-tax and withholding jurisdictions separately; Sindh has its own published framework. | None confirmed — UNVERIFIED | Core | [R09] |
| F139 | Sales-tax and withholding returns | Maintain supporting tax information for the applicable returns and withholding statements. | None confirmed — UNVERIFIED | Core | [R06], [R08], [R09] |
| F140 | Tax-year effective rules | Version tax configuration against the applicable Finance Act and tax-year rate card. | None confirmed — UNVERIFIED | Core | [R05] |
| F141 | Technical API compatibility | Verify the active FBR schema, validation responses and environment behavior before implementation. | None confirmed — UNVERIFIED | Important | [R02] |
| F142 | Withholding liabilities and remittance | Track deducted tax separately from supplier settlement and subsequent tax-authority payment. | None confirmed — UNVERIFIED | Core | [R06] |

### 2.9. Multi-currency and foreign-exchange accounting (10 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F143 | Automatic exchange-rate retrieval | Update currency rates from documented external rate services. | Odoo; Acumatica | Important | [O13], [A08] |
| F144 | Company and transaction currencies | Store foreign-currency transactions alongside company-currency accounting amounts. | Odoo; ERPNext | Core | [O13], [E05] |
| F145 | Dated exchange-rate records | Maintain approved rates by currency pair and effective date. | Odoo; ERPNext | Core | [E12], [O13] |
| F146 | Foreign-currency bank accounts | Operate bank accounts denominated in currencies other than the company currency. | Odoo; Acumatica | Important | [O13], [A04] |
| F147 | GL foreign-currency revaluation | Revalue eligible foreign-currency ledger balances at reporting dates. | Acumatica; ERPNext | Important | [A08], [E11] |
| F148 | Manual and buying/selling exchange rates | Use manually approved rates and documented buying/selling applicability. | ERPNext | Important | [E12] |
| F149 | Open-item FX revaluation | Revalue eligible open payable and receivable foreign-currency exposures. | Acumatica | Important | [A08] |
| F150 | Realized exchange gains and losses | Post exchange differences arising when foreign-currency balances are settled. | Odoo; Acumatica; ERPNext | Core | [O13], [E05], [A04] |
| F151 | Reporting-currency translation | Translate financial statements into another reporting currency. | Dynamics Finance; Acumatica | Important | [A08], [D18] |
| F152 | Unrealized exchange gains and losses | Calculate and post reporting-date remeasurement adjustments. | Dynamics Finance; ERPNext | Important | [E11], [D20] |

### 2.10. Multi-company, intercompany and consolidation (15 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F153 | Account mapping across entities | Map local accounts to group reporting accounts. | Odoo; Dynamics Finance | Important | [O09], [D18] |
| F154 | Branches versus legal entities | Distinguish subdivisions from separately accounted legal companies. | Odoo; Acumatica | Core | [O09], [A06] |
| F155 | Centralized intercompany payments | Pay on behalf of other entities while preserving their accounting attribution. | Acumatica; Sage | Advanced | [A06], [S10] |
| F156 | Consolidated financial statements | Combine separately maintained company financial results. | Odoo; Dynamics Finance; Acumatica | Important | [D18], [O09], [A06] |
| F157 | Consolidation adjustments | Record group adjustments outside ordinary company transaction views. | Odoo; SAP | Advanced | [O09], [P06] |
| F158 | Consolidation validation and monitoring | Run consolidation tasks and review data validation and reconciliation reports. | SAP | Advanced | [P06] |
| F159 | Currency translation adjustment | Apply documented consolidation translation treatments and adjustment reporting. | Odoo; SAP | Advanced | [O09], [P06] |
| F160 | Different calendars and account structures | Support documented consolidation scenarios with differing calendars or charts. | Dynamics Finance | Advanced | [D18] |
| F161 | Elimination of intercompany balances | Eliminate intra-group receivables, payables, revenue and expenses. | SAP; NetSuite; Acumatica | Advanced | [P07], [N08], [A06] |
| F162 | Intercompany paired buying and selling | Generate or link counterpart intercompany orders and billing transactions. | NetSuite | Important | [N08] |
| F163 | Intercompany reconciliation accounts | Create due-to/due-from balancing entries for inter-entity transactions. | Sage | Important | [S10] |
| F164 | Legal and management consolidation views | Analyze consolidated results using documented group or hierarchy views. | SAP; Dynamics Finance | Advanced | [P06], [D18] |
| F165 | Minority-interest reporting scenarios | Support documented consolidated reporting involving minority interests. | Dynamics Finance | Advanced | [D18] |
| F166 | Multiple company books | Maintain separately attributable books and records for each company/entity. | Acumatica; ERPNext; Sage | Core | [E01], [A06], [S10] |
| F167 | Restricted entity access | Limit access to entity/branch records using documented permissions. | Acumatica; Sage | Core | [A06], [S10] |

### 2.11. Budgeting, forecasting, dimensions and project profitability (21 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F168 | Actual versus budget | Compare posted financial activity with approved budgets. | Dynamics Finance; ERPNext | Core | [D10], [E13] |
| F169 | Allocation drivers and bases | Distribute costs using documented allocation rules and bases. | Dynamics Finance | Important | [D25], [D19], [D31] |
| F170 | Analytic accounts and plans | Tag and group revenue/costs for project, department or service profitability. | Odoo | Core | [O11] |
| F171 | Analytic distribution | Distribute a journal cost across one or more analytic accounts. | Odoo | Important | [O11] |
| F172 | Automatic balancing by dimension | Generate documented offsetting entries to balance supported accounting dimensions. | ERPNext | Advanced | [E03] |
| F173 | Budget approval workflow | Approve expenditure budgets through the documented budget-control process. | Dynamics Finance | Important | [D08] |
| F174 | Budget commitments and availability | Consider source documents, thresholds and available funds in spending controls. | Dynamics Finance; ERPNext | Important | [D08], [E13] |
| F175 | Budget creation and import | Enter budgets or import approved budget registers. | Dynamics Finance; Sage | Core | [D10], [S01] |
| F176 | Budget hierarchy and consolidation | Organize planning by hierarchy and allocate or aggregate planned data. | Dynamics Finance | Important | [D09] |
| F177 | Budget revisions | Keep a linked record of a revised approved budget. | ERPNext | Important | [E14] |
| F178 | Budget seasonal distribution | Distribute annual budgets across reporting periods. | ERPNext | Important | [E13] |
| F179 | Budget warnings and hard stops | Warn or block transactions when applicable budget limits are exceeded. | ERPNext | Important | [E13] |
| F180 | Cost centers and projects | Classify financial activity by responsibility center or project. | Odoo; ERPNext | Core | [E03], [O11] |
| F181 | Cost objects and cost-control units | Collect and analyze management-accounting costs by cost object or unit. | Dynamics Finance | Advanced | [D19] |
| F182 | Dimension defaults and mandatory rules | Default dimensions and require them on configured account/transaction classes. | Dynamics Finance; ERPNext | Core | [E03], [D02] |
| F183 | Dimensions and segment hierarchies | Maintain configurable reporting dimensions without multiplying GL accounts. | ERPNext; Sage | Core | [E03], [S06] |
| F184 | Driver-based planning and scenarios | Model forecasts and alternative business assumptions in the planning product. | Sage | Advanced | [S08] |
| F185 | Forecast proposals from machine learning | Generate documented budget proposals using Finance insights models. | Dynamics Finance | Advanced | [D14] |
| F186 | Planning collaboration and spreadsheet layouts | Collaborate on budgets through documented planning processes and templates. | Dynamics Finance; Sage | Important | [D09], [S08] |
| F187 | Project progress-based recognition | Recognize eligible project revenue using documented progress or cost/hour measures. | Dynamics Finance | Advanced | [D28] |
| F188 | Project revenue and profitability | Measure project revenue, cost and profitability through linked accounting. | Odoo; Dynamics Finance; ERPNext | Important | [O11], [E01], [D28] |

### 2.12. Revenue recognition, deferrals, accruals and prepayments (15 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F189 | Accrual journal adjustments | Record expenses or income requiring an accounting-period adjustment. | ERPNext | Core | [E04] |
| F190 | Book-specific revenue allocation | Apply documented revenue allocation values for individual accounting books. | NetSuite | Advanced | [N15] |
| F191 | Contract change and dual-treatment reporting | Assess revenue effects of contract changes and different accounting treatments. | Sage | Advanced | [S07] |
| F192 | Deferral reports | Review the amounts deferred and recognized across reporting periods. | Odoo; Dynamics BC | Important | [O07], [B03] |
| F193 | Deferral schedule calculation | Use documented date/period methods for recognition schedules. | Odoo; Dynamics BC | Important | [O07], [B03] |
| F194 | Deferral templates | Assign reusable recognition templates to supported source records. | Dynamics BC; Sage | Important | [B03], [S07] |
| F195 | Deferred expense amortization | Release prepaid costs to expense across the service period. | Odoo; Dynamics BC; ERPNext | Important | [O07], [E19], [B03] |
| F196 | Deferred expense asset | Hold eligible prepaid expenses on the balance sheet before recognition. | Odoo; Dynamics BC; ERPNext | Core | [O07], [E19], [B03] |
| F197 | Deferred revenue liability | Post unearned invoice revenue to a liability before earning it. | Dynamics BC; ERPNext | Core | [E18], [B03] |
| F198 | Expense amortization linked to revenue | Configure expense amortization to match or differ from revenue recognition terms. | Sage | Advanced | [S07] |
| F199 | Grouped deferral posting | Aggregate documented deferral entries when manual grouped processing is selected. | Odoo | Advanced | [O07] |
| F200 | Multi-element revenue allocation | Allocate a contract's revenue across its elements using documented fair values. | NetSuite | Advanced | [N03] |
| F201 | Recognition independent of cash receipt | Keep receipt settlement separate from the timing of earned revenue. | ERPNext | Core | [E18] |
| F202 | Revenue recognition schedules | Recognize deferred revenue through configured templates and schedules. | ERPNext; Sage | Important | [S07], [E19] |
| F203 | Revenue standards workflows | Provide documented workflows intended to support IFRS 15 and ASC 606 requirements. | Sage | Advanced | [S07], [T01], [T06] |

### 2.13. Lease accounting (9 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F204 | Initial lease measurement | Calculate lease liability and the related capitalized/right-of-use amount. | Oracle Fusion; Dynamics Finance; Sage | Advanced | [F05], [S09], [D13] |
| F205 | Lease accounting standards support | Provide documented IFRS 16 and ASC 842 accounting capabilities. | Oracle Fusion; Dynamics Finance; Sage | Advanced | [D13], [S09], [F05], [T02], [T07] |
| F206 | Lease master and payment schedules | Capture lease terms and produce payment, liability and asset schedules. | Dynamics Finance; Sage | Advanced | [S09], [D13] |
| F207 | Lease modifications and remeasurement | Update schedules and accounting for approved changes in lease terms. | Oracle Fusion; Sage | Advanced | [S09], [F05] |
| F208 | Lease payment invoices | Generate or transfer lease-payment invoices into payables. | Oracle Fusion | Advanced | [F05] |
| F209 | Lease reporting and inquiry | Review leased-asset financial information and obligations. | Oracle Fusion; Sage | Advanced | [F05], [S09] |
| F210 | Lease termination accounting | Record documented end-of-term or early lease termination effects. | Oracle Fusion; Dynamics Finance | Advanced | [F05], [D13] |
| F211 | Operating and finance lease treatments | Apply the documented accounting treatment for operating or finance leases. | Oracle Fusion; Sage | Advanced | [F05], [S09] |
| F212 | Periodic lease accounting | Generate periodic interest, lease expense and asset depreciation/amortization entries. | Oracle Fusion; Sage | Advanced | [F05], [S09] |

### 2.14. Inventory valuation, manufacturing cost and COGS (17 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F213 | Average-cost valuation | Cost inventory using the documented average-cost method. | Dynamics BC; ERPNext | Core | [B02], [E23] |
| F214 | COGS recognition | Recognize the carrying cost of goods sold through inventory/accounting integration. | Dynamics BC; ERPNext | Core | [E01], [B02] |
| F215 | Costing-method governance | Control costing-method changes once item ledger entries exist. | Dynamics BC | Important | [B02] |
| F216 | FIFO cost layers | Value eligible inventory issues using first-in, first-out costing. | Dynamics BC; ERPNext | Core | [B02], [E23] |
| F217 | Inventory adjustments | Record stock-value corrections through supported adjustment documents. | ERPNext | Core | [E24] |
| F218 | Inventory and GL reconciliation | Investigate stock valuation differences and their ledger effects. | ERPNext | Core | [E24], [E02] |
| F219 | Inventory cost and value ledger | Retain quantity, valuation rate and stock-value changes by movement. | ERPNext | Core | [E24] |
| F220 | Landed-cost capitalization | Add eligible freight, insurance, customs and related charges to inventory value. | Odoo; Dynamics BC | Important | [O14], [B01] |
| F221 | LIFO costing availability | Offer documented LIFO costing; permitted use depends on the accounting framework. | Dynamics BC | Advanced | [B02], [T03] |
| F222 | Perpetual inventory postings | Generate connected stock and GL postings for eligible inventory movements. | ERPNext | Core | [E01] |
| F223 | Production overhead calculation | Analyze overhead using documented cost-accounting allocations and policies. | Dynamics Finance | Advanced | [D19] |
| F224 | Receipt accrual / goods received not invoiced | Recognize received stock separately from the later supplier invoice. | ERPNext | Core | [E01] |
| F225 | Specific-identification costing | Use documented specific costing for uniquely identifiable inventory. | Dynamics BC | Important | [B02], [T03] |
| F226 | Standard-cost valuation | Value eligible receipts and issues at the configured standard cost. | Dynamics Finance + SCM; Dynamics BC | Important | [B02], [D32] |
| F227 | Standard-cost variance accounts | Map standard-cost variances to item/cost-group ledger accounts. | Dynamics Finance + SCM | Important | [D32] |
| F228 | Stock-value reposting and review | Review historic valuation differences and use supported repost/adjustment workflows. | ERPNext | Important | [E24] |
| F229 | Work-in-progress cost analysis | Analyze documented WIP-related cost data in cost accounting. | Dynamics Finance | Advanced | [D31] |

### 2.15. Expense management, employee reimbursements and payroll integration (12 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F230 | Claim approval and rejection | Have designated expense approvers approve or reject employee claims. | Odoo; ERPNext + Frappe HR | Core | [E27], [O20] |
| F231 | Company-paid versus employee-paid expenses | Support employee reimbursement flows and separately documented expense-payment arrangements. | Odoo | Important | [O20] |
| F232 | Employee advances | Approve, pay, claim against and return employee expense advances. | ERPNext + Frappe HR | Important | [E28] |
| F233 | Employee reimbursements | Pay approved employee expense liabilities through supported payment flows. | Dynamics BC; ERPNext + Frappe HR | Core | [E27], [B01] |
| F234 | Expense categories and tax lines | Classify employee claims and record applicable expense taxes. | Odoo; ERPNext + Frappe HR | Core | [E27], [O20] |
| F235 | Expense receipts and document capture | Attach or upload receipt evidence for expense processing. | Odoo | Core | [O20] |
| F236 | Expense reinvoicing | Reinvoice documented employee expenses to the relevant customer. | Odoo | Important | [O20] |
| F237 | Expense reporting by employee | Analyze employee expense activity through documented reports. | Odoo | Important | [O20] |
| F238 | Payroll component account mapping | Map earnings and deductions to the accounts used for payroll accounting. | ERPNext + Frappe HR | Core | [E26] |
| F239 | Payroll expense accrual | Generate salary accrual accounting from approved payroll processing. | ERPNext + Frappe HR | Core | [E25] |
| F240 | Payroll payment journals | Generate supported payroll bank/payment accounting from payroll entries. | ERPNext + Frappe HR | Core | [E25] |
| F241 | Payroll-to-GL integration | Connect companion payroll/HR processing to accounting journal entries. | ERPNext + Frappe HR | Core | [E25], [E26] |

### 2.16. Financial reporting, analytics and dashboards (18 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F242 | Aged accounts payable | Review outstanding supplier liabilities by aging buckets. | Acumatica; ERPNext | Core | [E15], [A02] |
| F243 | Aged accounts receivable | Review customer receivables by age and outstanding balance. | ERPNext; Sage | Core | [E15], [S03] |
| F244 | Balance sheet | Report assets, liabilities and equity as of a selected date. | Odoo; Dynamics Finance; ERPNext | Core | [E15], [O02], [D24] |
| F245 | Budget variance reporting | Compare approved budgets with actual financial activity. | NetSuite; Dynamics Finance; ERPNext | Core | [D10], [N14], [E13] |
| F246 | Cash-flow statement | Report cash movements through documented financial statements. | Dynamics BC; ERPNext | Core | [E15], [B04] |
| F247 | Consolidation reports | Present combined company results and associated group views. | SAP; Dynamics Finance | Important | [D18], [P06] |
| F248 | Custom financial report builder | Design financial statements and report structures. | Dynamics Finance; Sage | Important | [D24], [S01] |
| F249 | Deferral summary reports | Review recognized and remaining deferred revenue/expense amounts. | Odoo; Dynamics BC | Important | [B03], [O07] |
| F250 | Dimension and segment reporting | Filter and group ledger results by configured financial dimensions. | Dynamics BC; ERPNext | Core | [E03], [B05] |
| F251 | Drill-down to source transactions | Trace report balances into detailed postings and originating documents. | Acumatica; ERPNext | Core | [E02], [A01] |
| F252 | Financial KPI dashboards | Monitor financial measures using documented dashboards or analytics integrations. | Dynamics BC; Sage | Important | [B05], [S06] |
| F253 | Financial report security | Grant appropriate access to financial reporting and shared financial insight. | Dynamics Finance; Sage | Core | [D24], [S06] |
| F254 | General ledger detail | Inspect account-level debit and credit postings with voucher references. | ERPNext; Sage | Core | [E02], [S01] |
| F255 | Intercompany and elimination reporting | Review consolidated results including documented elimination scenarios. | Dynamics Finance; Dynamics BC | Important | [D18], [B04] |
| F256 | Profit and loss / income statement | Compare income and expenses over a reporting period. | Odoo; Dynamics BC; ERPNext | Core | [E15], [O02], [B05] |
| F257 | Sales and purchase registers | Review posted invoice activity using accounting registers. | ERPNext | Core | [E01] |
| F258 | Spreadsheet and BI analysis | Analyze financial data with supported Excel or BI tools. | Dynamics BC | Important | [B05] |
| F259 | Trial balance | Review opening, movement and closing debit/credit account balances. | ERPNext; Sage | Core | [E15], [S01] |

### 2.17. Controls, permissions and audit (14 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F260 | Approval workflows | Configure transaction review and approval steps. | Dynamics Finance; Acumatica; Sage | Core | [D03], [A01], [S06] |
| F261 | Attachments and audit evidence | Retain supporting documents with finance records. | Acumatica; Sage | Core | [S05], [A02] |
| F262 | Audit trails | Record documented transaction/system change history for review. | Acumatica; Sage | Core | [S05], [A01] |
| F263 | Data access by entity and branch | Restrict relevant company, branch and transaction data access. | Acumatica; Sage | Core | [S10], [A06] |
| F264 | Hash-secured journal entries | Secure documented posted entries with a chained hash and integrity checks. | Odoo | Advanced | [O12] |
| F265 | Immutable reversal history | Retain original and reversing ledger effects for supported cancellations. | ERPNext | Core | [E23] |
| F266 | Journal-entry sequence control | Preserve assigned accounting document sequence identities. | Odoo; Oracle Fusion | Core | [F04], [O04] |
| F267 | Least-privilege role design | Grant finance privileges through roles, duties and permissions. | Dynamics Finance; Sage | Core | [D16], [S05] |
| F268 | Master-data restrictions | Limit access to company/entity-specific financial master records. | Acumatica; Sage | Core | [S10], [A06] |
| F269 | Payment and posting privilege separation | Control who can create accounting and who can post it to the GL. | Oracle Fusion; Dynamics Finance | Core | [F03], [D17] |
| F270 | Role-based permissions | Control access to finance functions through configured roles. | Dynamics Finance; Sage | Core | [D16], [S05] |
| F271 | Row and field data security | Use documented security controls at table, field or row level. | Dynamics Finance | Important | [D16] |
| F272 | Segregation-of-duties conflict rules | Define conflicting duties and assess assigned-user conflicts. | Dynamics Finance | Important | [D17] |
| F273 | Traceable corrections | Use referenced reversals and approved follow-up documents to correct postings. | ERPNext | Core | [E23], [E04] |

### 2.18. Period close and financial operations (12 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F274 | Book-specific close and reopen | Close or reopen periods for one accounting book independently. | NetSuite | Advanced | [N13] |
| F275 | Close checklist | Coordinate accounting close steps and required reconciliations. | NetSuite; Dynamics Finance | Core | [N12], [D20] |
| F276 | Close task dependencies and owners | Track closing tasks, responsible users, deadlines and blocked dependencies. | Dynamics Finance | Important | [D21] |
| F277 | Consolidation close step | Perform consolidation and eliminations as part of the documented close. | SAP; NetSuite | Important | [N12], [P06] |
| F278 | Controlled posting-period access | Restrict ledger periods to authorized users during close. | Dynamics Finance | Core | [D20] |
| F279 | Foreign-exchange close adjustments | Run revaluation and review resulting unrealized FX postings. | Dynamics Finance | Important | [D20] |
| F280 | GL and subledger completion checks | Complete other modules and verify that required journals have posted. | Dynamics Finance | Core | [D20] |
| F281 | Inventory close checks | Review documented negative inventory and transaction/period mismatches. | NetSuite | Important | [N12] |
| F282 | Period locks and freeze dates | Prevent unauthorized accounting entries in closed or frozen periods. | NetSuite; Dynamics Finance; ERPNext | Core | [N13], [E20], [D20] |
| F283 | Retained-earnings close entries | Transfer eligible period earnings into the configured closing account. | ERPNext | Core | [E20] |
| F284 | Subledger-specific locks | Lock eligible AP, AR and payroll posting before final close. | NetSuite | Important | [N12] |
| F285 | Year-end review and financial statements | Review final balances and generate period-end financial statements. | Dynamics Finance; ERPNext | Core | [D20], [E20] |

### 2.19. Automation, AI, APIs and external integrations (11 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F286 | Accounting anomaly detection | Flag unusual journals or account values for finance review. | Acumatica; Sage | Advanced | [S06], [A01], [A02] |
| F287 | Automatic deferral posting | Run documented deferred-accounting schedules in background processes. | Odoo; ERPNext | Important | [E19], [O07] |
| F288 | Customer payment predictions | Predict expected receivable payment timing using Finance insights. | Dynamics Finance | Advanced | [D14] |
| F289 | Expense digitization workflow | Convert supported receipt/document inputs into expense-processing records. | Odoo | Important | [O20] |
| F290 | External application data integrations | Connect finance with external services using documented integration patterns. | Dynamics Finance; ERPNext | Important | [D23], [E29] |
| F291 | Invoice OCR and AI capture | Extract invoice data into draft vendor-bill records for validation. | Odoo; Dynamics Finance; Acumatica | Important | [D22], [A02], [O19] |
| F292 | Machine-learning cash forecasts | Predict cash flow through documented Finance insights models. | Dynamics Finance | Advanced | [D14] |
| F293 | Payment gateway integration | Receive online invoice payments through configured payment-gateway workflows. | Acumatica; ERPNext | Important | [E06], [A03] |
| F294 | Recurring integration and batch interfaces | Use asynchronous data packages and recurring integration interfaces. | Dynamics Finance | Important | [D23] |
| F295 | REST/OData finance integration | Expose supported entities or DocTypes through documented web APIs. | Dynamics Finance; ERPNext | Core | [D23], [E29] |
| F296 | XML accounting APIs | Integrate with documented Sage Intacct accounting objects and services. | Sage | Important | [S01], [S02], [S03], [S04], [S05] |

### 2.20. Specialist finance and industry extensions (4 features)

| ID | Feature name | One-line description | Vendors confirmed | Priority | Source URL(s) |
| --- | --- | --- | --- | --- | --- |
| F297 | Budget reservations / commitments | Earmark budget amounts before the final purchasing transaction. | Dynamics Finance | Advanced | [D26] |
| F298 | Fund accounting | Apply public-sector fund structures and derived financial hierarchies. | Dynamics Finance | Advanced | [D27] |
| F299 | Pre-encumbrance and encumbrance processes | Reserve budget at documented pre-commitment and commitment stages. | Dynamics Finance | Advanced | [D26], [D27] |
| F300 | Public-sector year-end carry-forward | Apply documented year-end handling of encumbrances and commitments. | Dynamics Finance | Advanced | [D27] |

### 2.21. Core finance data model (39 conceptual entities)

This is a **vendor-neutral analyst synthesis**, not application code, a migration or a claim about this repository. Names and field lists are proposed logical entities. The sources confirm related business records or workflows, **not every proposed field, relationship, physical table or key**. A supplier/customer can be one partner with multiple roles; an ERP can store invoices and journal entries in a shared model, as Odoo's `account.move` illustrates [O04]. ERPNext distinguishes GL, Payment Ledger and Stock Ledger records [E01].

“Evidence context” below identifies the observed product records behind the synthesis; it is not a vendor guarantee of this exact schema. Tenant isolation, integration idempotency and tax-submission persistence are explicitly design proposals with vendor implementation **UNVERIFIED**.

| ID | Conceptual entity/table | Typical fields (proposed) | Relationship / purpose | Priority | Evidence context and source URL(s) |
| --- | --- | --- | --- | --- | --- |
| M01 | Accounting book / ledger | book_id; company_id; basis; reporting_currency | Separate valuation/reporting basis linked to journals and entries. | Important | SAP; NetSuite; Sage; [N02], [P05], [S06] |
| M02 | Analytic account, plan and dimension | dimension_id; plan_id; value_id; company; applicability | Defines project/cost-center/department reporting dimensions. | Core | Odoo; ERPNext; [E03], [O11] |
| M03 | Approval event and workflow | workflow_id; document_ref; actor; decision; timestamp | Records finance review routing and approval decisions. | Core | Dynamics Finance; Sage; [D03], [S06] |
| M04 | Asset book and depreciation schedule | asset_book_id; asset_id; method; life; residual; schedule_lines | Asset has one or more book policies and scheduled accounting amounts. | Important | SAP; ERPNext; [E09], [E10], [P05] |
| M05 | Audit event and attachment | event_id; record_ref; actor/time; change; evidence_reference | Preserves change evidence and supporting source files. | Core | Odoo; Sage; [S05], [O12] |
| M06 | Bank and bank account | bank_id; cash_account_id; company; currency; GL_account | Links a financial institution account to the accounting ledger. | Core | ERPNext; Sage; [E17], [S04] |
| M07 | Bank statement / transaction | statement_id; transaction_id; account; dates; amount; reference | Imported external evidence remains distinct from ERP payment vouchers. | Core | NetSuite; ERPNext; [E17], [N04] |
| M08 | Budget, version and lines | budget_id; version; period; account/dimension; amount; status | Maintains approved plans, revisions and budget comparisons. | Important | Dynamics Finance; ERPNext; [E13], [E14], [D10] |
| M09 | Business partner | partner_id; customer/supplier flags; tax IDs; terms | References invoices, open balances, payments and tax treatment. | Core | Sage; [S02], [S03] |
| M10 | Close schedule and task | close_id; company/period; task; owner; dependency; completion | Tracks operational close responsibilities separately from period status. | Important | Dynamics Finance; [D21] |
| M11 | Currency | currency_id; code; precision | Referenced by company, accounts, source documents and payments. | Core | Odoo; ERPNext; [O13], [E12] |
| M12 | Exchange rate | from/to_currency; valid_date; rate; provider | Dated conversion records used by postings and revaluation runs. | Core | Acumatica; ERPNext; [E12], [A08] |
| M13 | Fiscal year and period | period_id; company_id; start/end; posting_status | Entry dates must resolve to an allowed accounting period. | Core | NetSuite; ERPNext; [N13], [E20] |
| M14 | Fixed asset and category | asset_id; category; company; acquisition_date; cost; status | Connects purchased capital items to depreciation and retirement. | Core | NetSuite; Dynamics Finance; [N10], [D12] |
| M15 | FX revaluation run and detail | run_id; date; eligible_balance; old/new_rate; adjustment_entry | Keeps evidence of calculated currency remeasurement adjustments. | Important | Acumatica; ERPNext; [E11], [A08] |
| M16 | GL account and group | account_id; company_id; code; type; parent; active | Posting accounts belong to a controlled chart/reporting hierarchy. | Core | Odoo; ERPNext; Sage; [O02], [E01], [S01] |
| M17 | Integration message / idempotency key | message_id; tenant/company; external_ref; status; retry; error | Proposed delivery/retry boundary preventing duplicate financial ingestion. | Core | Proposed; implementation UNVERIFIED; context: Dynamics Finance; ERPNext; [D23], [E29] |
| M18 | Invoice / bill header | invoice_id; partner/company; date; due_date; currency; state | Business source for tax, open-item and ledger postings. | Core | NetSuite; ERPNext; Sage; [N05], [S02], [S03], [E18] |
| M19 | Invoice / bill line | line_id; invoice_id; item/account; quantity; price; service_dates | Connects commercial values to tax and recognition schedules. | Core | Odoo; NetSuite; ERPNext; [N05], [E18], [O07] |
| M20 | Journal | journal_id; company_id; type; sequence; defaults | Categorizes entries and supplies posting/numbering defaults. | Core | Odoo; Sage; [O03], [S01] |
| M21 | Journal entry / GL line | line_id; entry_id; account; debit/credit; currency_amount; party | Monetary posting row with company, source and analytic context. | Core | Odoo; ERPNext; [E02], [E01], [O12] |
| M22 | Journal entry header | entry_id; company/book; date; state; source_ref; reversal_of | Parent of balanced accounting lines; retains source/reversal linkage. | Core | Odoo; ERPNext; [O04], [E04] |
| M23 | Lease and lease schedules | lease_id; company; term; classification; rate; payment/schedule_lines | Links lease liability, right-of-use accounting and AP payment obligations. | Advanced | Oracle Fusion; Sage; [F05], [S09] |
| M24 | Legal company and branch | company_id; branch_id; base_currency; registrations | Company owns books; branch identifies permitted operational/reporting scope. | Core | Odoo; ERPNext; Sage; [E01], [O09], [S10] |
| M25 | Line analytic distribution | posting_line_id; dimension_value; allocation_percentage/amount | Allows financial lines to carry one or multiple analytic allocations. | Important | Odoo; ERPNext; [O11], [E03] |
| M26 | Partner bank account | bank_detail_id; partner_id; bank; account_reference | Separate payment-destination information linked to party records. | Core | ERPNext; Sage; [S03], [E17] |
| M27 | Payment | payment_id; party/company; bank/cash; date; currency; reference | Money movement and its posting, separate from an invoice. | Core | ERPNext; Sage; [E05], [S02], [S03] |
| M28 | Payment allocation / open item | allocation_id; payment_id; invoice_id; allocated_amount | Supports partial, multi-invoice and advance application. | Core | ERPNext; [E05], [E01] |
| M29 | Payment term and installment | term_id; installment_no; due_rule; amount/percentage | Generates one or more invoice due amounts. | Core | Odoo; Sage; [O16], [S02], [S03] |
| M30 | Posted tax detail | tax_line_id; source_line; base; amount; tax_account | Retains the actual tax amount and ledger/report attribution. | Core | Odoo; ERPNext; [O08], [E07] |
| M31 | Recognition / deferral schedule | schedule_id; source_line; book; service_dates; planned/posted_amounts | Connects prepaid or deferred amounts to recognition entries. | Important | Odoo; ERPNext; Sage; [O07], [E19], [S07] |
| M32 | Reconciliation and match | match_id; statement_transaction; voucher_line; matched_amount | Many-to-many matching supports partial and grouped settlements. | Core | Odoo; ERPNext; [O05], [E16] |
| M33 | Revenue arrangement and elements | arrangement_id; source_contract; elements; allocation_basis; book | Represents multi-element allocation; proposed cross-vendor abstraction. | Advanced | NetSuite; [N03], [N15] |
| M34 | Stock-value ledger / costing layer | stock_entry_id; item; warehouse; qty; rate; value; source_ref | Connects inventory valuation history with COGS and GL postings. | Core | Dynamics BC; ERPNext; [E24], [B02] |
| M35 | Tax definition and rate | tax_id; type; jurisdiction; valid_from/to; rate; base_rule | Separate tax policy/rate metadata from posted amounts. | Core | Acumatica; ERPNext; [A05], [E07], [E08] |
| M36 | Tax determination rule | rule_id; conditions; category; priority; effective_dates | Selects relevant tax treatment/template for a source transaction. | Core | Dynamics Finance; ERPNext; [E08], [D15] |
| M37 | Tax submission / authority receipt | submission_id; authority; source_ref; payload_version; status; receipt | Proposed generic evidence record for electronic tax/invoice submissions. | Important | Proposed; implementation UNVERIFIED; context: Dynamics Finance; [R01], [R02], [D15] |
| M38 | Tenant boundary | tenant_id; isolation policy; data-residency/configuration reference | Root boundary above legal companies; proposal, not a documented vendor finance table. | Core | Analyst proposal; vendor implementation UNVERIFIED |
| M39 | Users, roles and permissions | role_id; privilege; company/row_scope; user_assignment | Controls actions and permitted finance data. | Core | Dynamics Finance; Sage; [D16], [S05] |

Suggested accounting invariants (analyst recommendations derived from the documented posting and control flows [O02], [E23], [D16], [F03]):

- Tenant ownership must apply to every business record, query, reference, attachment, background job, export and integration identity. Legal-company access does not substitute for tenant isolation.
- A posted journal balances within its defined company/book/currency balancing context; retain source-document and reversal links. Validate currency precision and rounding explicitly.
- Retain transaction-currency and company-currency amounts and the rate used; later rate changes must not silently rewrite historic posted values.
- Model allocations independently: one payment can settle multiple invoices and one invoice can receive multiple payments. Bank matching is another relationship.
- Keep tax configuration effective-dated and retain the tax actually calculated on each posted document.
- Distinguish a posting-period restriction from a year-end earnings-transfer entry; one does not imply the other [E20].
- Use controlled corrective entries and supported revaluation/reposting workflows. The exact cancellation/backdating rules differ by product and version.
- External ingestion should preserve an external identity, result, retry state and duplicate-prevention key; this is a recommended design, not proof of native idempotency in every cited API.

### 2.22. Accounting-standard boundaries

The standards describe accounting outcomes; vendor capabilities alone do not guarantee compliant accounting policies, disclosures or national adoption.

| Area | Authoritative basis | Implication for the feature catalog |
| --- | --- | --- |
| Revenue | IFRS 15 and FASB Topic 606 [T01], [T06] | Billing, cash collection, performance obligations, allocation and recognition are separate concepts; simple monthly deferrals do not establish a complete revenue-contract engine. |
| Leases | IFRS 16 and FASB Topic 842 [T02], [T07] | Capture contracts, lease liabilities/right-of-use assets and subsequent accounting; IFRS and US GAAP treatments are not assumed identical. The IFRS overview explains the single lessee model and relevant term/low-value exceptions. |
| Inventory | IAS 2 [T03] | Measure at lower of cost and net realizable value; use specific identification or FIFO/weighted average as applicable. A product offering LIFO does not make LIFO an IAS 2 cost formula. Standard-cost functionality requires policy assessment rather than being treated as a separate universally acceptable formula. |
| Fixed assets | IAS 16 [T04] | Recognition, carrying value, depreciation and impairment require the selected accounting policy; an editable asset value is not proof of every revaluation or impairment rule. |
| Foreign currency | IAS 21 [T05] | Distinguish transaction currencies, functional currency and presentation currency; remeasurement and consolidation translation are separate workflows. |

## 3. Comparison: sub-module versus vendor coverage

This is an **evidence coverage matrix**, not a product ranking or a statement of complete functional parity. **C:n** = n feature entries in this catalog have direct confirmation for that product. **M** = an official source names the module, but this research has no confirmed detailed feature row for that product in the group. **U** = UNVERIFIED in this research. Counts are not market-share scores and must not be interpreted as “only n features exist.” Optional modules, companion products, countries and release conditions in sections 2 and 5 still apply. Model entities and normative requirements are excluded.

| Sub-module | Features | Odoo | SAP | NetSuite | Oracle Fusion | Dynamics Finance | Dynamics BC | Acumatica | ERPNext | Sage |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Architecture, integration and posting engine | 12 | C:6 | C:3 | U | C:2 | C:1 | C:1 | C:1 | C:7 | C:2 |
| General ledger, chart of accounts and journals | 16 | C:4 | C:1 | C:4 | C:3 | C:6 | C:1 | C:4 | C:5 | C:8 |
| Accounts payable and procure-to-pay | 19 | C:2 | C:2 | C:3 | M [F01] | C:9 | U | C:9 | C:2 | C:6 |
| Accounts receivable, billing, credit and collections | 24 | C:4 | C:3 | C:2 | M [F01] | C:12 | U | C:6 | C:4 | C:7 |
| Banking, cash management and treasury | 21 | C:6 | C:5 | C:5 | M [F01] | C:4 | U | C:8 | C:5 | C:6 |
| Fixed assets and depreciation | 17 | C:3 | C:6 | C:8 | M [F01] | C:4 | U | C:7 | C:7 | M [S12] |
| Taxes, electronic invoicing and global compliance | 21 | C:8 | C:4 | C:1 | M [F01] | C:3 | U | C:10 | C:5 | U |
| Pakistan: FBR, sales tax and withholding | 12 | U | U | U | U | U | U | U | U | U |
| Multi-currency and foreign-exchange accounting | 10 | C:5 | U | U | U | C:2 | U | C:6 | C:6 | U |
| Multi-company, intercompany and consolidation | 15 | C:5 | C:5 | C:2 | U | C:5 | U | C:6 | C:1 | C:4 |
| Budgeting, forecasting, dimensions and project profitability | 21 | C:4 | U | U | M [F02] | C:12 | U | U | C:10 | C:4 |
| Revenue recognition, deferrals, accruals and prepayments | 15 | C:5 | U | C:2 | U | U | C:6 | M [A10] | C:6 | C:5 |
| Lease accounting | 9 | U | U | U | C:8 | C:4 | U | U | U | C:7 |
| Inventory valuation, manufacturing cost and COGS | 17 | C:1 | U | U | U | C:4 | C:8 | U | C:9 | M [S12] |
| Expense management, employee reimbursements and payroll integration | 12 | C:6 | U | U | M [F01] | U | C:1 | M [A10] | C:8 | M [S12] |
| Financial reporting, analytics and dashboards | 18 | C:3 | C:1 | C:1 | U | C:6 | C:7 | C:2 | C:11 | C:6 |
| Controls, permissions and audit | 14 | C:2 | U | U | C:2 | C:6 | U | C:5 | C:2 | C:7 |
| Period close and financial operations | 12 | U | C:1 | C:6 | M [F02] | C:7 | U | U | C:3 | U |
| Automation, AI, APIs and external integrations | 11 | C:3 | U | U | U | C:6 | U | C:3 | C:4 | C:2 |
| Specialist finance and industry extensions | 4 | U | U | U | U | C:4 | U | U | U | U |
| **Total catalog entries** | **300** | — | — | — | — | — | — | — | — | — |

## 4. UNVERIFIED, conflicting and bounded claims

| Claim or gap | Finding / treatment | Sources |
| --- | --- | --- |
| Every possible vendor/feature combination | Unlisted combinations remain UNVERIFIED. No negative feature claims are inferred from absence of public documentation, a sparse matrix cell or lack of a license. | Per-row evidence and section 3 |
| Native Pakistan FBR integration in the seven vendor families (and Oracle Fusion / Business Central) | **UNVERIFIED for every researched product.** General VAT/withholding or a third-party marketplace listing is not proof of native, current FBR clearance integration. Pakistan entries describe regulatory/business requirements, not verified vendor delivery. | [R01], [R02], [R03] |
| Current FBR integration deadlines | **CONFLICTING historical official guidance:** FAQ lists corporate 1 June 2025 and non-corporate 1 July 2025; the 20 June 2025 extension lists 1 July and 1 August 2025. Neither establishes the final currently applicable deadline or any later class-specific changes. Use current notifications and the tenant's facts. | [R01], [R04], [R08] |
| FBR API endpoints, QR layout, payload fields, validation and offline rules | v1.12 is a 2025 official technical artifact; full current technical details could not be inspected through the timed-out direct fetch. **Current schema, scenario coverage, authentication, QR fields, retries and production acceptance are UNVERIFIED.** The catalog calls for compatibility verification, not a promise that v1.12 is current. | [R02] |
| Pakistan withholding rates and filer classes | The current FBR index lists TY2027 updated through 30 June 2026; another singular-path index view still shows TY2026 material. Exact current section/rate, ATL/non-ATL/late-filer treatment, exemptions, certificates and payer status must be verified from the applicable enacted texts/rate card. No rates are hard-coded or declared universally applicable here. | [R05], [R06] |
| Federal versus provincial services taxes | Sindh's official index confirms separate services-tax, withholding and integration frameworks. Complete Punjab, KP, Balochistan and ICT mappings, rates, portals and return formats were **not verified**. FBR coverage does not establish provincial compliance. | [R07], [R08], [R09] |
| Pakistan sales-tax return/withholding filing automation | Supporting tax records and statutory obligations are documented; direct IRIS filing, PSID/CPR automation, certificates and every return/annex integration for these vendors are **UNVERIFIED**. | [R06], [R08] |
| Odoo Community equals Enterprise accounting | **Not established.** Public 19.0 source confirms Invoicing/journal machinery; documentation of Accounting does not prove Community entitlement to full reports, bank tools, assets, OCR or consolidation. The editions page and exact installed modules control the scope. | [O03], [O04], [O21] |
| Odoo 19.0 behavior inferred from other versions | Asset methods, payment terms and Peppol evidence include 18.0; OCR evidence includes saas-17.2. Those are explicit version-scoped confirmations, not unqualified 19.0 confirmations. Some direct Odoo page fetches timed out; official indexed content was used where available. | [O10], [O16], [O18], [O19] |
| Odoo multi-ledgers are a full transaction-level multi-GAAP ledger engine | The cited consolidation documentation confirms journal-filtered multi-ledger views, account mapping and translation. Full equivalence to NetSuite multi-book or SAP parallel valuation is **UNVERIFIED**. | [O09], [N02], [P05] |
| SAP deployments share identical scope | Public Edition 2508/2608 and Private/on-premise 2025 references are explicitly separated. Feature entitlement, activation and localization equivalence across those deployments are **UNVERIFIED**. | [P05]–[P12] |
| NetSuite multi-book, intercompany, assets and dunning are always included | Documentation names OneWorld requirements and SuiteApps; exact commercial entitlements remain deployment-specific. ARM essentials/allocation and book-specific allocation also have enabling dependencies. | [N02], [N03], [N07], [N09], [N10], [N15] |
| Dynamics Finance equals Business Central or includes SCM | **Not established.** BC evidence is separately labeled. Standard-cost variance evidence is SCM, a companion application. Project revenue documentation applies to Finance / Project Operations scenarios; exact deployment requirements must be checked. | [B01], [B02], [D28], [D32] |
| Dynamics financial reporting is unconditionally built in | The updated official documentation describes a Financial reporting add-in with entitlement, geography and environment dependencies. Generic feature availability is confirmed, universal deployment availability is not. | [D24] |
| Dynamics globalization service lifecycle | One overview still labels Tax Calculation “Preview” and references RCS, while newer tax FAQ/configuration documentation describes current setup. Service lifecycle labels and country availability must be checked against the specific current release; no universal current-preview or universal-country claim is made. | [D15]; [D35] |
| ERPNext Finance Books are identical to full parallel accounting | Documentation confirms book-specific asset policies/report filtering; full alternate postings for every source transaction and automatic IFRS/US-GAAP adjustments are **UNVERIFIED**. | [E01], [E09], [P05] |
| ERPNext current docs guarantee released-version behavior | Several pages explicitly describe current develop. Budget revisions, reversal linking, depreciation and exchange-rate details must be checked against the target released build. This research does not certify v15/v16 parity. | [E04], [E10], [E12], [E14] |
| ERPNext payroll and expenses are all in Accounting alone | Frappe HR documentation supplies the payroll, claim and advance workflows. Companion-app installation and version compatibility are dependencies. | [E25]–[E28] |
| Sage optional modules are core and current in every country | Lease is explicitly an additional subscription; Planning is a separate product. Some fixed-asset/inventory scope evidence is a FY23 brochure and is marked historical; present entitlement and country availability are **UNVERIFIED**. | [S08], [S09], [S12] |
| AI accuracy, autonomous payment authority or fraud prevention | Sources confirm described anomaly/prediction/OCR capabilities, not benchmark accuracy, perfect fraud detection, universal availability or safe unattended payment execution. | [D14], [D22], [S06], [A02] |
| All tax, accounting and lease standards are automatically complied with | Vendor statements describe intended capabilities, not a certification of configured policies, completeness of disclosure or national adoption. IFRS 15/ASC 606 support is not inferred from basic deferrals; IFRS 16 and ASC 842 are not treated as identical. | [T01], [T02], [T06], [T07] |
| IAS 2 compliance from having FIFO/average/standard/LIFO options | Product costing choices and permitted accounting policies differ. IAS 2's stated cost formulas and net-realizable-value measurement must be assessed separately. Automated NRV testing/write-down reversal for every vendor is **UNVERIFIED**. | [B02], [T03] |
| Full impairment, revaluation reserve, deferred tax and expected credit loss engines | Generic asset adjustments and bad-debt write-offs do not establish complete IAS 36/IAS 16 reserve, IAS 12 deferred-tax or IFRS 9 ECL engines. Detailed automated support across products is **UNVERIFIED**. | [E22], [D34], [T04] |
| Advanced group accounting and treasury edge cases | Complete ownership-change/acquisition/goodwill accounting, all non-controlling-interest methods, hedge effectiveness, derivatives disclosures, cash pooling, factoring, letters of credit and guarantees were **not verified across vendors**. The catalog confirms only the narrower cited consolidation/treasury functions. | [D18], [P06], [P09] |
| Other industry finance extensions | Complete grants/restricted-fund lifecycle, insurance IFRS 17, nonprofit donor accounting, construction retainage and every public-sector statutory report were not verified in detail. Fund accounting and commitments are confirmed only as listed. | [D26], [D27] |
| Exact physical schema and security implementation | Proposed tenant/data-model fields, atomic posting, integration idempotency, tenant isolation tests, backups, recovery, retention and encryption are not established for each vendor by these functional sources. The model is a design reference, not a discovered database schema. | Section 2.21 |
| Publication dates and “latest” product claims | Living pages often omit a release/date; “accessed 5 November 2026” is not their publication date. Search crawl dates, copyright years and release identifiers are not silently substituted for publication dates. Foundational standards and the flagged older brochure remain included for authority/scope. | Section 5 |

## 5. Full sources with titles, versions and dates

All sources below were consulted through official web search, fetched pages or official indexed text on **5 November 2026**. “Undated” means no publication/update date was present in the captured evidence, not that the source is old. A release identifier is supplied where available. Search snippets and indexes support only the narrower facts actually visible; direct-fetch limitations are stated. No SEO article, vendor blog, reseller page, forum answer or unaudited marketplace claim is used as final feature evidence.

### Odoo

- **[O01] — Accounting and Invoicing.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O02] — Accounting cheat sheet.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O03] — Invoicing module manifest (Community source).** Version/scope: 19.0 branch; module 1.5. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official public source; fetched.
- **[O04] — Journal Entry model (Community source).** Version/scope: 19.0 branch. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official public source; fetched.
- **[O05] — Bank reconciliation.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O06] — Reconciliation models.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O07] — Deferred expenses.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O08] — Taxes.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O09] — Consolidation.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O10] — Non-current assets and fixed assets.** Version/scope: 18.0 (2024 generation); do not infer identical 19.0 behavior. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O11] — Analytic accounting.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O12] — Data inalterability check report.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O13] — Multi-currency system.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O14] — Landed costs.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O15] — Loans management.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O16] — Payment terms and installment plans.** Version/scope: 18.0 (2024 generation). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O17] — Follow-up on invoices.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O18] — Electronic invoicing (EDI).** Version/scope: 18.0 (2024 generation). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O19] — AI-powered document digitization.** Version/scope: saas-17.2 (2024 generation); historical feature evidence. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O20] — Finance navigation and feature index.** Version/scope: 19.0. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[O21] — Odoo Enterprise vs Community: editions comparison.** Version/scope: Living product comparison. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed evidence; direct fetch timed out.

### SAP S/4HANA

- **[P01] — Discussing the Universal Journal.** Version/scope: SAP S/4HANA; living learning content. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P02] — Common Practices for Implementing SAP S/4HANA.** Version/scope: SAP S/4HANA; living learning content. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P03] — Maintaining General Ledger (G/L) Accounts.** Version/scope: SAP S/4HANA; living learning content. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P04] — Executing the Dunning Program.** Version/scope: SAP S/4HANA; living learning content. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P05] — Parallel Accounting in Asset Accounting.** Version/scope: S/4HANA 2025 FPS01 (Feb 2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P06] — Consolidation.** Version/scope: S/4HANA Group Reporting 2025 FPS01 (Feb 2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P07] — Automatic Postings.** Version/scope: S/4HANA Cloud Public Edition 2608 (2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P08] — Asset Accounting.** Version/scope: S/4HANA Cloud Public Edition 2608 (2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P09] — Debt and Investment Management.** Version/scope: S/4HANA Cloud Public Edition 2608 (2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[P10] — SAP S/4HANA Cloud Public Edition 2508: Feature Scope Description.** Version/scope: Public Edition 2508; document version 5.0. Date: 2025-12-11. Evidence: Official documentation; indexed or fetched web evidence.
- **[P11] — Cash and Liquidity Management.** Version/scope: S/4HANA 2025 FPS01 (Feb 2026). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed or fetched web evidence.
- **[P12] — Tax on Sales/Purchases, Sales Taxes, and Additional Taxes.** Version/scope: S/4HANA Cloud Public Edition; release not displayed in captured excerpt. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed or fetched web evidence.

### Oracle NetSuite

- **[N01] — NetSuite Accounting Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N02] — Multi-Book Accounting Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N03] — Advanced Revenue Management (Revenue Allocation).** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N04] — Bank Reconciliation.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N05] — Entering a Vendor Bill.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N06] — Collections.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N07] — Dunning Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N08] — Intercompany Sales and Billing Transactions Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N09] — Setting Up Automated Intercompany Management.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N10] — Fixed Assets Management Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N11] — Tax Setup Overview.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N12] — Using the Period Close Checklist.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N13] — Accounting Period Close.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N14] — Banking/Budgeting reports.** Version/scope: NetSuite online help; living edition; release number not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[N15] — Book Specific Revenue Allocation.** Version/scope: NetSuite online help; Multi-Book + ARM requirements apply; living edition. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed web evidence.

### Oracle Fusion Cloud Financials

- **[F01] — Overview of Oracle Financials Cloud.** Version/scope: Oracle Fusion Cloud Financials 25D (2025 release train). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[F02] — Using General Ledger.** Version/scope: Oracle Fusion Cloud Financials 25D (2025 release train). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[F03] — Post Subledger Transactions to the General Ledger.** Version/scope: Oracle Fusion Cloud Financials 25D (2025 release train). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[F04] — Overview of Subledger Journal Entry.** Version/scope: Oracle Fusion Cloud Financials 25D (2025 release train). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[F05] — Overview of Asset Leases.** Version/scope: Oracle Fusion Cloud Financials 25D (2025 release train). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.

### Microsoft Dynamics 365 Finance and related applications

- **[D01] — General ledger home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D02] — Financial dimensions and posting.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D03] — Accounts payable home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D04] — Accounts payable invoice matching overview.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D05] — Accounts receivable home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D06] — Credit and collections overview.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D07] — Advanced bank reconciliation overview.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D08] — Budget control overview.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D09] — Budget planning.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D10] — Budgeting overview.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D11] — Fixed assets home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D12] — Set up fixed assets.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D13] — Asset leasing get started.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D14] — Finance insights home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D15] — Dynamics 365 globalization services.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D16] — Security architecture.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D17] — Set up segregation of duties.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D18] — Generate consolidated financial statements.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D19] — Cost accounting home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D20] — Close the general ledger at period end.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D21] — Financial period close workspace.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D22] — Invoice capture solution.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D23] — Integration between finance and operations apps and third-party services.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D24] — Get started with financial reporting.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: 2026-09-28 (last updated). Evidence: Official documentation; web search evidence.
- **[D25] — Process allocations.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D26] — General budget reservations.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D27] — Public sector home page.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D28] — Recognize project revenue.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D29] — Configure Accounts receivable and credit and collections.** Version/scope: Dynamics 365 Finance; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D30] — Configure and use the general ledger in Dynamics 365 Finance.** Version/scope: Dynamics 365 Finance; living learning path. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[D31] — Get started with cost accounting in Dynamics 365 Finance.** Version/scope: Dynamics 365 Finance; living Learn module. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official learning content; fetched.
- **[D32] — Prerequisites for standard costs.** Version/scope: Dynamics 365 Supply Chain Management companion application; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed or fetched web evidence.
- **[D33] — Positive pay overview.** Version/scope: Dynamics 365 Finance; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed or fetched web evidence.
- **[D34] — Collections in Accounts receivable.** Version/scope: Dynamics 365 Finance; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed or fetched web evidence.
- **[D35] — Tax Calculation FAQ.** Version/scope: Dynamics 365 Finance / SCM; living Learn documentation. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; indexed web evidence.

### Microsoft Dynamics 365 Business Central

- **[B01] — Financial management.** Version/scope: Dynamics 365 Business Central; living Learn documentation (release not pinned). Date: 2026-04-09 (last updated). Evidence: Official documentation; web search evidence.
- **[B02] — Design details: Costing methods.** Version/scope: Dynamics 365 Business Central; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[B03] — Defer revenues and expenses.** Version/scope: Dynamics 365 Business Central; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[B04] — Built-in finance reports in Business Central.** Version/scope: Dynamics 365 Business Central; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[B05] — Financial analytics.** Version/scope: Dynamics 365 Business Central; living Learn documentation (release not pinned). Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.

### Acumatica

- **[A01] — General Ledger Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A02] — Accounts Payable Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A03] — Accounts Receivable Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A04] — Cash Management Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A05] — Tax Accounting Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A06] — Intercompany Accounting and Intercompany Reconciliation.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A07] — Fixed Asset Management Software.** Version/scope: Living product page; ERP release not stated. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page; indexed text.
- **[A08] — Overview of Currency Management Processes.** Version/scope: Living Acumatica guide; version not exposed. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[A09] — Acumatica Product Editions.** Version/scope: Living edition matrix. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product edition matrix.
- **[A10] — ERP Solution for Finance Lead.** Version/scope: Living product capability page. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page.

### ERPNext, Frappe HR and Frappe Framework

- **[E01] — Accounting Introduction.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E02] — General Ledger.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E03] — Accounting Dimensions.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E04] — Journal Entry.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E05] — Payment Entry.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E06] — Payment Request.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E07] — Tax Withholding Category.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E08] — Tax Category.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E09] — Depreciation.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E10] — Why is my asset depreciation not what I expect?.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E11] — Exchange Rate Revaluation.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E12] — Currency Exchange.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E13] — Budget.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E14] — Budget Revision.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E15] — Accounting Reports.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E16] — Bank Reconciliation.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E17] — Banking.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E18] — Deferred Revenue.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E19] — Deferred Accounting.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E20] — Period Closing Voucher.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E21] — Opening and Closing.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E22] — Asset Value Adjustment.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E23] — Immutable Ledger.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E24] — Stock Value Comparison.** Version/scope: Living unversioned ERPNext docs; some text explicitly describes current develop; released-version applicability UNVERIFIED. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E25] — Payroll Entry.** Version/scope: Frappe HR companion application; living docs; requires ERPNext integration. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E26] — Payroll Setup.** Version/scope: Frappe HR companion application; living docs; requires ERPNext integration. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E27] — Expense Claim.** Version/scope: Frappe HR companion application; living docs; requires ERPNext integration. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E28] — Employee Advance.** Version/scope: Frappe HR companion application; living docs; requires ERPNext integration. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[E29] — REST API.** Version/scope: Frappe Framework; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.

### Sage Intacct

- **[S01] — General Ledger.** Version/scope: Sage Intacct XML API; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S02] — Accounts Payable.** Version/scope: Sage Intacct XML API; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S03] — Accounts Receivable.** Version/scope: Sage Intacct XML API; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S04] — Cash Management.** Version/scope: Sage Intacct XML API; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S05] — Company and Console.** Version/scope: Sage Intacct XML API; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S06] — Sage Intacct general ledger software with AI that flags anomalies.** Version/scope: Living Sage Intacct product page. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page.
- **[S07] — Revenue recognition software.** Version/scope: Living Sage Intacct extended-capability product page. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page.
- **[S08] — Financial planning and budgeting software.** Version/scope: Sage Intacct Planning; companion product. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page.
- **[S09] — About Lease Accounting.** Version/scope: Sage Intacct; additional subscription. Date: 2026-10-08 (last modified). Evidence: Official help; fetched.
- **[S10] — Manage multiple entities.** Version/scope: Sage Intacct Multi-Entity Management; living docs. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[S11] — Core Financials Software.** Version/scope: Sage Intacct; Australian product page. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official product page.
- **[S12] — Advanced functionality: Sage Intacct product brochure.** Version/scope: FY23 brochure; historical optional-module evidence. Date: FY2023 (from asset path; exact publication date not stated). Evidence: Official product brochure; older evidence.

### Pakistan regulatory authorities

- **[R01] — FBR Digital Invoicing FAQs.** Version/scope: Pakistan FBR; FAQ cites SRO 709/2025. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official indexed evidence; direct fetch timed out; dates conflict with R04.
- **[R02] — Technical Specification for DI API.** Version/scope: PRAL/FBR Digital Invoicing API v1.12. Date: 2025 copyright; exact publication date not stated. Evidence: Official PDF; indexed evidence; direct fetch timed out.
- **[R03] — List of License Integrators.** Version/scope: Pakistan FBR; living authorized-integrator list. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[R04] — Electronic Integration of Taxpayers — Extension Regarding.** Version/scope: Pakistan FBR; historical deadline extension. Date: 2025-06-20. Evidence: Official documentation; web search evidence.
- **[R05] — Withholding Tax Rate Cards.** Version/scope: FBR current index: TY2027 updated through 2026-06-30; TY2026 historical. Date: 2026-06-30 (latest rate-card cutoff shown). Evidence: Official documentation; web search evidence.
- **[R06] — Withholding Taxes in FBR.** Version/scope: Income Tax Ordinance 2001 / Sales Tax Act 1990; living FBR explanation. Date: Undated; publication/update date not displayed in captured evidence. Evidence: Official documentation; web search evidence.
- **[R07] — Sales Tax Act, 1990.** Version/scope: FBR index; latest consolidated text listed through 2026-06-30. Date: 2026-06-30 (latest amendment cutoff listed). Evidence: Official documentation; web search evidence.
- **[R08] — Sales Tax Rules, 2006.** Version/scope: FBR index; latest consolidated rules listed through 2026-07-31. Date: 2026-07-31 (latest update cutoff listed). Evidence: Official documentation; web search evidence.
- **[R09] — Acts, Rules & Amendments.** Version/scope: Sindh Revenue Board; services tax, withholding and online integration indexes. Date: 2026-07-01 (most consolidated texts); place-of-provision rules through 2025-07-16. Evidence: Official documentation; web search evidence.
- **[R10] — Sales Tax General Order — Tier-1 Retailers: Integration with FBR POS System.** Version/scope: Pakistan FBR POS; index includes STGO 01/2024. Date: 2024 order listed; index undated. Evidence: Official documentation; web search evidence.

### Accounting standards bodies

- **[T01] — IFRS 15 Revenue from Contracts with Customers.** Version/scope: IFRS Foundation current standard overview. Date: Issued 2014-05; effective 2018-01-01; overview includes 2024 consequential amendments. Evidence: Official documentation; web search evidence.
- **[T02] — IFRS 16 Leases.** Version/scope: IFRS Foundation current standard overview. Date: Issued 2016-01; effective 2019-01-01; overview includes 2024 consequential amendments. Evidence: Official documentation; web search evidence.
- **[T03] — IAS 2 Inventories.** Version/scope: IFRS Foundation current standard overview. Date: Revised 2003-12; overview includes 2024 consequential amendments. Evidence: Official documentation; web search evidence.
- **[T04] — IAS 16 Property, Plant and Equipment.** Version/scope: IFRS Foundation current standard overview. Date: Revised 2003-12; overview includes 2024 consequential amendments. Evidence: Official documentation; web search evidence.
- **[T05] — IAS 21 The Effects of Changes in Foreign Exchange Rates.** Version/scope: IFRS Foundation current standard overview. Date: Revised 2003-12; Lack of Exchangeability amendment issued 2023-08; overview includes 2024 consequential amendments. Evidence: Official documentation; web search evidence.
- **[T06] — Revenue Recognition: ASU 2014-09 (Topic 606).** Version/scope: FASB completed-project overview; foundational authority. Date: 2014-05-28. Evidence: Official documentation; web search evidence.
- **[T07] — ASU 2016-02: Leases (Topic 842), Section C.** Version/scope: FASB issuance; foundational authority (basis for conclusions). Date: 2016. Evidence: Official documentation; web search evidence.

### Source URLs

These definitions make every source identifier above a direct clickable URL.

[O01]: https://www.odoo.com/documentation/19.0/applications/finance/accounting.html
[O02]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/get_started/cheat_sheet.html
[O03]: https://raw.githubusercontent.com/odoo/odoo/19.0/addons/account/__manifest__.py
[O04]: https://raw.githubusercontent.com/odoo/odoo/19.0/addons/account/models/account_move.py
[O05]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/bank/reconciliation.html
[O06]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/bank/reconciliation_models.html
[O07]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/vendor_bills/deferred_expenses.html
[O08]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/taxes.html
[O09]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/get_started/consolidation.html?highlight=consolidation
[O10]: https://www.odoo.com/documentation/18.0/applications/finance/accounting/vendor_bills/assets.html
[O11]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/reporting/analytic_accounting.html
[O12]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/reporting/data_inalterability.html
[O13]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/get_started/multi_currency.html
[O14]: https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/inventory/inventory_valuation/landed_costs.html
[O15]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/bank/loans.html
[O16]: https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices/payment_terms.html
[O17]: https://www.odoo.com/documentation/19.0/applications/finance/accounting/payments/follow_up.html
[O18]: https://www.odoo.com/documentation/18.0/applications/finance/accounting/customer_invoices/electronic_invoicing.html
[O19]: https://www.odoo.com/documentation/saas-17.2/applications/finance/accounting/vendor_bills/invoice_digitization.html
[O20]: https://www.odoo.com/documentation/19.0/applications/finance.html
[O21]: https://www.odoo.com/page/editions
[D01]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/general-ledger
[D02]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/Default-dimensions
[D03]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/accounts-payable
[D04]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/accounts-payable-invoice-matching
[D05]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-receivable/accounts-receivable
[D06]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-receivable/cm-credit-and-collections-overview
[D07]: https://learn.microsoft.com/en-us/dynamics365/finance/cash-bank-management/advanced-bank-reconciliation-overview
[D08]: https://learn.microsoft.com/en-us/dynamics365/finance/budgeting/budget-control-overview-configuration
[D09]: https://learn.microsoft.com/en-us/dynamics365/finance/budgeting/budget-plan
[D10]: https://learn.microsoft.com/en-us/dynamics365/finance/budgeting/basic-budgeting-overview-configuration
[D11]: https://learn.microsoft.com/en-us/dynamics365/finance/fixed-assets/fixed-assets
[D12]: https://learn.microsoft.com/en-us/dynamics365/finance/fixed-assets/set-up-fixed-assets
[D13]: https://learn.microsoft.com/en-us/dynamics365/finance/asset-leasing/asset-leasing-quick-start
[D14]: https://learn.microsoft.com/en-us/dynamics365/finance/finance-insights/finance-insights-home-page
[D15]: https://learn.microsoft.com/en-us/dynamics365/finance/localizations/global/globalization-services-overview
[D16]: https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/sysadmin/security-architecture
[D17]: https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/sysadmin/set-up-segregation-duties
[D18]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/generating-consolidated-financial-statements
[D19]: https://learn.microsoft.com/en-us/dynamics365/finance/cost-accounting/cost-accounting-home-page
[D20]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/close-general-ledger-at-period-end
[D21]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/financial-period-close-workspace
[D22]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/invoice-capture-overview
[D23]: https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/data-entities/integration-overview
[D24]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/financial-reporting-getting-started
[D25]: https://learn.microsoft.com/en-us/dynamics365/finance/general-ledger/process-allocations
[D26]: https://learn.microsoft.com/en-us/dynamics365/finance/public-sector/general-budget-reservations
[D27]: https://learn.microsoft.com/en-us/dynamics365/finance/public-sector/public-sector-functionality
[D28]: https://learn.microsoft.com/en-us/dynamics365/guidance/business-processes/project-to-profit-recognize-project-revenue
[D29]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-receivable/accounts-receivables-set-up-overview
[D30]: https://learn.microsoft.com/en-us/training/paths/configure-use-general-ledger-dyn365-finance/
[B01]: https://learn.microsoft.com/en-us/dynamics365/business-central/finance
[B02]: https://learn.microsoft.com/en-us/dynamics365/business-central/design-details-costing-methods
[B03]: https://learn.microsoft.com/en-us/dynamics365/business-central/finance-how-defer-revenue-expenses
[B04]: https://learn.microsoft.com/en-us/dynamics365/business-central/finance-reports
[B05]: https://learn.microsoft.com/en-us/dynamics365/business-central/bi
[N01]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_N1379709.html
[N02]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_3831567542.html
[N03]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4333740677.html
[N04]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/bridgehead_160372869361.html
[N05]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/article_161968486146.html
[N06]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_4418080075.html
[N07]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4026576646.html
[N08]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1492389.html
[N09]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1486610.html
[N10]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_N2126441.html
[N11]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1795438.html
[N12]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1455781.html
[N13]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N1452509.html
[N14]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/bridgehead_N702056.html
[F01]: https://docs.oracle.com/en/cloud/saas/financials/25d/facsf/overview-of-oracle-financials-cloud.html
[F02]: https://docs.oracle.com/en/cloud/saas/financials/25d/faugl/index.html
[F03]: https://docs.oracle.com/en/cloud/saas/financials/25d/fausl/post-subledger-transactions-to-the-general-ledger.html
[F04]: https://docs.oracle.com/en/cloud/saas/financials/25d/faiac/overview-of-subledger-journal-entry.html
[F05]: https://docs.oracle.com/en/cloud/saas/financials/25d/faalm/overview-of-asset-leases.html
[P01]: https://learning.sap.com/courses/outlining-cost-management-and-profitability-analysis/discussing-the-concept-of-the-universal-journal_f62cf151-5562-44f5-8ff6-df16fb232e94
[P02]: https://learning.sap.com/courses/customizing-core-settings-in-financial-accounting-in-sap-s4hana/common-practices-for-implementing-sap-s-4hana
[P03]: https://learning.sap.com/courses/customizing-core-settings-in-financial-accounting-in-sap-s4hana/maintaining-general-ledger-g-l-accounts
[P04]: https://learning.sap.com/courses/configuring-additional-settings-in-financial-accounting-in-sap-s-4hana/executing-the-dunning-program
[P05]: https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/67e323b7117e4c91869c258933f47182/11a9445269598544e10000000a44538d.html
[P06]: https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/4ebf1502064b406c964b0911adfb3f01/3813c5d3256046bf9a7348607a72761b.html
[P07]: https://help.sap.com/docs/SAP_S4HANA_CLOUD/90c07e91c7a64f328be3fd6b48955b13/aca17cbbacb74b90b9712969fb384af1.html
[P08]: https://help.sap.com/docs/SAP_S4HANA_CLOUD/3e5fcf2c768746049b5627bd5a42f720/a85f95b703c244fb97ad91d295ea52b9.html
[P09]: https://help.sap.com/docs/SAP_S4HANA_CLOUD/e5ec5859d8e54df98492d80564a734c0/d02a1260556f4f34884996b77b8237df.html
[A01]: https://www.acumatica.com/cloud-erp-software/financial-management/general-ledger/
[A02]: https://www.acumatica.com/cloud-erp-software/financial-management/accounts-payable/
[A03]: https://www.acumatica.com/cloud-erp-software/financial-management/accounts-receivable/
[A04]: https://www.acumatica.com/cloud-erp-software/financial-management/cash-management/
[A05]: https://www.acumatica.com/cloud-erp-software/financial-management/tax-management/
[A06]: https://www.acumatica.com/cloud-erp-software/financial-management/inter-company-accounting/
[A07]: https://www.acumatica.com/cloud-erp-software/financial-management/fixed-assets/
[A08]: https://beacon.acumatica.com/r/Currency-Management-Guide/Overview-of-Currency-Management-Processes?contentId=w_fqVot3fGCVutXJzUX_iA
[A09]: https://www.acumatica.com/cloud-erp-software/product-editions/
[A10]: https://www.acumatica.com/erp-solutions-by-roles/erp-for-finance-lead/
[E01]: https://docs.frappe.io/erpnext/accounting-introduction
[E02]: https://docs.frappe.io/erpnext/general-ledger
[E03]: https://docs.frappe.io/erpnext/accounting-dimensions
[E04]: https://docs.frappe.io/erpnext/journal-entry
[E05]: https://docs.frappe.io/erpnext/payment-entry
[E06]: https://docs.frappe.io/erpnext/payment-request
[E07]: https://docs.frappe.io/erpnext/tax-withholding-category
[E08]: https://docs.frappe.io/erpnext/tax-category
[E09]: https://docs.frappe.io/erpnext/asset-depreciation
[E10]: https://docs.frappe.io/erpnext/asset-depreciation-problems
[E11]: https://docs.frappe.io/erpnext/exchange-rate-revaluation
[E12]: https://docs.frappe.io/erpnext/currency-exchange
[E13]: https://docs.frappe.io/erpnext/budget
[E14]: https://docs.frappe.io/erpnext/budget-revision
[E15]: https://docs.frappe.io/erpnext/accounting-reports
[E16]: https://docs.frappe.io/erpnext/bank-reconciliation
[E17]: https://docs.frappe.io/erpnext/banking-in-erpnext
[E18]: https://docs.frappe.io/erpnext/deferred-revenue
[E19]: https://docs.frappe.io/erpnext/deferred-accounting
[E20]: https://docs.frappe.io/erpnext/period-closing-voucher
[E21]: https://docs.frappe.io/erpnext/opening-and-closing
[E22]: https://docs.frappe.io/erpnext/asset-value-adjustment
[E23]: https://docs.frappe.io/erpnext/immutable-ledger-in-erpnext
[E24]: https://docs.frappe.io/erpnext/stock-value-comparison
[E25]: https://docs.frappe.io/hr/payroll-entry
[E26]: https://docs.frappe.io/hr/payroll-setup
[E27]: https://docs.frappe.io/hr/expense-claim
[E28]: https://docs.frappe.io/hr/employee-advance
[E29]: https://docs.frappe.io/framework/user/en/api/rest
[S01]: https://developer.intacct.com/api/general-ledger/
[S02]: https://developer.intacct.com/api/accounts-payable/
[S03]: https://developer.intacct.com/api/accounts-receivable/
[S04]: https://developer.intacct.com/api/cash-management/
[S05]: https://developer.intacct.com/api/company-console/
[S06]: https://www.sage.com/en-us/sage-business-cloud/intacct/product-capabilities/core-financials/ledger-accounting/
[S07]: https://www.sage.com/en-us/sage-business-cloud/intacct/product-capabilities/extended-capabilities/revenue-recognition/
[S08]: https://www.sage.com/en-us/sage-business-cloud/intacct/product-capabilities/extended-capabilities/financial-planning-budgeting/
[S09]: https://www.intacct.com/ia/docs/en_GB/help_action/Lease_Accounting/about-lease-accounting.htm
[S10]: https://www.intacct.com/ia/docs/en_GB/help_action/Multi-entity/Setup/configure-multi-entity.htm
[S11]: https://www.sage.com/en-au/sage-business-cloud/intacct/core-financials/
[S12]: https://www.sage.com/en-ca/-/media/files/sagedotcom/master/gated-assets/marketing-automation/fy23/ca/ca_sage_intacct_product_brochure.pdf
[R01]: https://www.fbr.gov.pk/faqs/173967/173969
[R02]: https://download1.fbr.gov.pk/Docs/20257301172130815TechnicalDocumentationforDIAPIV1.12.pdf
[R03]: https://www.fbr.gov.pk/list-of-license-interprator/173967/173971
[R04]: https://download1.fbr.gov.pk/Docs/2025621176112478ExtensionDateIntegration.pdf
[R05]: https://www.fbr.gov.pk/withholding-taxes-rate-card/174298/174301
[R06]: https://www.fbr.gov.pk/dg-withholding-taxes/174298/174299
[R07]: https://fbr.gov.pk/Categ/Sales-Tax-Act-1990/301/1000
[R08]: https://fbr.gov.pk/categ/sales-tax-rules-2006/302
[R09]: https://www.srb.gos.pk/srb/acts-rules-amendments/
[R10]: https://fbr.gov.pk/sales-tax-general-order-tier-1/163085/173442
[T01]: https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/
[T02]: https://www.ifrs.org/issued-standards/list-of-standards/ifrs-16-leases/
[T03]: https://www.ifrs.org/issued-standards/list-of-standards/ias-2-inventories/
[T04]: https://www.ifrs.org/issued-standards/list-of-standards/ias-16-property-plant-and-equipment/
[T05]: https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/
[T06]: https://fasb.org/projects/recently-completed-projects/revenue-recognition-summary
[T07]: https://storage.fasb.org/ASU%202016-02_Section%20C.pdf
[D31]: https://learn.microsoft.com/en-us/training/modules/get-started-cost-accounting-dyn365-finance/
[P10]: https://help.sap.com/doc/7c9e0bbbd1664c2581b2038a1c7ae4b3/2508.500/en-US/FSD_CE2508.pdf
[P11]: https://help.sap.com/docs/SAP_S4HANA_ON-PREMISE/ac319d8fa4ea4624b40a58d23e3c4627/e7d3a052c3ad224fe10000000a445394.html
[P12]: https://help.sap.com/docs/SAP_S4HANA_CLOUD/0fa84c9d9c634132b7c4abb9ffdd8f06/5a94c353b677b44ce10000000a174cb4.html
[D32]: https://learn.microsoft.com/en-us/dynamics365/supply-chain/cost-management/prerequisites-standard-costs
[D33]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-payable/positive-pay-overview
[D34]: https://learn.microsoft.com/en-us/dynamics365/finance/accounts-receivable/collections-credit-accounts-receivable
[N15]: https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4508287782.html
[D35]: https://learn.microsoft.com/en-us/dynamics365/finance/localizations/global/global-tax-calcuation-service-faq

