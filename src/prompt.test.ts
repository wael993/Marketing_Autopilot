import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPrompt } from "./prompt.ts";

test("rejects empty description", () => {
  assert.throws(() => buildPrompt("   "));
});

test("rejects the unfilled template", () => {
  assert.throws(() => buildPrompt("<!-- TODO: replace this -->\n# Company"));
});

test("includes the company description and both languages", () => {
  const prompt = buildPrompt("We build custom ERP integrations.");
  assert.match(prompt, /custom ERP integrations/);
  assert.match(prompt, /German/);
  assert.match(prompt, /English/);
});
