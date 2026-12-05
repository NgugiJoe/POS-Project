# RetailShop — Implementation 15B–15G

This is a source-only overlay for the exact RetailShop.zip supplied in this conversation (with 15A already installed). It preserves the React layouts and replaces demo login/data services with real Django APIs. Keep your database, `.env`, `.venv`, node_modules and existing migration files. No schema migration or new dependency is required. The ZIP contains both frontend and backend changes; install both together. Do not use the application for live trading until all verification below passes and production security is configured.

## 0. Preserve the current project and data

Stop both development servers. In CMD:

```cmd
cd /d C:\Projects\RetailShop
git status
git ls-files frontend backend
```

Ensure `.env`, `.venv`, `node_modules`, generated builds and private backups are not tracked. Review and commit your current working 15A code before extraction. Do not blindly stage secrets. If you have actual business data in PostgreSQL, take a private database backup using pgAdmin's Backup function before installing. Nothing in this patch clears data.

**Browser legacy records**: on each original frontend origin where you entered records (e.g. `http://localhost:5173` and/or `http://127.0.0.1:5173`), open Chrome/Edge DevTools > Console. After reviewing this code, run it manually as the owner; it downloads only our two previous application data keys. It does not delete anything.

```js
(() => {
  const keys = ['retailshop.products.v1', 'retailshop.access.v1'];
  const data = Object.fromEntries(keys.map(key => [key, localStorage.getItem(key)]));
  const blob = new Blob([JSON.stringify({ origin: location.origin, exportedAt: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'RetailShop-legacy-backup.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
})();
```

Open the downloaded JSON privately and verify the records. A null key means no records for that key on that origin. Store it securely outside Git, as it can contain costs and financial data. Do not upload private passwords or the whole database. **Do not merge test transactions with real records or import opening balances plus their full historical movement history.** If genuine browser records exist, stop before operational use and plan a reconciled migration. The patch never reads these keys as live data and never imports them. If they are exclusively demonstration data, after confirming the backup you may remove just `retailshop.products.v1`, `retailshop.access.v1`, and `retailshop.demo-session.v1` (from sessionStorage) on each origin via DevTools Application > Storage. Do this before letting another employee use that browser; otherwise historical demo/private cost data can remain inspectable. Do not clear all storage, particularly pending transaction recovery keys. PostgreSQL demonstration records also require a separate pre-production data review; do not delete them arbitrarily.

## 1. Install the source overlay

Save `RetailShop-15B-15G-integration.zip` in Downloads. In CMD:

```cmd
cd /d C:\Projects\RetailShop
powershell -NoProfile -Command "Expand-Archive -Path '%USERPROFILE%\Downloads\RetailShop-15B-15G-integration.zip' -DestinationPath 'C:\Projects\RetailShop' -Force"
git status
```

The root of the ZIP contains `frontend/`, `backend/`, and this guide. Do not extract into a nested RetailShop directory. Preserve any local changes made after the supplied ZIP by reviewing `git diff` and merging as necessary. The supplied Vite config binds to 127.0.0.1 port 5173 and proxies `/api/` to Django port 8000.

## 2. Run backend checks (PostgreSQL)

```cmd
cd /d C:\Projects\RetailShop\backend
.venv\Scripts\activate.bat
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py migrate --check
python manage.py test apps.core.tests.IntegrationRecoveryTests --verbosity 2
python manage.py test apps.accounts apps.core apps.products apps.inventory apps.sales apps.purchases apps.expenses apps.reports --verbosity 2
```

Expected: no issues, no model changes, no unapplied migrations; four integration recovery tests pass; full count **115 tests** (111 previous + 4 new). The updated existing reporting test additionally checks `itemsSold`. All tests run against a temporary database; no actual shop records should be altered. If any fail, stop and send the failing test name and traceback (without credentials).

## 3. Run frontend checks

```cmd
cd /d C:\Projects\RetailShop\frontend
npm run test:api
npm run test:integration
npm run lint
npm run build
```

