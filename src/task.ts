import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import type { ISql } from "postgres";
import * as company from "./company.ts";
import { connect } from "./db.ts";
import { listMedia, UserError } from "./posts.ts";

const MARKETING_DIR = path.resolve(import.meta.dirname, "..", process.env.MARKETING_DIR ?? "../marketing");

// The task engine on the command line: `npm run -s task -- <command> ...`. Each call is one transaction.

const USAGE = `Commands (npm run -s task -- <command> ...):
  list                                   all tasks
  show <task>                            a task with its steps and retro
  posts <task>                           the posts of a batch task, with their text
  standards                              the official rules Wael approved: read them before you work
  post <step> <post> -                   write into a post of your started step; JSON on stdin: {"topic","caption","visual"} or {"media":"videos/x.mp4"}
                                         new text goes to Wael for approval; media only after he approved the text
  new "<title>" [--brief ..] [--expected ..] [--due YYYY-MM-DD] [--by <who>]
  plan <task> '<json>' | -               GM: steps as JSON (- reads stdin): [{"employee":"writer","instruction":"..","expected":"..","after":1}]
  start <step>                           the only way to start a step; shows lessons to confirm
  ack <step> <lesson> "<the rule in your own words + how it applies to this step>"
  submit <step> "<output>" | -           - reads the output from stdin: use it for more than one line (npm on Windows cuts arguments at the first line break)
  mistake <step> --by <who> --tags a,b --desc ".." [--cause ..] [--fix ..] [--severity low|medium|high] [--lesson <id>]
  review <step> pass|fail                reviewer: the verdict on a submitted step; fail needs a mistake logged for this round first
  applied <lesson> <step>                reviewer: the lesson was used in this step's output
  lesson new --title .. --why .. [--do ..] [--dont ..] (--for a,b | --mistake <id> | --company) --by <who>
  lesson change <lesson> material|minor [--title ..] [--do ..] [--dont ..] [--why ..]
  retro <task> <employee> --hard ".." --wrong ".." --suggest ".."   one line each
  report <task> "<report to Wael>" | -  when every step passed; - reads stdin`;

const OPTIONS = {
  brief: { type: "string" }, expected: { type: "string" }, due: { type: "string" }, by: { type: "string" },
  tags: { type: "string" }, desc: { type: "string" }, cause: { type: "string" }, fix: { type: "string" },
  severity: { type: "string" }, lesson: { type: "string" }, title: { type: "string" }, do: { type: "string" },
  dont: { type: "string" }, why: { type: "string" }, for: { type: "string" }, mistake: { type: "string" },
  company: { type: "boolean" }, hard: { type: "string" }, wrong: { type: "string" }, suggest: { type: "string" },
} as const;

