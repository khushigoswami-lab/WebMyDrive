# WebMyDrive — Zoho Flow Architecture & Specification

> **Living Document Rule:** Whenever any code affecting Zoho Payments, Zoho Mandates, Zoho Creator, Sales Entries, or Zoho Books is modified, **update this document in the same commit/change** (including the Changelog at the bottom).

---

## 1. Overview & Connected Zoho Services

WebMyDrive does not use Zoho Flow (the automation product). All Zoho integrations run directly from the PHP backend and React frontend:

| Component | Service / Controller | Purpose | Config Flag (`backend/config/env.php`) |
|---|---|---|---|
| **Zoho Payments India** | `ZohoPaymentService.php`, `PaymentController.php` | Checkout payment sessions, JS widget, HMAC-SHA256 webhook | `ZOHO_PAYMENTS_API_KEY`, `ZOHO_PAYMENTS_ACCOUNT_ID`, `ZOHO_PAYMENTS_WEBHOOK_SECRET` |
| **Zoho Mandates** | `ZohoMandateService.php`, `UserController.php`, `InternalController.php`, `process-renewals.php` | Auto-renewal mandate authorization & recurring charges | `ZOHO_OAUTH_*` (`ZohoPay.mandates.ALL`) |
| **Zoho Creator** | `ZohoCreatorService.php`, `SalesEntryService.php` | Creates `Companies` → `Customers` → `Sales_Entries` in `technodocsolutions/business-operations` | `ZOHO_CREATOR_SYNC_ENABLED` (default `false`) |
| **Zoho Books** | `ZohoBooksService.php` | Finds/creates customer contact, creates GST invoice (`INV-26-27-*`), fetches PDF, emails customer | `ZOHO_BOOKS_SYNC_ENABLED` (default `false`) |
| **Shared Flow Helpers** | `ZohoFlowHelper.php` | Title Case customer naming, GSTIN validation, discount % normalization | Loaded in `public/index.php`, `process-renewals.php`, and Zoho services |
| **Legacy Zoho Billing** | `config/zoho_webhook.php` | Standalone legacy webhook receiver for `zoho_subscriptions` | Separate DB `wmdadmin_ZohoWebHook` |

---

## 2. Implemented Zoho Flow Specification (Strict Sequence & Rules)

Every paid checkout (and admin retry / preview / resend) follows this deterministic sequence so Zoho Creator and Zoho Books stay aligned without duplicate or ambiguous records:

```
Payment Succeeded (Webhook / Fallback)
   │
   ▼
0. Shared Preparation (PaymentController / AdminController)
   - Resolve & normalize customer name to Title Case (e.g., "Khushi Goswami", "Amit Saha")
   - Allocate next unified INV-26-27-XXXXXX number via ZohoBooksService::allocateNextInvNumber()
     (scans Zoho Books, Zoho Creator Sales_Entries, local `invoices`, and local `SalesEntry`)
   │
   ▼
1. Zoho Creator: Companies (ZohoCreatorService)
   - Company_Name = Title Case customer name (e.g., "Khushi Goswami"), Email, Is_Customer = true
   - If a valid 15-character GSTIN is provided → write `PAN` (10-char PAN extracted from chars 3..12 of GSTIN) on Companies
   - If no GST number is provided → omit `PAN` on Companies
   │
   ▼
2. Zoho Creator: Customers (ZohoCreatorService)
   - Pre-resolves Zoho Books `contact_id` via `ZohoBooksService::ensureContact()` so `Zoho_Books_Customer_ID` is available immediately
   - Linked to `Company` ($companyId), `Is_Active` = true
   - Writes `Zoho_Books_Customer_ID` and `Billing_Address` when available
   - If valid GSTIN present → `Registration_Type = 'Regular'`, `GSTIN = <valid GSTIN>`
   - If no GST number → `Registration_Type = 'Unregistered'`, `GSTIN` omitted
   │
   ▼
3. Zoho Creator: Sales_Entries & Lines Subform (ZohoCreatorService + SalesEntryService)
   - Uses the unified `Invoice_No` (`INV-26-27-XXXXXX`)
   - Writes `Total_Amount` (ex-GST), `Total_Tax`, `Grand_Total`, and `Lines` subform row (`Sales_Lines`: `Description`, `Unit = 'Licenses'`, `Quantity = 1`, `Rate`, `Discount_Percent`, `Tax_Rate = '18%'`, `Amount`, `Tax_Amount`, `Line_Total`)
   - Persists local `SalesEntry` row (including `creatorCompanyId`, `creatorCustomerId`, `booksCustomerId`, `gstNumber`, `discountPercent`)
   │
   ▼
4. Zoho Books: Contact & Invoice (ZohoBooksService)
   - **Strict Gate:** Checkout/admin invoice creation is blocked unless `SalesEntry` succeeded (`status != CREATOR_FAILED`), has a valid `INV-26-27-*` number, and (when Creator sync is enabled) has a real Creator record ID
   - Customer contact `contact_name` uses the exact same Title Case name (e.g., "Khushi Goswami", "Amit Saha")
   - Updates existing contact's `contact_name`, `company_name`, or missing `gst_no` (`gst_treatment = 'business_gst'`)
   - Resolves Zoho Books catalog `item_id` (normalizing hyphens vs en-dashes) so HSN/SAC is attached
   - Invoice uses the exact same `invoice_number` (`INV-26-27-XXXXXX`) with `ignore_auto_number_generation = true`
   - Discount is applied in the Invoice Discount column only:
       * `discount_type = 'item_level'`, `is_discount_before_tax = true`
       * Plan line item carries `discount` (e.g., `'20%'` or flat amount if non-percentage)
       * Never adds a separate negative `"Discount"` line item
   │
   ▼
5. Back-Link (SalesEntryService::linkBooksInvoice)
   - Stores `booksInvoiceId` and final `invoiceNumber` in local `SalesEntry` (status = `INVOICED`)
   - Patches `Zoho_Books_Invoice_ID` (and `Invoice_No` if Books collision bumped it) on Creator `Sales_Entries`
```

