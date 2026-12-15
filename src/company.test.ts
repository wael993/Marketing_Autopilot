import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUnderstanding, decideLesson, decideTask, openLessons } from "./company.ts";
import { connect } from "./db.ts";
import { run } from "./task.ts";

const skip = process.env.POSTGRES_PASSWORD ? false : "no .env.db";
const W = "dummy-writer"; // its own employee, so the real tasks do not change the numbers
const UNDERSTOOD = "No emoji at all in my caption for this dummy post; I will check every line before I submit.";

test("rejects an empty or copied restatement", () => {
  const lesson = { title: "No emoji", doText: "", dontText: "Never put an emoji in a caption", why: "Rivo brand rule" };
  assert.throws(() => checkUnderstanding("ok, understood", lesson));
  assert.throws(() => checkUnderstanding("Never put an emoji in a caption, and this applies to my step.", lesson));
  assert.equal(checkUnderstanding(`  ${UNDERSTOOD}\n`, lesson), UNDERSTOOD);
});

// A dummy task from start to end, through the same commands the agents use. Rolled back, so nothing stays.
test("a dummy task: the hard block, lessons, review and Wael's decision", { skip }, async () => {
  const sql = connect();
  const rollback = new Error("rollback");
  try {
    await assert.rejects(
      sql.begin(async (tx) => {
        await tx`insert into employees (id, name, department, role, agent_file) values (${W}, 'test', 'creation', 'test', '-')`;
        const task = (...args: string[]) => run(tx, args, () => "");
        const number = async (output: Promise<string>) => Number(/\d+/.exec(await output)![0]);
        const stepStatus = async (step: number) => (await tx`select status from task_steps where id = ${step}`)[0].status;
        const progress = async (lesson: number, employee = W) =>
          (await tx`select state, repeats from lesson_progress where lesson_id = ${lesson} and employee_id = ${employee}`)[0];
        const passStep = async (step: number) => {
          await task("start", String(step));
          await task("submit", String(step), "caption");
          await task("review", String(step), "pass");
        };

        const id = await number(task("new", "Dummy task", "--brief", "Test the engine", "--due", "2026-12-31"));
        await assert.rejects(task("new", "Bad date", "--due", "2026-02-30"));
        const plan = JSON.stringify([
          { employee: W, instruction: "Write a caption" },
          { employee: "reviewer", instruction: "Check the caption", after: 1 },
        ]);
        const [write, check] = (await task("plan", String(id), plan)).match(/\d+/g)!.map(Number);
        await assert.rejects(task("plan", String(id), JSON.stringify([{ employee: "nobody", instruction: "x" }])), /Unknown employee/);

        // Order and the review rules.
        await assert.rejects(task("start", String(check)), /waits for step/);
        assert.match(await task("start", String(write)), /No lessons to confirm/);
        await task("submit", String(write), "Caption with an emoji");
        await assert.rejects(task("review", String(write), "fail"), /Log the mistakes/);
        const mistake = await number(task("mistake", String(write), "--by", "reviewer", "--tags", W, "--desc", "Emoji in the caption"));
        await task("review", String(write), "fail");

        // The mistake becomes a lesson: the next start is blocked until it is understood.
        const lesson = await number(task("lesson", "new", "--mistake", String(mistake), "--title", "No emoji",
          "--dont", "Never put an emoji in a caption", "--why", "Rivo brand rule", "--by", "learning"));
        assert.match(await task("start", String(write)), /BLOCKED until you confirm 1 lesson/);
        assert.equal(await stepStatus(write), "blocked");
        await assert.rejects(task("submit", String(write), "Caption"), /blocked/);
        await assert.rejects(task("ack", String(write), String(lesson), "understood"), /own words/);
        assert.match(await task("ack", String(write), String(lesson), UNDERSTOOD), /No lessons left/);
        assert.equal(await stepStatus(write), "started");
        await assert.rejects(task("ack", String(write), String(lesson), UNDERSTOOD), /already understood/);
        await task("submit", String(write), "Caption without emoji");
        assert.match(await task("applied", String(lesson), String(write)), /applied/);
        await task("review", String(write), "pass");
        assert.equal((await progress(lesson)).state, "applied");

        // A minor change is not re-read; verified after 3 clean steps in a row.
        await task("lesson", "change", String(lesson), "minor", "--why", "Rivo brand rule, see config/brand.md");
        assert.equal((await openLessons(tx, W)).length, 0);
        const more = (await task("plan", String(id), JSON.stringify([1, 2, 3].map(() => ({ employee: W, instruction: "Another caption" })))))
          .match(/\d+/g)!.map(Number);
        await passStep(more[0]);
        await passStep(more[1]);
        assert.equal((await progress(lesson)).state, "verified");

        // The mistake comes back: the lesson starts again and the repeat is counted.
        await task("mistake", String(more[1]), "--by", "wael", "--tags", W, "--desc", "Emoji again", "--lesson", String(lesson));
        assert.deepEqual({ ...(await progress(lesson)) }, { state: "new", repeats: 1 });
        assert.match(await task("start", String(more[2])), /BLOCKED/);
        await task("ack", String(more[2]), String(lesson), UNDERSTOOD);
        // A material change is a new version: read and confirmed again.
        await task("lesson", "change", String(lesson), "material", "--dont", "No emoji and no hashtags in a caption");
        await assert.rejects(task("submit", String(more[2]), "Caption"), /New lessons arrived/);
        assert.match(await task("start", String(more[2])), /Lesson \d+ v2/);
        await task("ack", String(more[2]), String(lesson), UNDERSTOOD);
        await task("submit", String(more[2]), "Caption");
        await task("review", String(more[2]), "pass");

        // A company lesson applies to everyone, but only after Wael approves it.
        const rule = await number(task("lesson", "new", "--company", "--title", "Phone number", "--do", "Write 0983231500 without spaces",
          "--why", "With spaces it reads backwards in Arabic", "--by", "learning"));
        assert.equal((await openLessons(tx, "reviewer")).length, 0);
        await decideLesson(tx, rule, "approve");
        assert.match(await task("start", String(check)), /\(company\): Phone number/);
        await task("ack", String(check), String(rule), "The reviewer checks the WhatsApp number is written in one piece in this caption.");
        await run(tx, ["submit", String(check), "-"], () => "Checked\nline 2");
        assert.equal((await tx`select output from task_steps where id = ${check}`)[0].output, "Checked\nline 2");

        // The report waits for every step; Wael's changes count as a round.
        await assert.rejects(task("report", String(id), "Done"), /did not pass/);
        await task("review", String(check), "pass");
        await task("retro", String(id), W, "--hard", "Nothing", "--wrong", "Emoji", "--suggest", "A checklist");
        await assert.rejects(task("retro", String(id), W, "--hard", "two\nlines"), /one line/);
        await task("report", String(id), "All steps passed");
        await decideTask(tx, id, "changes", "Shorter caption");
        await task("report", String(id), "Shorter now");
        await decideTask(tx, id, "approve", "");
        assert.match(await task("show", String(id)), /Task \d+ «Dummy task» · done .*changes 1x[\s\S]*Retro dummy-writer/);

        const [writer] = await tx`select * from performance where employee_id = ${W}`;
        assert.deepEqual(
          { first: writer.first_pass_pct, fails: writer.fails_per_step, repeated: writer.repeated_mistakes, verified: writer.lessons_verified, open: writer.lessons_open },
          { first: 0, fails: 0.3, repeated: 1, verified: 0, open: 2 },
        );
        throw rollback;
      }),
      rollback,
    );
  } finally {
    await sql.end();
  }
});