function id(value: string | undefined, name: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new UserError(`Give the ${name} number.`);
  return number;
}
const list = (value: string | undefined) => (value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
const optionalId = (value: string | undefined, name: string) => (value === undefined ? undefined : id(value, name));
function required(value: string | undefined, name: string): string {
  if (value === undefined) throw new UserError(`--${name} is missing.`);
  return value;
}

function formatStart(result: Awaited<ReturnType<typeof company.startStep>>): string {
  const { step, task, dependency, lessons } = result;
  const out = [
    `Step ${step.id} (position ${step.position}) of task ${step.taskId} «${task.title}» · ${step.employeeId} · ${step.status}`,
    task.brief && `Task brief: ${task.brief}`,
    task.expectedResult && `Task result: ${task.expectedResult}`,
    task.ceoNote && `Wael asked for changes: ${task.ceoNote}`,
    `Your instruction: ${step.instruction}`,
    step.expectedResult && `Expected: ${step.expectedResult}`,
    dependency && `Output of step ${dependency.id}:\n${dependency.output}`,
    step.rounds > 0 ? `Round ${step.rounds + 1}. Last output:\n${step.output}` : "",
  ];
  if (lessons.length) {
    out.push(`\nBLOCKED until you confirm ${lessons.length} lesson(s). For each one run:`,
      `  npm run -s task -- ack ${step.id} <lesson> "<the rule in your own words + how it applies to this step>"`);
    for (const lesson of lessons) {
      out.push(`- Lesson ${lesson.id} v${lesson.version}${lesson.scope === "company" ? " (company)" : ""}: ${lesson.title}`,
        lesson.doText && `  Do: ${lesson.doText}`, lesson.dontText && `  Don't: ${lesson.dontText}`, `  Why: ${lesson.why}`);
    }
  } else {
    out.push(`\nNo lessons to confirm. Work, then: npm run -s task -- submit ${step.id} "<output>"`);
  }
  return out.filter(Boolean).join("\n");
}

function formatTask(task: Awaited<ReturnType<typeof company.loadTasks>>[number]): string {
  return [
    `Task ${task.id} «${task.title}» · ${task.status}${task.due ? ` · due ${task.due}` : ""}${task.ceoRounds ? ` · Wael asked for changes ${task.ceoRounds}x` : ""}`,
    task.brief && `  Brief: ${task.brief}`,
    task.expectedResult && `  Result: ${task.expectedResult}`,
    task.ceoNote && `  Wael's last note: ${task.ceoNote}`,
    ...task.steps.map((step) =>
      `  ${step.position}. step ${step.id} · ${step.employeeId} · ${step.status} · rounds ${step.rounds}, fails ${step.fails}${step.dependsOn ? ` · after step ${step.dependsOn}` : ""}\n     ${step.instruction}`),
    ...task.retros.map((retro) => `  Retro ${retro.employeeId}: hard: ${retro.hard} | wrong: ${retro.wrong} | suggest: ${retro.suggest}`),
    task.report && `  Report: ${task.report}`,
  ].filter(Boolean).join("\n");
}

export async function run(sql: ISql, argv: string[], stdin = () => readFileSync(0, "utf8")): Promise<string> {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    throw new UserError((error as Error).message);
  }
  const { values: o, positionals: [command, ...args] } = parsed;
  switch (command) {
    case "list": {
      const tasks = await company.loadTasks(sql);
      return tasks.length ? tasks.map(formatTask).join("\n\n") : "No tasks yet.";
    }
    case "show": {
      const [task] = await company.loadTasks(sql, id(args[0], "task"));
      if (!task) throw new UserError(`Task ${args[0]} does not exist.`);
      return formatTask(task);
    }
    case "posts": {
      const posts = await company.loadTaskPosts(sql, id(args[0], "task"));
      if (!posts.length) return "No posts in this task.";
      return posts.map((p) => [`${p.id} · ${p.date} ${p.time} · ${p.format} · ${p.platforms} · ${p.status}${p.topic ? ` · «${p.topic}»` : ""}`,
        p.caption && `  caption: ${p.caption}`, p.visual && `  visual/script: ${p.visual}`, p.media && `  media: ${p.media}`, p.note && `  Wael's note: ${p.note}`]
        .filter(Boolean).join("\n")).join("\n\n");
    }
    case "standards": {
      const standards = await company.loadStandards(sql, true);
      return standards.length ? standards.map((s) => `[${s.area}] ${s.text}`).join("\n") : "No approved standards yet. Follow config/ and the agent file.";
    }
    case "post": {
      if (args[2] !== "-") throw new UserError('Give the fields as JSON on stdin: post <step> <post> -');
      let fields: unknown;
      try {
        fields = JSON.parse(stdin());
      } catch {
        throw new UserError("The post fields are not valid JSON.");
      }
      if (typeof fields !== "object" || fields === null) throw new UserError("The post fields must be a JSON object.");
      const status = await company.writePost(sql, id(args[0], "step"), args[1] ?? "", fields, listMedia(MARKETING_DIR));
      return `Post ${args[1]} saved: ${status}.`;
    }
    case "new":
      return `Task ${await company.createTask(sql, { title: args[0], brief: o.brief, expected: o.expected, due: o.due, by: o.by })} created.`;
    case "plan": {
      const raw = args[1] === "-" ? stdin() : args[1];
      let steps: unknown;
      try {
        steps = JSON.parse(raw ?? "");
      } catch {
        throw new UserError("The plan is not valid JSON.");
      }
      const ids = await company.planTask(sql, id(args[0], "task"), steps);
      return `Saved steps ${ids.join(", ")}.`;
    }
    case "start":
      return formatStart(await company.startStep(sql, id(args[0], "step")));
    case "ack": {
      const left = await company.ackLesson(sql, id(args[0], "step"), id(args[1], "lesson"), args[2] ?? "");
      return left ? `Understood. ${left} lesson(s) left.` : `Understood. No lessons left: the step is started.`;
    }
    case "submit":
      await company.submitStep(sql, id(args[0], "step"), args[1] === "-" ? stdin() : (args[1] ?? ""));
      return `Step ${args[0]} submitted for review.`;
    case "mistake": {
      const mistake = await company.logMistake(sql, {
        step: id(args[0], "step"), by: required(o.by, "by"), tags: list(o.tags), description: o.desc, cause: o.cause,
        fix: o.fix, severity: o.severity, lesson: optionalId(o.lesson, "lesson"),
      });
      return `Mistake ${mistake} logged.`;
    }
    case "review":
      await company.reviewStep(sql, id(args[0], "step"), args[1] ?? "");
      return `Step ${args[0]}: ${args[1]}.`;
    case "applied":
      return `Lesson ${args[0]}: ${await company.markApplied(sql, id(args[0], "lesson"), id(args[1], "step"))}.`;
    case "lesson": {
      const fields = { title: o.title, do: o.do, dont: o.dont, why: o.why };
      if (args[0] === "new") {
        const lesson = await company.createLesson(sql, {
          ...fields, company: o.company, by: required(o.by, "by"), for: list(o.for), mistake: optionalId(o.mistake, "mistake"),
        });
        return `Lesson ${lesson} saved${o.company ? ", waiting for Wael's approval" : ""}.`;
      }
      if (args[0] === "change") return `Lesson ${args[1]} is now version ${await company.changeLesson(sql, id(args[1], "lesson"), args[2] ?? "", fields)}.`;
      throw new UserError("lesson new or lesson change.");
    }
    case "retro":
      await company.addRetro(sql, id(args[0], "task"), args[1] ?? "", { hard: o.hard, wrong: o.wrong, suggest: o.suggest });
      return "Retro saved.";
    case "report":
      await company.reportTask(sql, id(args[0], "task"), args[1] === "-" ? stdin() : (args[1] ?? ""));
      return `Task ${args[0]} is waiting for Wael.`;
    default:
      return USAGE;
  }
}

if (import.meta.main) {
  const sql = connect();
  try {
    console.log(await sql.begin((tx) => run(tx, process.argv.slice(2))));
  } catch (error) {
    if (!(error instanceof UserError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}