---

## 3. Confirmed Zoho Field & Setting Mappings

| System / Form | Field / Setting | Value / Behaviour |
|---|---|---|
| **Zoho Creator `Companies`** | `Company_Name`, `Email`, `Is_Customer`, `PAN` | `Company_Name` uses Title Case customer name; 10-char `PAN` (extracted from GSTIN) written only when a valid 15-char GSTIN exists |
| **Zoho Creator `Customers`** | `Company`, `State`, `Registration_Type`, `GSTIN`, `Billing_Address`, `Zoho_Books_Customer_ID`, `Is_Active` | `Registration_Type` = `'Regular'` when GST present (`GSTIN` written); `'Unregistered'` otherwise (`GSTIN` omitted); includes `State`, `Billing_Address`, and pre-resolved `Zoho_Books_Customer_ID` |
| **Zoho Creator `Sales_Entries` + `Lines` (`Sales_Lines`)** | `Invoice_Date`, `Invoice_No`, `Customer_GSTIN`, `Company`, `Status`, `Payment_Status`, `Total_Amount`, `Total_Tax`, `Grand_Total`, `Zoho_Books_Invoice_ID`, `Client_PO_No`, `Lines[].Discount_Percent`, `Lines[].Rate`, `Lines[].Tax_Rate` | Verified via `meta.form.READ`: `Discount_Percent` lives inside the `Lines` subform (`Sales_Lines`), not on the top-level `Sales_Entries` header |
| **Zoho Books `/contacts`** | `contact_name`, `company_name`, `email`, `phone`, `gst_no`, `gst_treatment` | `contact_name` always Title Case (`Khushi Goswami`, `Amit Saha`); `gst_treatment = 'business_gst'` when GSTIN present |
| **Zoho Books `/invoices`** | `invoice_number`, `ignore_auto_number_generation`, `discount_type`, `is_discount_before_tax`, `line_items[0].discount` | `discount_type = 'item_level'`, `is_discount_before_tax = true`; discount placed in line-item column only |

---

## 4. Operational Notes

* **Test Checkout Bypass (`PaymentController::createSession`):** Controlled by `ZOHO_BYPASS` env var (defaults to `false`; must remain `false` in production).
* **Sync Flags (`backend/config/env.php` / live `.env`):** `ZOHO_CREATOR_SYNC_ENABLED` and `ZOHO_BOOKS_SYNC_ENABLED` default to `false` locally and are both `true` on `webmydrive.com`.
* **Zoho Books Invoice Emails (`ZOHO_BOOKS_EMAIL_ENABLED`):** Defaults to **`false`** — Zoho Books invoices are created and marked as `sent` (`POST /invoices/{id}/status/sent`) **without emailing customers**. Customers download their PDF directly inside their WebMyDrive portal (`GET /api/invoices/my` → `GET /api/invoices/download/:id`, which streams and caches the PDF from Zoho Books).