Expected: 15 original API tests, 14 service integration regression tests, zero lint errors, successful production build. No npm install is required if your installed dependencies from 15A remain present. If not, use `npm ci` on your Windows computer. The new `test:integration` suite covers pagination, stale session headers, sign-in, service mutations, validation versus uncertain failures, replay using the same UUID and payload, lookup recovery, no automatic stock-adjustment retry, recovery isolation and StrictMode monitoring restart. Its HTTP responses are mocked; the backend tests exercise real Django APIs.

## 4. Start both servers

Terminal 1:

```cmd
cd /d C:\Projects\RetailShop\backend
.venv\Scripts\activate.bat
python manage.py runserver 127.0.0.1:8000
```

Terminal 2:

```cmd
cd /d C:\Projects\RetailShop\frontend
npm run dev
```

Open `http://127.0.0.1:5173/`. Unlike 15A, the actual React login page now uses Django usernames and passwords. The API-check page remains a development diagnostic, not an operational screen. Remove it before production deployment.

## 5. Stage 15B: Authentication, accounts, settings

- Sign out of any old Django session first if the browser opens the dashboard directly. Sign in with your actual Django owner credentials. Incorrect password must show an error and not expose the dashboard. Refresh the page: the real session persists. Network requests `/api/auth/me/` and `/api/settings/` should return 200 when signed in.
- Open Employees. Create a new **test** cashier (e.g. `integration.cashier`) and manager (`integration.manager`) with distinct strong passwords. The password input is shown only when creating an account; owner can reset staff passwords, edit employee details and deactivate/reactivate accounts. Check `/api/employees/` in the authenticated owner browser and confirm IDs match. No password field appears in the API response.
- Change the shop name temporarily to `RetailShop Integration Test` under Settings, save, refresh and confirm the header changes. Restore the intended name after the test. Receipts created later will snapshot the business information at checkout; previous receipt branding does not change.
- Test Change my password in the header for a demonstration account. Sign out and sign in with the new password. Old password must fail. Test deactivation in a separate cashier browser session; after a focus/refresh or session poll, the old account must be signed out. Reactivating it does not revive the old session.
- Sign in as cashier in a separate browser profile (e.g. Edge if the owner uses Chrome). Cashier should see POS only. Directly visit `/reports`, `/employees`, `/products` in that browser: the application redirects to POS. DevTools Network must show no management-list requests from POS; `/api/products/` omits `buyingPrice`. Direct `/api/reports/financial/` should return 403. Manager sees management pages but not owner dashboard/reports/employees/settings. On the same browser origin two tabs share Django cookies; do not use them to simulate independent employee logins. Changing the account in one tab should cause the other to revalidate; backend rejects stale expected employee/role headers.

## 6. Stages 15C–15F: One connected transaction scenario

Use demonstration data only. Select Today's report before this scenario and record its starting figures. Run all steps within the same Nairobi business day, while no other transactions are recorded. Use a unique SKU and supplier name (suffix with your date/time if repeating). The amounts shown in the UI are **shillings**, API values are **cents**. You do not type raw cents into React forms.

| Step | Action in React | Expected outcome |
|---|---|---|
| 15C-1 | Products > Add Product: `Integration Test Sugar`, SKU `INT-SUGAR-01`, category `Test`, unit `Packet`, buying KSh 100, selling KSh 150, opening 10, reorder 2 | Product created; stock 10; opening movement 0→10. Refresh; record persists. |
| 15C-2 | Inventory > Adjust Stock: restocking 2, notes `Integration restock`; then stock correction decrease 2, notes `Integration correction` | Stock 12 then 10. Movement history attributes each adjustment to signed-in employee. |
| 15C-3 | Attempt a damage adjustment of 100 | Rejected; stock remains 10; no failed movement recorded. |
| 15D-1 | POS: search unique SKU, add 2; choose Cash; enter 500; Complete Sale | Receipt total KSh 300; change KSh 200; stock 8; one completed sale and one sale movement of quantity 2. |
| 15D-2 | Owner > Sales History, search receipt number or product; expand receipt | Same receipt, quantity, employee and original business details. Management `/api/sales/<ID>/` records `costTotal: 20000`. Customer `/api/sales/<ID>/receipt/` omits cost. |
| 15E-1 | Purchases > Add Supplier: `Integration Test Supplier`; New Purchase: 4 units of test sugar @ KSh 120, unique invoice reference, initial payment KSh 200 | Total 480; outstanding 280; stock 12; average cost 106.67; selling price stays 150. |
| 15E-2 | Expand purchase, record KSh 280 payment | Fully paid; zero outstanding; stock remains 12. Payment history has two records. Overpayment must be rejected. |
| 15C-4 | Inventory: damage adjustment 1, notes `Integration damage` | Stock 11; recorded stock loss KSh 106.67. |
| 15F-1 | Expenses > Record Expense: Transport, description `Integration test transport`, amount 50, today | Expense appears once. Edit description, leaving amount/date unchanged; refresh and confirm edit. |
| 15F-2 | Reports > Today; Dashboard | Figures match the expected changes below. Change reporting period and ensure results update; seven-day chart uses server data. |

