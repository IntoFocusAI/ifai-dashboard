// C-05: the Head to head "More rivals (N)" menu stays legible in dark and light themes (Brian Magazu,
// 9 Dec 2026: options were unreadable in dark mode). The menu takes the card, text and hover tokens;
// this reads the token values each theme sets and checks every pair is at least 4.5:1 (WCAG AA).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync("components/v3/live/head-to-head/head-to-head.css", "utf8");
const sdk = readFileSync("lib/canvas-sdk/canvas-sdk.css", "utf8");
const iom = readFileSync("lib/canvas-sdk/iom-theme.css", "utf8");

function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `missing rule ${selector}`);
  return css.slice(at, css.indexOf("}", at));
}

/** The first hex value a block of CSS gives a custom property. */
function token(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,6})\\s*;`).exec(block);
  assert.ok(match, `no hex value for --${name}`);
  return match[1]!;
}

function luminance(hex: string): number {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

test("the menu and its options take the theme tokens, never a transparent background", () => {
  assert.match(rule(".h2h-more"), /background-color: var\(--bg-card\)/);
  assert.match(rule(".h2h-more"), /color: var\(--text-main\)/);
  assert.match(rule(".h2h-more"), /color-scheme: dark/);
  assert.match(rule(".light-theme .h2h-more"), /color-scheme: light/);
  assert.match(rule(".h2h-more option"), /background-color: var\(--bg-card\)/);
  assert.match(rule(".h2h-more option"), /color: var\(--text-main\)/);
  assert.match(css, /\.h2h-more option:hover,\s*\.h2h-more option:focus,\s*\.h2h-more option:checked \{[^}]*background-color: var\(--brand-hover\);[^}]*color: var\(--text-main\)/);
  assert.match(rule(".h2h-more:focus-visible"), /outline: 2px solid var\(--accent\)/);
  assert.doesNotMatch(rule(".h2h-more"), /background: transparent/);
});

test("text on the option and hover backgrounds is at least 4.5:1 in dark and light", () => {
  const darkRoot = sdk.slice(0, sdk.indexOf(".ifai-canvas.light-theme {"));
  const light = iom.slice(iom.indexOf(".ifai-canvas.theme-iom.light-theme {"));
  const dark = {
    text: token(darkRoot, "brand-headline"),
    card: token(darkRoot, "brand-card"),
    hover: token(darkRoot, "brand-hover"),
  };
  const lightTheme = {
    text: token(light, "text-main"),
    card: token(light, "bg-card"),
    hover: token(darkRoot, "platinum-band"), // light --brand-hover is var(--platinum-band)
  };
  assert.match(light, /--brand-hover:\s*var\(--platinum-band\)/);
  for (const [name, t] of Object.entries({ dark, light: lightTheme })) {
    assert.ok(contrast(t.text, t.card) >= 4.5, `${name} option ${contrast(t.text, t.card).toFixed(2)}:1`);
    assert.ok(contrast(t.text, t.hover) >= 4.5, `${name} hover ${contrast(t.text, t.hover).toFixed(2)}:1`);
  }
});
