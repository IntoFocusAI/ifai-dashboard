// npm test -- or: node --experimental-strip-types --import ./scripts/register-alias.mjs --import ./scripts/register-ts-extensions.mjs --test scripts/security-disclosure.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  SECURITY_PAGE,
  SECURITY_PATH,
  securityPageStrings,
} from "../app/(canvas)/dashboard/security/security-copy.ts";

/** The client portal says nothing about IntoFocus fees or commercial terms, in any form. */
const COMMERCIAL =
  /\b(fees?|pric(e|es|ed|ing)|retainers?|monthly|per month|charges?|billing|invoices?|subscriptions?|commercial|costs?|contracts?|ROI|paid|payments?|tiers?|plans? and pricing)\b/i;

/** No certification, standard, or control is claimed unless the repo shows it. */
const UNVERIFIED_CONTROLS =
  /\b(SOC ?2|ISO|27001|HIPAA|GDPR|CCPA|PCI|encrypt\w*|certif\w*|complian\w*|guarantee\w*|audited|penetration|pen test)\b/i;

const ROUTE_DIR = "app/(canvas)/dashboard/security";
const SOURCES = [
  `${ROUTE_DIR}/page.tsx`,
  `${ROUTE_DIR}/SecurityThemeRoot.tsx`,
  `${ROUTE_DIR}/security-copy.ts`,
];

test("the security page shows no fee, pricing, retainer, or commercial wording", () => {
  for (const line of securityPageStrings()) {
    assert.doesNotMatch(line, COMMERCIAL, `commercial wording on the page: "${line}"`);
    assert.doesNotMatch(line, /[$€£]/, `currency on the page: "${line}"`);
  }
  for (const file of SOURCES) {
    assert.doesNotMatch(readFileSync(file, "utf8"), COMMERCIAL, `commercial wording in ${file}`);
  }
});

test("the security page claims no certification or control it cannot point to", () => {
  for (const line of securityPageStrings()) {
    assert.doesNotMatch(line, UNVERIFIED_CONTROLS, `unverified control on the page: "${line}"`);
  }
});

test("the security page shows exactly the approved claims, with nothing listed as planned or undecided", () => {
  const byId = Object.fromEntries(SECURITY_PAGE.sections.map((s) => [s.id, s]));
  assert.deepEqual(
    SECURITY_PAGE.sections.map((s) => [s.heading, s.status]),
    [
      ["Who can see your data", "live"],
      ["How your data is protected", "live"],
      ["How we check it", "live"],
    ],
  );
  assert.deepEqual(
    byId["who-can-see"].items.map((i) => i.text),
    [
      "You must log in to see the dashboard.",
      "Each login sees only its own brand's data.",
      "There are three kinds of login: Org User, Org Lead and IntoFocus staff.",
      "Org Leads can add people only to their own organization, and only as Org Users.",
      "A removed login sees no brand data.",
    ],
  );
  assert.deepEqual(
    byId.protection.items.map((i) => i.text),
    [
      "The database itself keeps brands apart, on every client table and view.",
      "Without a login, the database gives out no brand data.",
      "No secret keys ship in the browser bundle.",
      "Your browser receives only your own brand's settings.",
      "No brand's data is built into the shared browser code.",
      "Your password is not stored by IntoFocus.",
      "IntoFocus's internal notes never appear in your evidence views.",
    ],
  );
  assert.deepEqual(
    byId.checks.items.map((i) => i.text),
    [
      "Automated database tests run on every proposed database change.",
      "Every proposed change to the dashboard runs the automated test suite.",
      "Browser tests sign in with test logins for two brands.",
    ],
  );
  assert.equal(byId.planned, undefined, "nothing is listed as planned");
  assert.equal(byId.undecided, undefined, "nothing is listed as not decided");
  for (const section of SECURITY_PAGE.sections) {
    for (const item of section.items) {
      if (item.text.startsWith("IntoFocus's internal notes")) continue;
      assert.ok("detail" in item && item.detail, `every claim but the notes line has a detail: "${item.text}"`);
    }
  }
  assert.doesNotMatch(securityPageStrings().join(" "), /SSO|single sign-on|audit export|data-processing/i);
});

test("the security page names no client brand and no hosting or sign-in vendor", () => {
  const page = securityPageStrings().join(" ");
  assert.doesNotMatch(page, /fender|fmic|ledlenser|supabase|netlify|bank-grade|military-grade/i);
});

test("security copy follows the dashboard copy rules", () => {
  for (const line of securityPageStrings()) {
    assert.doesNotMatch(line, /\u2014/, `em dash in "${line}"`);
    assert.doesNotMatch(line, /!/, `exclamation mark in "${line}"`);
  }
});

test("the user menu links to the security page", () => {
  const menu = readFileSync("components/auth/UserMenuDropdown.tsx", "utf8");
  assert.equal(SECURITY_PATH, "/dashboard/security");
  assert.match(menu, /SECURITY_PATH/);
  assert.match(menu, /<span>Security<\/span>/);
  assert.doesNotMatch(menu, /\btitle=\{?["'`]Security/);
});
