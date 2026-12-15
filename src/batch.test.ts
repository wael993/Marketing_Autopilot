import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, estimateCredits, parseSettings, planBatch, prepareBatch, saveSettings, type Settings } from "./batch.ts";
import { writePost } from "./company.ts";
import { changePost, connect } from "./db.ts";
import { run } from "./task.ts";

const skip = process.env.POSTGRES_PASSWORD ? false : "no .env.db";
const withMix = (mix: Partial<Settings["mix"][number]>, extra: Partial<Settings> = {}): Settings =>
  parseSettings({ ...structuredClone(DEFAULT_SETTINGS), mix: Array(7).fill({ image: 0, carousel: 0, reel: 0, story: 0, ...mix }), ...extra });

test("checks the settings and copies one mix to every day", () => {
  assert.throws(() => parseSettings({ ...DEFAULT_SETTINGS, batchDays: 0 }));
  assert.throws(() => parseSettings({ ...DEFAULT_SETTINGS, times: { ...DEFAULT_SETTINGS.times, reel: "25:00" } }));
  assert.throws(() => parseSettings({ ...DEFAULT_SETTINGS, produce: { ...DEFAULT_SETTINGS.produce, story: ["voice"] } }));
  const mix = structuredClone(DEFAULT_SETTINGS.mix);
  mix[0].reel = 2;
  assert.equal(parseSettings({ ...DEFAULT_SETTINGS, mix }).mix[5].reel, 2);
  assert.equal(parseSettings({ ...DEFAULT_SETTINGS, mix, sameEveryDay: false }).mix[5].reel, 0);
});

test("plans the next posting days, skips days off and posts that already exist", () => {
  // 2026-12-18 is a Friday (5): not a posting day here.
  const settings = withMix({ reel: 1, story: 2 }, { days: [0, 1, 2, 3, 4, 6], batchDays: 2 });
  const plan = planBatch(settings, "2026-12-17", [{ date: "2026-12-17", format: "reel" }]);
  assert.deepEqual(plan.days, ["2026-12-17", "2026-12-19"]);
  assert.deepEqual(plan.items.map((i) => `${i.date} ${i.format} ${i.time}`), [
    "2026-12-17 story 10:00", "2026-12-17 story 12:00", "2026-12-19 reel 20:00", "2026-12-19 story 10:00", "2026-12-19 story 12:00",
  ]);
  assert.throws(() => planBatch(withMix({ reel: 3 }, { gapMinutes: 180 }), "2026-12-17", []), /نص الليل/);
  assert.deepEqual(estimateCredits(settings, plan.items), { perBatch: 450, perMonth: Math.round((6 * 450 * 30) / 7) });
  assert.deepEqual(estimateCredits({ ...settings, produce: { ...settings.produce, reel: ["caption"] } }, plan.items), { perBatch: 0, perMonth: 0 });
});

// Rolled back, so nothing stays in the database.
test("a batch makes empty posts and a task; an employee writes the text, media only after Wael approved it", { skip }, async () => {
  const sql = connect();
  const rollback = new Error("rollback");
  try {
    await assert.rejects(
      sql.begin(async (tx) => {
        await saveSettings(tx, { ...withMix({ reel: 1 }), batchDays: 2 });
        const options = { today: "2030-01-01", credits: { remaining: 500 }, create: true };
        const warned = await prepareBatch(tx, options);
        assert.ok("warning" in warned && !("taskId" in warned), "900 characters do not fit in 500");
        const batch = await prepareBatch(tx, { ...options, force: true });
        assert.ok("taskId" in batch && batch.taskId);
        assert.match((await tx`select brief from tasks where id = ${batch.taskId}`)[0].brief, new RegExp(`posts ${batch.taskId}\\.`));
        const posts = await tx`select id, date::text as date, time, status from posts where task_id = ${batch.taskId} order by date`;
        assert.deepEqual(posts.map((p) => `${p.id} ${p.time} ${p.status}`), ["2030-01-02-reel 20:00 todo", "2030-01-03-reel 20:00 todo"]);
        const next = await prepareBatch(tx, { ...options, create: false });
        assert.deepEqual(next.days, ["2030-01-04", "2030-01-05"], "the next batch starts after this one");

        const task = (...args: string[]) => run(tx, args, () => "");
        const [step] = (await task("plan", String(batch.taskId), JSON.stringify([{ employee: "writer", instruction: "Texts" }]))).match(/\d+/g)!.map(Number);
        await assert.rejects(writePost(tx, step, "2030-01-02-reel", { caption: "x" }, []), /start it first/);
        await task("start", String(step));
        await assert.rejects(writePost(tx, step, "2026-12-20", { caption: "x" }, []), /not part of task/);
        assert.equal(await run(tx, ["post", String(step), "2030-01-02-reel", "-"], () => JSON.stringify({ topic: "T", caption: "نص\nسطر تاني" })),
          "Post 2030-01-02-reel saved: text_review.");
        await assert.rejects(writePost(tx, step, "2030-01-02-reel", { media: "videos/a.mp4" }, ["videos/a.mp4"]), /approve the text/);
        await changePost(tx, "2030-01-02-reel", { status: "text_ok" }, []);
        assert.equal(await writePost(tx, step, "2030-01-02-reel", { media: "videos/a.mp4" }, ["videos/a.mp4"]), "review");
        throw rollback;
      }),
      rollback,
    );
  } finally {
    await sql.end();
  }
});