Expected incremental financial figures relative to your baseline (not absolute totals if prior test data exists):

| API/report metric | Change in KSh |
|---|---:|
| Sales revenue | +300.00 |
| Cost of goods sold | +200.00 |
| Gross profit | +100.00 |
| Operating expenses | +50.00 |
| Operating profit | +50.00 |
| Recorded inventory losses | +106.67 |
| Adjusted operating profit | -56.67 |
| Purchases received | +480.00 |
| Supplier payments | +480.00 |
| Supplier outstanding at end | 0.00 |
| Net recorded money movement | -230.00 |

Expect one additional transaction and two units sold. Compare actual API values at `/api/reports/financial/?period=today` and `/api/reports/dashboard/` through Vite, and compare `/api/inventory/summary/`. Values are integer cents. Verify the historical sale's unit cost stays 10000 even after average cost becomes 10667.

Run the independent financial SQL from Implementation 14 for today's date. For inventory reconciliation, use this read-only query in pgAdmin:

```sql
SELECT p.id, p.sku, p.stock_quantity,
       COALESCE(SUM(m.new_stock - m.previous_stock), 0) AS movement_balance,
       p.stock_quantity - COALESCE(SUM(m.new_stock - m.previous_stock), 0) AS difference
FROM products_product p LEFT JOIN inventory_stockmovement m ON m.product_id = p.id
GROUP BY p.id, p.sku, p.stock_quantity ORDER BY p.id;
```

Expected difference 0 for every product. Verify the test SKU specifically has stock 11. For sale/purchase totals and payments, use the existing reconciliation SQL from Implementations 12 and 13. Do not change records using SQL to make a test pass.

## 7. Stage 15D/E/F: Interrupted submission recovery

The new recovery panel persists **only opaque recovery metadata** (employee ID, operation label, UUID and purchase ID if applicable) in localStorage, scoped to the current employee and browser origin. No passwords, original payment references, prices, cart contents or buying costs are persisted. Original request payload is held in memory until success/rejection or identity change. Successful writes invalidate page data. Requests are never automatically resubmitted. A network, protocol or server failure can leave an uncertain write. The panel blocks new writes until resolved.

The 14 frontend regression tests simulate a response lost **after commit** and **before commit**, confirming lookup/retry with the same original UUID, blocking new writes and clearing metadata on confirmed recovery. For an optional local UI check, use a separate demonstration checkout: add one test item, enter payment, switch DevTools Network to Offline immediately before pressing Complete Sale (before polling disables checkout). If the request is attempted, expect an uncertain outcome warning. Switch back Online and click Refresh records to verify the session. Click Check PostgreSQL; if not found and original request remains in memory, click Retry original request. If the original succeeded, retry returns the same receipt; if it had not reached the backend, it completes once. Verify actual sale and stock once. If Offline prevented any submission entirely, no pending key is expected; do not claim recovery tested. Compare quantities against a new baseline; this optional sale is not part of the table in section 6.

