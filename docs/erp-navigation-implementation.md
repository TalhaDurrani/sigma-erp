# ERP navigation and custom dropdown implementation

Verified on 6 November 2026.

## Delivered

- Shared tenant and platform shells: grouped navigation, expandable sections, persisted compact sidebar, mobile drawer, breadcrumbs and consistent page titles.
- Permission-filtered destinations, pinned pages, recent pages and Ctrl/Cmd+K search. Employee, expense and journal search results have read-only detail drawers.
- Signed company/branch/book switching rechecks membership and related IDs on the server; successful switching reloads the workspace and discards stale client selections.
- Fixed Forest Emerald / Emerald Ivory appearance with Light, Dark and System choices. No theme customization service was introduced.
- Reusable custom dropdowns replace visible native selects across the existing HR, dashboard, accounting, expenses, platform organization and appearance screens.

## Dropdown use

Import `Select` from `@/components/ui/select` and use ordinary `option` / `optgroup` children and standard single-select props. Controlled `value` and `onChange`, uncontrolled `defaultValue`, disabled options, `name`, `required` and form reset are supported. Multiple selection is intentionally excluded.

The visible combobox supports pointer selection, arrows, Home/End, Enter, Escape, Tab and typeahead. Lists with more than eight options expose search. Popups are positioned within the viewport and mounted inside an open dialog when necessary. A hidden native select preserves form values, real change events and required-field validation; it is not a second visible control.

## Server interfaces

- `GET /api/tenant/workspace`: fresh authorized navigation and available workspace context.
- `POST /api/tenant/workspace/context`: validated company, branch and book selection with refreshed signed session.
- `GET /api/tenant/workspace/search`: bounded authorized record search.
- `GET /api/tenant/workspace/records`: scoped read-only record details.

These changes require no new database schema or migration. They consume the existing company, membership and accounting-book foundation. Business documents and financial processing remain owned by their existing modules. Existing operational endpoints were not comprehensively redesigned for company isolation as part of this navigation work; the new workspace search/detail endpoints have their own isolation checks.

## Verification

Passed:

- `npm run lint`
- `.\node_modules\.bin\tsc.cmd --noEmit --pretty false`
- `node tests/erp-navigation.test.cjs`
- Production `npm run build -- --webpack` in isolated `D:\practice\sigma-erp-ui-validation`, keeping the main development build untouched.
- `node tests/erp-navigation-ui.test.cjs` against the isolated production server on port 3112, with `ERP_UI_APP_ROOT` pointing to that snapshot and `ERP_UI_TOOLS` pointing to the external Playwright/axe installation.

Browser acceptance covered current module shells, platform navigation, persisted sidebar/pins, search/detail links, pointer and rapid keyboard dropdown selection, required-field validation without posting a journal, dialog focus, company/book switching, restricted navigation, dark/light appearance and mobile layout. The shared sidebar/topbar/page-heading axe scan reported zero violations; this is not a claim of an accessibility audit of every legacy page.

API acceptance covered forged company/book/branch selections, revoked memberships, role restrictions and company-scoped search/detail access. The final run used only dedicated database `sigma_ui_navigation_1793985032358`. Its temporary master organization registration was removed, and all SuperAdmin records were fingerprint-checked unchanged. Test databases are retained for inspection; no application database was reset.

Screenshots and the shared-shell accessibility result are in `docs/screenshots/navigation/`. Only existing implemented module routes are exposed; navigation does not imply completion of the remaining finance rollout or external integrations.
