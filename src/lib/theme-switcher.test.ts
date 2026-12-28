import assert from "node:assert/strict";
import test from "node:test";

import {
  THEME_OPTION_VALUES,
  getNextThemeIndex,
  resolveActiveThemeIndex,
} from "./theme-switcher";

test("resolveActiveThemeIndex matches known themes and falls back to system", () => {
  assert.equal(resolveActiveThemeIndex("light"), 0);
  assert.equal(resolveActiveThemeIndex("system"), 1);
  assert.equal(resolveActiveThemeIndex("dark"), 2);
  assert.equal(resolveActiveThemeIndex(undefined), 1);
  assert.equal(resolveActiveThemeIndex("unknown"), 1);
});

test("resolveActiveThemeIndex gates saved themes until mount for hydration safety", () => {
  const serverIndex = resolveActiveThemeIndex(undefined, false);
  assert.equal(serverIndex, 1);

  for (const savedTheme of ["light", "system", "dark", "unknown"]) {
    assert.equal(resolveActiveThemeIndex(savedTheme, false), serverIndex);
  }

  assert.equal(resolveActiveThemeIndex("light", true), 0);
  assert.equal(resolveActiveThemeIndex("system", true), 1);
  assert.equal(resolveActiveThemeIndex("dark", true), 2);
});

test("getNextThemeIndex advances and wraps with ArrowRight and ArrowDown", () => {
  assert.equal(getNextThemeIndex(0, "ArrowRight"), 1);
  assert.equal(getNextThemeIndex(1, "ArrowRight"), 2);
  assert.equal(getNextThemeIndex(2, "ArrowRight"), 0);

  assert.equal(getNextThemeIndex(0, "ArrowDown"), 1);
  assert.equal(getNextThemeIndex(2, "ArrowDown"), 0);
});

test("getNextThemeIndex moves back and wraps with ArrowLeft and ArrowUp", () => {
  assert.equal(getNextThemeIndex(2, "ArrowLeft"), 1);
  assert.equal(getNextThemeIndex(1, "ArrowLeft"), 0);
  assert.equal(getNextThemeIndex(0, "ArrowLeft"), 2);

  assert.equal(getNextThemeIndex(0, "ArrowUp"), 2);
  assert.equal(getNextThemeIndex(1, "ArrowUp"), 0);
});

test("getNextThemeIndex ignores non-arrow keys and handles empty option list", () => {
  assert.equal(getNextThemeIndex(1, " "), null);
  assert.equal(getNextThemeIndex(1, "Enter"), null);
  assert.equal(getNextThemeIndex(1, "Tab"), null);
  assert.equal(getNextThemeIndex(0, "ArrowRight", 0), null);
  assert.deepEqual(THEME_OPTION_VALUES, ["light", "system", "dark"]);
});