---

## 5. Changelog

| Date | Change Summary | Files Updated |
|---|---|---|
| 2026-11-19 | Initial creation of Zoho Flow living documentation, as-is audit, and target rules specification | `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Unified `INV-26-27-XXXXXX` series across Creator & Books; normalized customer names to Title Case (`Khushi Goswami`, `Amit Saha`); wrote `GSTIN` on `Companies` when present and `Registration_Type = 'Regular'` on `Customers` (omitting `GSTIN` when unregistered); added `Discount_Percent` to `Sales_Entries`; moved Zoho Books invoice discount to item-level Discount column only (removed negative Discount line item); added Books→Creator back-linking | `backend/helpers/ZohoFlowHelper.php`, `backend/services/ZohoCreatorService.php`, `backend/services/ZohoBooksService.php`, `backend/services/SalesEntryService.php`, `backend/controllers/PaymentController.php`, `backend/controllers/AdminController.php`, `backend/public/index.php`, `backend/cron/process-renewals.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Remediated 2026-11-18 Zoho Books invoices (`INV-26-27-000302` to `000308`): formatted contacts (`Ajaykumar Patel`, `Wealthone Financials`) and moved discounts on `000303`, `000306`, `000307`, `000308` into the line-item Discount column (`40%`, `99.97%`, `20%`) | Live Zoho Books (`INV-26-27-000302`–`000308`), `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Enforced strict Sales Entry + `INV-*` invoice number gate before creating/previewing/resending Zoho Books invoices (including 1-click renewals); added catalog `item_id` resolution (hyphen/en-dash normalization), populated `invoice_id` in `previewInvoice`, synced live `ZOHO_BYPASS` & renewal handlers, and deployed backend to `webmydrive.com` (`public_html/backend/`) | `backend/services/ZohoBooksService.php`, `backend/services/ZohoCreatorService.php`, `backend/controllers/PaymentController.php`, `backend/controllers/AdminController.php`, `backend/controllers/InternalController.php`, `backend/cron/process-renewals.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Closed remaining Creator gaps observed in `All Companies` / `All Customers` / `Sales_Entries` reports: write 10-char `PAN` on `Companies`, pre-resolve Zoho Books `contact_id` (`ensureContact` with GSTIN lookup) to populate `Zoho_Books_Customer_ID` & `Billing_Address` on `Customers`, and deploy updated backend | `backend/helpers/ZohoFlowHelper.php`, `backend/services/ZohoCreatorService.php`, `backend/services/ZohoBooksService.php`, `backend/services/SalesEntryService.php`, `backend/controllers/PaymentController.php`, `backend/controllers/AdminController.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Verified Creator schemas via `meta.form.READ`: moved `Discount_Percent` into `Sales_Entries.Lines` (`Sales_Lines` subform) with `Rate`/`Tax_Rate`/`Amount`/`Tax_Amount`/`Line_Total`, added `Customers.State`, and deployed to `webmydrive.com` | `backend/services/ZohoCreatorService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Updated live `ZOHO_CREATOR_REFRESH_TOKEN` with `report.READ`/`UPDATE`/`DELETE` scopes; remediated all 6 `18-Nov-2026` Zoho Creator `Sales_Entries_Report` rows (`INV-26-27-000302`–`000306`, `000308` + `Lines` + `Zoho_Books_Invoice_ID`), linked `All_Customers` `Zoho_Books_Customer_ID`, renamed `Ajaykumar Patel` & `Wealthone Financials`, deleted duplicate `18-Nov-2026` `Wealthone` & `WebMyDrive User` rows; fixed `ZOHO_CREATOR_SALES_REPORT` (`Sales_Entries_Report`), added `Items_Master_Report` item resolution, and deployed | Live Zoho Creator, `public_html/backend/.env`, `backend/config/env.php`, `backend/helpers/ZohoFlowHelper.php`, `backend/services/ZohoCreatorService.php`, `backend/services/ZohoBooksService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Deleted orphaned `INV-26-27-000001` (`Test User`, 14-Oct-2026) and updated `INV-26-27-000002` → `INV-26-27-000307` (`Test Viral`); aligned `INV-26-27-000304`/`000305` → `Test User` and `INV-26-27-000307` → `Test Viral` across both Zoho Books and Zoho Creator | Live Zoho Books (`000304`, `000305`, `000307`), Live Zoho Creator (`Sales_Entries_Report`, `All_Customers`, `All_Companies`), `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Disabled Zoho Books invoice emails (`ZOHO_BOOKS_EMAIL_ENABLED=false` default); invoices now mark as `sent` via `status/sent` without triggering `POST /invoices/{id}/email`, and deployed to `webmydrive.com` | `backend/config/env.php`, `backend/services/ZohoBooksService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Ensured 1-click renewals (`handleRenewalPaymentSucceeded`) also store the Zoho Books `invoiceNumber` in local `invoices` so every invoice is downloadable in the user's WebMyDrive portal | `backend/controllers/PaymentController.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Deleted `Test User` invoices (`000304`, `000305`) and renumbered `000306`–`000308` → `000304`–`000306` across Zoho Books, Zoho Creator, and production MySQL; reset Zoho Books Default autonumber `next_number` to `000307`; fixed `ZohoBooksService` to pass `?ignore_auto_number_generation=true` in query string | Live Zoho Books, Live Zoho Creator, Production MySQL (`invoices`, `SalesEntry`), `backend/services/ZohoBooksService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Removed `Test Viral` completely from Zoho Books (invoice `000305` & contact) and Zoho Creator (`Sales_Entries_Report`, `All_Customers`, `All_Companies`); shifted `Aditi Samarth` from `000306` → `000305` in both Books & Creator to preserve continuous series (`000302`–`000305`); reset Zoho Books Default autonumber `next_number` to `000306`; added `DELETE` method support in `ZohoCreatorService::call()` | Live Zoho Books, Live Zoho Creator, `backend/services/ZohoCreatorService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-19 | Fixed Wealthone Financials `INV-26-27-000303`: re-aligned from generic ₹10,620 Enterprise Cloud Storage to actual CRM Sales Order `SO-26-27-000277` and Quote `QT/26-27/000366-V1` (`Email Migration` for `Vhorairfan78@gmail.com`, ₹1,000 + 18% GST = ₹1,180); linked to real contact `WEALTHONE FINANCIALS - 24AABFW1808M1Z4` (`2098623000010788008`) and deleted duplicate unlinked contact | Live Zoho Books (`INV-26-27-000303`, contacts), Live Zoho Creator (`Sales_Entries_Report`, `All_Customers`), `docs/ZOHO_FLOW.md` |
| 2026-11-20 | Cleanly separated Wealthone Financials Email Migration (`INV-26-27-000303`, ₹1,180.00, untouched in Books/Creator) from their Cloud Storage Enterprise yearly plan purchase: created separate Zoho Books Tax Invoice `INV-26-27-000308` (Books ID `2098623000010962004`, ₹10,620.00, Order `WMD-0038`, 40% discount) and aligned local portal invoices so both records and PDFs are independently accessible | Live Zoho Books (`INV-26-27-000308`), Production MySQL (`invoices`), `backend/controllers/AdminController.php`, `backend/public/index.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-20 | Created Zoho Creator `Sales_Entry` for `INV-26-27-000308` (Wealthone Enterprise Plan, ₹10,620): regenerated `ZOHO_CREATOR_REFRESH_TOKEN` with `report.READ/UPDATE/DELETE` scopes, looked up existing Company ID `260449000001587002` and Customer ID `260449000001587004`, created Creator record `260449000001630006`, linked DB `SalesEntry` ID 24 (status `INVOICED`), cleared stale `Client_PO_No` on `INV-26-27-000303` Creator row; also recreated `INV-26-27-000303` in Zoho Books (Books ID `2098623000010970001`) and Creator (record `260449000001635002`) with matching DB invoice ID 18 (`orderId=NULL`), and stored deletion audit trail in `AuditLog` ID 1606; removed debug fields from `fixWealthoneSeparation` response | Live Zoho Books, Live Zoho Creator, Production MySQL (`invoices`, `SalesEntry`, `AuditLog`), `public_html/backend/.env` (new Creator token), `backend/controllers/AdminController.php`, `backend/services/ZohoCreatorService.php`, `backend/services/SalesEntryService.php`, `docs/ZOHO_FLOW.md` |
| 2026-11-21 | Remediated invoice series gaps and finalized Wealthone invoice: deleted ₹1,180 draft invoice (`INV-26-27-000303`) across Books (`2098623000010970001`), Creator (`260449000001635002`), and DB (`id=18`); resequenced invoices to form contiguous series `000301`–`000305` (`000303: Khushi Goswami`, `000304: Aditi Samarth`, `000305: Wealthone`); updated Wealthone customer and company name to `Wealthone` with Without GST status (`consumer`, cleared GSTIN) across Zoho Books contact & invoice, Zoho Creator `All_Companies` & `Sales_Entries_Report`, and production MySQL (`User`, `invoices`, `SalesEntry`); next sequence is `000306` | Live Zoho Books (`000303`, `000304`, `000305`), Live Zoho Creator, Production MySQL (`invoices`, `SalesEntry`, `User`), `.gitignore`, `docs/ZOHO_FLOW.md` |
| 2026-12-10 | Updated auto-invoice Zoho Books payment recording (`recordInvoicePayment`) to set `payment_mode = 'Zoho Payments'`, resolve `account_id` for `Zoho Payments Clearing` via `/chartofaccounts`, and include both `invoice_number` and user/automation `referenceNumber` in payment `reference_number`; added yearly renewal discount rate line (Basic 10%, Pro 20%, Premium 40%, Enterprise 40%, omitted for Enterprise Plus) in `QuotePublic.tsx` and deployed to `webmydrive.com` | `backend/services/ZohoBooksService.php`, `src/pages/QuotePublic.tsx`, `docs/ZOHO_FLOW.md` |
| 2026-12-10 | Added `Payment ID` to Zoho Books invoice `notes` and passed real `$zohoPaymentId` from `PaymentController`; added `ZohoFlowHelper::defaultYearlyPlanDiscountPercent()` and `resolveInvoiceDiscountFields()` so both Zoho Books invoices and local `invoices` rows created by auto-system flows (`PaymentController`, `InternalController`, `QuotationService`) always record `discountPercent`, `rate`, `discountAmount`, and `notes` (`Payment ID`); replaced em-dashes in `index.html` and `QuotePublic.tsx`; deployed to `webmydrive.com` | `backend/helpers/ZohoFlowHelper.php`, `backend/services/ZohoBooksService.php`, `backend/services/QuotationService.php`, `backend/controllers/PaymentController.php`, `backend/controllers/InternalController.php`, `index.html`, `src/pages/QuotePublic.tsx`, `docs/ZOHO_FLOW.md` |
| 2026-12-10 | Added customer-editable Billing Details on public quotation/payment links (`POST /api/public/quotations/:token/billing-details`, `QuotePublic.tsx`); added daily Zoho Books website sales journal (`ZohoBooksService::postDailyWebsiteSalesJournal` + `backend/cron/post-daily-zoho-journal.php`) to post published `Dr Zoho Payments Sales - Unapplied` / `Cr Zoho Payments Clearing` journals from Zoho Books `/customerpayments` (`payment_mode = Zoho Payments`) with idempotency and payment ID traceability; deployed to `webmydrive.com` | `backend/services/ZohoBooksService.php`, `backend/cron/post-daily-zoho-journal.php`, `backend/controllers/QuotationController.php`, `backend/services/QuotationService.php`, `backend/public/index.php`, `src/pages/QuotePublic.tsx`, `docs/ZOHO_FLOW.md` |
| 2026-12-17 | Added plan storage suffix formatting (`ZohoFlowHelper::formatPlanNameWithStorage`, e.g. `Cloud Storage - Basic - 500GB`, `5TB`, `50TB`, `100TB`) across new purchases, renewals, and quotation invoices while preserving Zoho Books/Creator catalog `item_id` lookup via `stripStorageSuffix`; added manual `activationDate` and `renewalDate` fields per line item in Invoice Gaps quote creation (`InvoiceGapsPanel.tsx`, `quotation_items`, `QuotationService`) | `backend/helpers/ZohoFlowHelper.php`, `backend/services/ZohoBooksService.php`, `backend/services/ZohoCreatorService.php`, `backend/controllers/PaymentController.php`, `backend/services/QuotationService.php`, `frontend/src/components/admin/InvoiceGapsPanel.tsx`, `docs/ZOHO_FLOW.md` |
