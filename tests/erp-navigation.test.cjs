/* eslint-disable @typescript-eslint/no-require-imports -- Uses the installed TypeScript compiler without another test dependency. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { createRequire } = require("node:module");
function load(file) {
  const filename = path.resolve(file), loaded = { exports: {} }, local = createRequire(filename);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  new Function("require", "module", "exports", compiled)(id => id.startsWith("@/") ? load("src/" + id.slice(2) + ".ts") : local(id), loaded, loaded.exports);
  return loaded.exports;
}
const { NAVIGATION, navigationFor, navigationBreadcrumbs, routeInfo } = load("src/lib/navigation.ts");
const admin = navigationFor({ modules: ["hr", "accounting", "expenses"], role: "Admin", permissions: { "*": true } });
assert.ok(admin.find(n => n.id === "journals"));
assert.ok(!admin.find(n => n.href === "/inventory"), "Unimplemented modules must not be links");
assert.equal(new Set(NAVIGATION.map(n => n.href)).size, NAVIGATION.length, "Every destination needs one canonical registry entry");
const employee = navigationFor({ modules: ["hr"], role: "Employee", permissions: { "hr.employees.view": true } });
assert.ok(employee.find(n => n.id === "people"));
assert.ok(!employee.find(n => n.group === "Finance"));
assert.ok(!employee.find(n => n.group === "Administration"));
const timeOnly = navigationFor({ modules: ["leave"], role: "Employee", permissions: { "hr.leave.view": true, "hr.attendance.view": true } });
assert.ok(timeOnly.some(item => item.href === "/hr/leaves" && !item.parent));
assert.ok(timeOnly.some(item => item.href === "/hr/attendance" && !item.parent));
assert.ok(!timeOnly.some(item => item.href === "/hr/settings" || item.href === "/hr"));
const denied = navigationFor({ modules: ["accounting"], role: "Admin", permissions: { "*": true, "accounting.jobs.manage": false } });
assert.ok(!denied.find(n => n.id === "jobs"));
assert.equal(routeInfo("/accounting/periods").id, "periods");
assert.equal(routeInfo("/accounting-other"), undefined);
assert.equal(navigationBreadcrumbs("/accounting/journals", admin)[1].href, "/accounting");
assert.ok(!navigationFor({ modules: [], role: "Admin", permissions: { "*": true } }).some(n => n.group === "Finance"));
function luminance(hex) { return hex.match(/[a-f\d]{2}/gi).map(n => parseInt(n, 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0); }
function contrast(a, b) { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (high + .05) / (low + .05); }
for (const [foreground, background] of [["#17231B", "#F4F5F0"], ["#59665D", "#FFFFFF"], ["#F1F4F0", "#10251C"], ["#A4B0A7", "#10251C"], ["#FFFFFF", "#176B46"], ["#FFFFFF", "#08734C"]]) assert.ok(contrast(foreground, background) >= 4.5, "Text contrast below AA");
console.log("PASS: module/role filtering, explicit permission denial, canonical routes, breadcrumbs, unavailable destinations and light/dark text contrast.");

const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { Select } = load("src/components/ui/select.tsx");
const markup = renderToStaticMarkup(React.createElement(Select, { disabled: true, required: true, "aria-label": "Currency", value: "GBP", onChange: () => {} }, React.createElement("option", { value: "GBP" }, "Pound sterling")));
assert.match(markup, /role="combobox"/); assert.match(markup, /aria-label="Currency: Pound sterling"/); assert.match(markup, /<button[^>]*disabled/); assert.match(markup, /<select[^>]*required/);
console.log("PASS: custom dropdown SSR semantics, disabled state, required native form control and label/value accessibility.");