After reload, browser restart or account change the original request payload is deliberately not restored; Check PostgreSQL can find a committed record by UUID for the original employee. Do not assume `found: false` proves failure; the request may still be processing. For a non-idempotent operation (stock adjustments, supplier/product creation, settings/employee edits), no replay is offered. An owner must inspect the relevant database records and reconcile before choosing Clear after manual reconciliation. Do not discard a recovery marker merely to unblock POS. Do not clear browser storage while a transaction is uncertain. Markers are local to the origin/device; other devices use their own idempotency keys. If the device is lost, reconcile using server records.

## 8. Stage 15G: Test two independent devices

First use Chrome for owner and Edge (or a separate browser profile) for cashier. Ensure a product adjustment in the owner browser is visible in the cashier's POS after clicking Refresh records or waiting for the catalogue polling (15 seconds). Checkout as cashier; owner should see that sale on refresh, and both devices agree on stock. For simultaneous checkout overselling, the original PostgreSQL concurrency tests remain the authoritative automated check; additionally try two different cashier accounts with a test product containing one unit, both carts prepared before completing. Exactly one sale must succeed. Check the balance and movement records. Both should never succeed.

For a phone on a trusted private Wi-Fi network:

1. In CMD run `ipconfig` and note the computer's Wi-Fi IPv4 address (example `192.168.1.25`, use your actual address).
2. Temporarily add that exact IP to `DJANGO_ALLOWED_HOSTS` in the existing backend `.env`, retaining `localhost,127.0.0.1`. Keep DEBUG development-only. Restart Django on `127.0.0.1:8000`. The Django port does not need to be exposed.
3. Stop Vite and restart with `npm run dev -- --host 0.0.0.0`. Allow inbound TCP 5173 only on the trusted Private network if Windows Firewall requests it. Do not expose the port on a public network or configure router port forwarding.
4. On the phone open `http://YOUR_PC_IP:5173/api/health/`, then `http://YOUR_PC_IP:5173/`. Sign in with a demonstration cashier account. Check layout, touch targets, cart, checkout, receipt and permissions. The proxy forwards the phone's host to Django; requests remain same-origin. Local HTTP is not encrypted; never use real credentials/real trade data over this setup. Production HTTPS is a later stage.
5. After testing restore the normal local-only Vite command and remove the temporary LAN host from the backend allowed hosts if no longer needed.

## 9. What was tested and what remains

Actual checks in the authoring environment: strict TypeScript 5.8.3 type-check of app and configuration with the uploaded project dependency declarations; 15/15 existing API tests; 14/14 integration service tests; 4/4 new Django recovery/session isolation tests and the updated financial report test with the exact Django/DRF Python libraries from the archive on an isolated SQLite database. Django system check and migration-generation check passed on that isolated configuration. These are NOT a repeat of your PostgreSQL concurrency suite or a live Vite build. The uploaded package tree has Windows-specific binaries and npm registry DNS was unavailable here; production Vite build/oxlint and real browser/phone checks are required on Windows. The attempted Chromium smoke test could not navigate because the environment blocked localhost navigation. No claims are made about that browser test passing.

Design limitations: existing small-shop history/filter UI retrieves all history pages, with an explicit 200-page/10,000-record ceiling (error rather than silent partial totals). Financial reports and inventory/purchase summaries use backend aggregates. Add server-side paginated history screens before larger production workloads; no silent first-page totals. Catalogues and dashboard refresh every 15 seconds while visible, all pages refresh on focus, successful local writes, or Refresh records. There is no offline selling, no automatic M-Pesa confirmation, no automatic real legacy data migration, and no production HTTPS/backup configuration in this overlay. The old localStorage keys remain until you review and remove them. These are explicit verification and deployment tasks, not completed production acceptance.

## 10. Commit only after verification

```cmd
cd /d C:\Projects\RetailShop
git status
git diff --stat
```

Review the source changes; ensure `.env`, `.venv`, `node_modules`, `.api-test-build`, `.integration-test-build`, private backups and credentials are excluded. Stage the intended files (including new backend middleware, recovery endpoint and tests); then commit with `git commit -m "Integrate React frontend with Django business APIs and transaction recovery"`. Return the 115-test output, two frontend test outputs, lint/build output and whether the owner/manager/cashier and two-device checks passed. If real browser data exists, discuss migration separately before operational use.
