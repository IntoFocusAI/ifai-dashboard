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

/**
 * No certification, compliance framework, audit, or unverified cipher claim.
 * Transport HTTPS/TLS and managed database encryption at rest are approved for X-29.
 */
const UNVERIFIED_CONTROLS =
  /\b(SOC ?2|ISO|27001|HIPAA|GDPR|CCPA|PCI|AES-\d+|TLS ?1\.\d|certif\w*|complian\w*|guarantee\w*|audited|penetration|pen test)\b/i;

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
    SECURITY_PAGE.sections.map((s) => [s.id, s.heading, s.status]),
    [
      ["access-control", "Access control", "live"],
      ["data-isolation", "Data isolation and architecture", "live"],
      ["verification", "Verification and testing", "live"],
    ],
  );
  assert.deepEqual(
    byId["access-control"].items.map((i) => i.text),
    [
      "Authenticated access required",
      "Role-based access control",
      "Immediate access revocation",
      "Managed authentication",
    ],
  );
  assert.deepEqual(
    byId["data-isolation"].items.map((i) => i.text),
    [
      "Database-enforced tenant isolation",
      "Transport and storage security",
      "Authenticated data delivery and exports",
      "Server-side privilege boundaries",
    ],
  );
  assert.deepEqual(
    byId.verification.items.map((i) => i.text),
    [
      "Automated database isolation tests",
      "Automated application and build checks",
      "Multi-tenant browser testing",
    ],
  );
  assert.equal(byId.planned, undefined, "nothing is listed as planned");
  assert.equal(byId.undecided, undefined, "nothing is listed as not decided");
  for (const section of SECURITY_PAGE.sections) {
    for (const item of section.items) {
      assert.ok("detail" in item && item.detail, `every claim has a detail: "${item.text}"`);
    }
  }
  assert.doesNotMatch(securityPageStrings().join(" "), /SSO|single sign-on|audit export|data-processing/i);
});

test("the security page names no client brand and no hosting or sign-in vendor", () => {
  const page = securityPageStrings().join(" ");
  assert.doesNotMatch(page, /fender|fmic|ledlenser|supabase|netlify|bank-grade|military-grade/i);
});

test("security copy follows the dashboard copy rules", () => {
  const contraction =
    /\b(?:[A-Za-z]+n['’]t|(?:I|you|we|they|it|that|there|here|what|who|let|he|she|where|how|this)['’](?:s|re|ve|ll|d|m)|I['’]m|[A-Za-z]+['’](?:re|ve|ll))\b/i;
  const buzzword = /\b(premium|luxury|best-in-class|delve|seamless|unlock|game-changer)\b/i;
  for (const line of securityPageStrings()) {
    assert.doesNotMatch(line, /\u2014/, `em dash in "${line}"`);
    assert.doesNotMatch(line, /!/, `exclamation mark in "${line}"`);
    assert.doesNotMatch(line, contraction, `contraction in "${line}"`);
    assert.doesNotMatch(line, buzzword, `banned brand-book word in "${line}"`);
  }
});

test("the user menu links to the security page", () => {
  const menu = readFileSync("components/auth/UserMenuDropdown.tsx", "utf8");
  assert.equal(SECURITY_PATH, "/dashboard/security");
  assert.match(menu, /SECURITY_PATH/);
  assert.match(menu, /<span>Security<\/span>/);
  assert.doesNotMatch(menu, /\btitle=\{?["'`]Security/);
});
