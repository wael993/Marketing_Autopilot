import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { buildPrompt, planDays } from "./prompt.ts";

const config = { company: "Rivo manages shops.", brand: "Levantine Arabic.", calendar: "Friday: rest." };

test("rejects an empty or unfilled config file and names it", () => {
  assert.throws(() => buildPrompt({ ...config, company: "   " }, "2026-12-14"), /company\.md/);
  assert.throws(() => buildPrompt({ ...config, brand: "<!-- TODO: fill in -->" }, "2026-12-14"), /brand\.md/);
});

test("includes all config files and the dates", () => {
  const prompt = buildPrompt(config, "2026-12-14");
  for (const text of [...Object.values(config), "2026-12-14 Monday"]) assert.ok(prompt.includes(text));
});

test("plans 28 days with correct weekdays across the new year", () => {
  const days = planDays("2026-12-14");
  assert.equal(days.length, 28);
  assert.equal(days[0], "2026-12-14 Monday");
  assert.equal(days[18], "2027-01-01 Friday");
  assert.equal(days[27], "2027-01-10 Sunday");
});

test("rejects invalid start dates", () => {
  for (const date of ["tomorrow", "2027-02-31", "14.12.2026", ""]) assert.throws(() => planDays(date), /YYYY-MM-DD/);
});

test("the real config files are filled in", async () => {
  const read = (name: string) => readFile(new URL(`../config/${name}.md`, import.meta.url), "utf8");
  buildPrompt({ company: await read("company"), brand: await read("brand"), calendar: await read("calendar") }, "2026-12-14");
});
