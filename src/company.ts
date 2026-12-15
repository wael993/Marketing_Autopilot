import type { ISql } from "postgres";
import { UserError } from "./posts.ts";

// The task engine. Every rule of the learning system is enforced here, not in the agent instructions:
// a step cannot start working or be submitted while its employee has lessons that are not understood.
// Callers run each function in a transaction (see task.ts and server.ts).

export type StepStatus = "waiting" | "blocked" | "started" | "submitted" | "passed" | "failed";

export interface Step {
  id: number;
  taskId: number;
  employeeId: string;
  position: number;
  instruction: string;
  expectedResult: string;
  dependsOn: number | null;
  status: StepStatus;
  output: string;
  rounds: number;
  fails: number;
}

export interface Task {
  id: number;
  title: string;
  brief: string;
  expectedResult: string;
  createdBy: string;
  due: string | null;
  status: "new" | "planned" | "in_progress" | "awaiting_ceo" | "done" | "cancelled";
  report: string;
  ceoNote: string;
  ceoRounds: number;
}

export interface Lesson {
  id: number;
  scope: "employee" | "company";
  version: number;
  title: string;
  doText: string;
  dontText: string;
  why: string;
  state: string;
}

const MIN_UNDERSTANDING = 40;
const VERIFIED_AFTER = 3; // clean passed steps in a row (decided by Wael)

const stepColumns = (sql: ISql) => sql`
  s.id, s.task_id as "taskId", s.employee_id as "employeeId", s.position, s.instruction, s.expected_result as "expectedResult",
  s.depends_on as "dependsOn", s.status, s.output, s.rounds, s.fails`;

function text(value: unknown, name: string, required = false, limit = 5000): string {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string" || value.length > limit) throw new UserError(`${name}: نص مو صحيح أو طويل كتير.`);
  if (required && value.trim() === "") throw new UserError(`${name}: لازم ينكتب.`);
  return value.trim();
}

/** A single line, for the retro: at most 3 short lines per employee. */
function line(value: unknown, name: string): string {
  const result = text(value, name, false, 300);
  if (result.includes("\n")) throw new UserError(`${name}: one line only.`);
  return result;
}

async function checkEmployees(sql: ISql, ids: string[]): Promise<void> {
  if (ids.length === 0) throw new UserError("Name at least one employee.");
  const known = await sql<{ id: string }[]>`select id from employees where id = any(${ids}::text[])`;
  const unknown = ids.filter((id) => !known.some((row) => row.id === id));
  if (unknown.length) throw new UserError(`Unknown employee: ${unknown.join(", ")}.`);
}

/** Wael or one of the employees. */
async function checkPerson(sql: ISql, who: string): Promise<void> {
  if (who !== "wael") await checkEmployees(sql, [who]);
}

async function lockStep(sql: ISql, id: number): Promise<Step & { taskStatus: string }> {
  const [step] = await sql<(Step & { taskStatus: string })[]>`
    select ${stepColumns(sql)}, t.status as "taskStatus" from task_steps s join tasks t on t.id = s.task_id
    where s.id = ${id} for update of s`;
  if (!step) throw new UserError(`Step ${id} does not exist.`);
  return step;
}

/** The employee's approved lessons that are new, changed or not yet understood. */
export function openLessons(sql: ISql, employee: string): Promise<Lesson[]> {
  return sql<Lesson[]>`
    select l.id, l.scope, l.version, l.title, l.do_text as "doText", l.dont_text as "dontText", l.why, el.state
    from employee_lessons el join lessons l on l.id = el.lesson_id
    where el.employee_id = ${employee} and el.state in ('new', 'read') order by l.id`;
}

// ---------- Tasks ----------

export async function createTask(
  sql: ISql,
  input: { title?: unknown; brief?: unknown; expected?: unknown; due?: unknown; by?: string },
): Promise<number> {
  const due = text(input.due, "التاريخ") || null;
  if (due && !(/^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(due)) && new Date(due).toISOString().startsWith(due))) {
    throw new UserError("التاريخ مو صحيح.");
  }
  const by = input.by ?? "wael";
  await checkPerson(sql, by);
  const [task] = await sql<{ id: number }[]>`
    insert into tasks (title, brief, expected_result, due, created_by)
    values (${text(input.title, "عنوان المهمة", true, 200)}, ${text(input.brief, "الشرح")}, ${text(input.expected, "النتيجة المتوقعة")}, ${due}, ${by})
    returning id`;
  return task.id;
}

/** The GM saves the steps of a task. `after` is the position of an earlier step of the same task that must pass first. */
export async function planTask(sql: ISql, taskId: number, steps: unknown): Promise<number[]> {
  if (!Array.isArray(steps) || steps.length === 0) throw new UserError("The plan must be a JSON list of steps.");
  const [task] = await sql<{ status: string }[]>`select status from tasks where id = ${taskId} for update`;
  if (!task) throw new UserError(`Task ${taskId} does not exist.`);
  if (!["new", "planned", "in_progress"].includes(task.status)) throw new UserError(`Task ${taskId} is ${task.status}; it cannot get new steps.`);
  let [{ position }] = await sql<{ position: number }[]>`select coalesce(max(position), 0)::int as position from task_steps where task_id = ${taskId}`;
  const ids: number[] = [];
  for (const raw of steps) {
    if (typeof raw !== "object" || raw === null) throw new UserError("Each step must be an object.");
    const step = raw as Record<string, unknown>;
    if (typeof step.employee !== "string") throw new UserError("Each step needs an employee.");
    await checkEmployees(sql, [step.employee]);
    let dependsOn: number | null = null;
    if (step.after !== undefined) {
      const [earlier] = Number.isInteger(step.after)
        ? await sql<{ id: number }[]>`select id from task_steps where task_id = ${taskId} and position = ${step.after as number}`
        : [];
      if (!earlier) throw new UserError(`"after": ${String(step.after)} is not the position of an earlier step of this task.`);
      dependsOn = earlier.id;
    }
    position++;
    const [row] = await sql<{ id: number }[]>`
      insert into task_steps (task_id, employee_id, position, instruction, expected_result, depends_on)
      values (${taskId}, ${step.employee}, ${position}, ${text(step.instruction, "instruction", true)}, ${text(step.expected, "expected")}, ${dependsOn})
      returning id`;
    ids.push(row.id);
  }
  await sql`update tasks set status = 'planned', updated_at = now() where id = ${taskId} and status = 'new'`;
  return ids;
}

/**
 * The only way to start (or restart) a step. Shows the employee's new and changed lessons and marks them read.
 * The step stays blocked until every one of them is understood (ackLesson).
 */
export async function startStep(sql: ISql, id: number) {
  const step = await lockStep(sql, id);
  if (!["planned", "in_progress"].includes(step.taskStatus)) throw new UserError(`Task ${step.taskId} is ${step.taskStatus}; its steps cannot start.`);
  if (!["waiting", "blocked", "started", "failed"].includes(step.status)) throw new UserError(`Step ${id} is ${step.status}; it cannot start.`);
  let dependency: { id: number; output: string } | null = null;
  if (step.dependsOn) {
    const [earlier] = await sql<{ id: number; output: string; status: string }[]>`select id, output, status from task_steps where id = ${step.dependsOn}`;
    if (earlier.status !== "passed") throw new UserError(`Step ${id} waits for step ${earlier.id}, which is ${earlier.status}.`);
    dependency = { id: earlier.id, output: earlier.output };
  }
  const lessons = await openLessons(sql, step.employeeId);
  for (const lesson of lessons) {
    await sql`
      insert into lesson_progress (lesson_id, employee_id, version, state, read_at)
      values (${lesson.id}, ${step.employeeId}, ${lesson.version}, 'read', now())
      on conflict (lesson_id, employee_id) do update set version = excluded.version, state = 'read', read_at = now(),
        understanding_text = '', applied_step_id = null, clean_streak = 0, updated_at = now()`;
  }
  const status: StepStatus = lessons.length ? "blocked" : "started";
  await sql`update task_steps set status = ${status}, started_at = coalesce(started_at, now()) where id = ${id}`;
  await sql`update tasks set status = 'in_progress', updated_at = now() where id = ${step.taskId} and status = 'planned'`;
  const [task] = await sql<{ title: string; brief: string; expectedResult: string; ceoNote: string }[]>`
    select title, brief, expected_result as "expectedResult", ceo_note as "ceoNote" from tasks where id = ${step.taskId}`;
  return { step: { ...step, status }, task, dependency, lessons: lessons.map((lesson) => ({ ...lesson, state: "read" })) };
}

/** Rejects an empty or copied restatement: the employee must say the rule in its own words and how it applies to this step. */
export function checkUnderstanding(understanding: string, lesson: Pick<Lesson, "title" | "doText" | "dontText" | "why">): string {
  const flat = (value: string) => value.replace(/\s+/g, " ").trim();
  const result = flat(understanding);
  if (result.length < MIN_UNDERSTANDING) {
    throw new UserError(`Write the rule in your own words and how it applies to this step (at least ${MIN_UNDERSTANDING} characters).`);
  }
  for (const part of [lesson.title, lesson.doText, lesson.dontText, lesson.why].map(flat)) {
    if (part.length >= 15 && result.includes(part)) throw new UserError("Copied text is not accepted. Write the rule in your own words.");
  }
  return result;
}

/** Moves a lesson that was shown at the start of this step to understood. Unblocks the step when nothing is left. */
export async function ackLesson(sql: ISql, stepId: number, lessonId: number, understanding: string): Promise<number> {
  const step = await lockStep(sql, stepId);
  if (!["blocked", "started"].includes(step.status)) throw new UserError(`Step ${stepId} is ${step.status}. Start it first.`);
  const [lesson] = await sql<Lesson[]>`
    select l.id, l.title, l.do_text as "doText", l.dont_text as "dontText", l.why, el.state
    from employee_lessons el join lessons l on l.id = el.lesson_id
    where el.employee_id = ${step.employeeId} and el.lesson_id = ${lessonId}`;
  if (!lesson) throw new UserError(`Lesson ${lessonId} is not one of ${step.employeeId}'s lessons.`);
  if (lesson.state === "new") throw new UserError(`Lesson ${lessonId} was not shown yet. Run start for step ${stepId} again.`);
  if (lesson.state !== "read") throw new UserError(`Lesson ${lessonId} is already ${lesson.state}.`);
  await sql`
    update lesson_progress set state = 'understood', understanding_text = ${checkUnderstanding(understanding, lesson)}, updated_at = now()
    where lesson_id = ${lessonId} and employee_id = ${step.employeeId}`;
  const left = (await openLessons(sql, step.employeeId)).length;
  if (left === 0 && step.status === "blocked") await sql`update task_steps set status = 'started' where id = ${stepId}`;
  return left;
}

export async function submitStep(sql: ISql, id: number, output: string): Promise<void> {
  const step = await lockStep(sql, id);
  if (step.status === "blocked") throw new UserError(`Step ${id} is blocked: confirm its lessons with ack first.`);
  if (step.status !== "started") throw new UserError(`Step ${id} is ${step.status}; only a started step can be submitted.`);
  if ((await openLessons(sql, step.employeeId)).length) throw new UserError(`New lessons arrived for ${step.employeeId}. Run start for step ${id} again.`);
  await sql`
    update task_steps set status = 'submitted', output = ${text(output, "output", true, 20_000)}, rounds = rounds + 1, submitted_at = now()
    where id = ${id}`;
}

export async function logMistake(
  sql: ISql,
  input: { step: number; by: string; description?: unknown; cause?: unknown; fix?: unknown; severity?: string; tags: string[]; lesson?: number },
): Promise<number> {
  const step = await lockStep(sql, input.step);
  if (step.status === "waiting" || step.rounds === 0) throw new UserError(`Step ${input.step} has no output yet.`);
  await checkPerson(sql, input.by);
  await checkEmployees(sql, input.tags);
  const severity = input.severity ?? "medium";
  if (!["low", "medium", "high"].includes(severity)) throw new UserError("Severity is low, medium or high.");
  if (input.lesson !== undefined && !(await sql`select 1 from lessons where id = ${input.lesson}`).length) {
    throw new UserError(`Lesson ${input.lesson} does not exist.`);
  }
  const [mistake] = await sql<{ id: number }[]>`
    insert into mistakes (step_id, found_by, description, cause, fix, severity, round, lesson_id)
    values (${input.step}, ${input.by}, ${text(input.description, "description", true)}, ${text(input.cause, "cause")}, ${text(input.fix, "fix")},
      ${severity}, ${step.rounds}, ${input.lesson ?? null})
    returning id`;
  for (const employee of input.tags) await sql`insert into mistake_tags values (${mistake.id}, ${employee})`;
  // The mistake came back although there is a lesson for it: the lesson starts again for those employees.
  if (input.lesson !== undefined) {
    await sql`
      update lesson_progress set state = 'new', repeats = repeats + 1, clean_streak = 0, updated_at = now()
      where lesson_id = ${input.lesson} and employee_id = any(${input.tags}::text[])`;
  }
  return mistake.id;
}

export async function reviewStep(sql: ISql, id: number, verdict: string): Promise<void> {
  const step = await lockStep(sql, id);
  if (step.status !== "submitted") throw new UserError(`Step ${id} is ${step.status}; only a submitted step can be reviewed.`);
  if (verdict === "pass") {
    await sql`update task_steps set status = 'passed' where id = ${id}`;
    await sql`
      update lesson_progress p set clean_streak = clean_streak + 1, updated_at = now(),
        state = case when state = 'applied' and clean_streak + 1 >= ${VERIFIED_AFTER} then 'verified' else state end
      from lessons l
      where l.id = p.lesson_id and p.version = l.version and p.employee_id = ${step.employeeId} and p.state in ('understood', 'applied')`;
  } else if (verdict === "fail") {
    const found = await sql`select 1 from mistakes where step_id = ${id} and round = ${step.rounds}`;
    if (!found.length) throw new UserError(`Log the mistakes of step ${id} first (mistake ${id} ...), then fail it.`);
    await sql`update task_steps set status = 'failed', fails = fails + 1 where id = ${id}`;
  } else {
    throw new UserError("The verdict is pass or fail.");
  }
}

/** The reviewer confirms that a lesson was used in the output of a step. */
export async function markApplied(sql: ISql, lessonId: number, stepId: number): Promise<string> {
  const step = await lockStep(sql, stepId);
  if (!["submitted", "passed"].includes(step.status)) throw new UserError(`Step ${stepId} is ${step.status}; it has no output to check.`);
  const [row] = await sql<{ state: string }[]>`
    update lesson_progress p set applied_step_id = ${stepId}, updated_at = now(),
      state = case when clean_streak >= ${VERIFIED_AFTER} then 'verified' else 'applied' end
    from lessons l
    where l.id = p.lesson_id and p.version = l.version and p.lesson_id = ${lessonId} and p.employee_id = ${step.employeeId}
      and p.state in ('understood', 'applied')
    returning p.state`;
  if (!row) throw new UserError(`Lesson ${lessonId} is not understood by ${step.employeeId} yet.`);
  return row.state;
}

export async function addRetro(
  sql: ISql,
  taskId: number,
  employee: string,
  notes: { hard?: unknown; wrong?: unknown; suggest?: unknown },
): Promise<void> {
  const took = await sql`select 1 from task_steps where task_id = ${taskId} and employee_id = ${employee}`;
  if (!took.length) throw new UserError(`${employee} has no step in task ${taskId}.`);
  const [hard, wrong, suggest] = [line(notes.hard, "hard"), line(notes.wrong, "wrong"), line(notes.suggest, "suggest")];
  await sql`
    insert into retros values (${taskId}, ${employee}, ${hard}, ${wrong}, ${suggest})
    on conflict (task_id, employee_id) do update set hard = excluded.hard, wrong = excluded.wrong, suggest = excluded.suggest`;
}

/** The GM's report. Only when every step passed; then the task waits for Wael. */
export async function reportTask(sql: ISql, taskId: number, report: string): Promise<void> {
  const [task] = await sql<{ status: string }[]>`select status from tasks where id = ${taskId} for update`;
  if (!task) throw new UserError(`Task ${taskId} does not exist.`);
  if (task.status !== "in_progress") throw new UserError(`Task ${taskId} is ${task.status}; it cannot be reported.`);
  const [{ open }] = await sql<{ open: number }[]>`select count(*) filter (where status <> 'passed')::int as open from task_steps where task_id = ${taskId}`;
  if (open) throw new UserError(`Task ${taskId} still has ${open} step(s) that did not pass.`);
  await sql`update tasks set status = 'awaiting_ceo', report = ${text(report, "report", true, 20_000)}, updated_at = now() where id = ${taskId}`;
}

/** Wael's decision on a task. Changes send it back to the GM, who adds steps for them. */
export async function decideTask(sql: ISql, taskId: number, decision: unknown, note: unknown): Promise<void> {
  const [task] = await sql<{ status: string }[]>`select status from tasks where id = ${taskId} for update`;
  if (!task) throw new UserError("المهمة مو موجودة.");
  if (decision === "cancel") {
    if (task.status === "done" || task.status === "cancelled") throw new UserError("المهمة خلصت من قبل.");
    await sql`update tasks set status = 'cancelled', updated_at = now() where id = ${taskId}`;
    return;
  }
  if (task.status !== "awaiting_ceo") throw new UserError("المهمة مو بانتظار موافقتك.");
  if (decision === "approve") {
    await sql`update tasks set status = 'done', updated_at = now() where id = ${taskId}`;
  } else if (decision === "changes") {
    await sql`
      update tasks set status = 'in_progress', ceo_note = ${text(note, "شو بدك يتعدّل", true)}, ceo_rounds = ceo_rounds + 1, updated_at = now()
      where id = ${taskId}`;
  } else {
    throw new UserError("طلب مو صحيح.");
  }
}

// ---------- Lessons ----------

export async function createLesson(
  sql: ISql,
  input: { company?: boolean; title?: unknown; do?: unknown; dont?: unknown; why?: unknown; by: string; for?: string[]; mistake?: number },
): Promise<number> {
  await checkPerson(sql, input.by);
  const [title, doText, dontText, why] = [text(input.title, "title", true, 200), text(input.do, "do"), text(input.dont, "dont"), text(input.why, "why", true)];
  if (!doText && !dontText) throw new UserError("A lesson needs a do or a dont.");
  let targets = input.for ?? [];
  if (input.mistake !== undefined) {
    const tags = await sql<{ employee_id: string }[]>`select employee_id from mistake_tags where mistake_id = ${input.mistake}`;
    if (!tags.length) throw new UserError(`Mistake ${input.mistake} does not exist.`);
    if (!targets.length) targets = tags.map((tag) => tag.employee_id);
  }
  if (!input.company) await checkEmployees(sql, targets);
  const [lesson] = await sql<{ id: number }[]>`
    insert into lessons (scope, title, do_text, dont_text, why, status, created_by)
    values (${input.company ? "company" : "employee"}, ${title}, ${doText}, ${dontText}, ${why}, ${input.company ? "proposed" : "approved"}, ${input.by})
    returning id`;
  if (!input.company) for (const employee of targets) await sql`insert into lesson_targets values (${lesson.id}, ${employee})`;
  if (input.mistake !== undefined) await sql`update mistakes set lesson_id = ${lesson.id} where id = ${input.mistake}`;
  return lesson.id;
}

/** A material change is a new version: every target reads and confirms it again. A minor change is not re-read. */
export async function changeLesson(
  sql: ISql,
  id: number,
  kind: string,
  fields: { title?: unknown; do?: unknown; dont?: unknown; why?: unknown },
): Promise<number> {
  if (kind !== "material" && kind !== "minor") throw new UserError("The change is material or minor.");
  const [lesson] = await sql<{ scope: string; status: string }[]>`select scope, status from lessons where id = ${id} for update`;
  if (!lesson) throw new UserError(`Lesson ${id} does not exist.`);
  if (lesson.status === "rejected") throw new UserError(`Lesson ${id} was rejected by Wael.`);
  const set = (value: unknown, name: string, required = false) => (value === undefined ? null : text(value, name, required));
  const [row] = await sql<{ version: number }[]>`
    update lessons set
      title = coalesce(${set(fields.title, "title", true)}, title), do_text = coalesce(${set(fields.do, "do")}, do_text),
      dont_text = coalesce(${set(fields.dont, "dont")}, dont_text), why = coalesce(${set(fields.why, "why", true)}, why),
      version = version + ${kind === "material" ? 1 : 0}, change_kind = ${kind},
      -- a material change to a company lesson needs Wael's approval again
      status = case when scope = 'company' and ${kind} = 'material' then 'proposed' else status end,
      updated_at = now()
    where id = ${id} returning version`;
  return row.version;
}

/** Wael approves or rejects a proposed company lesson. */
export async function decideLesson(sql: ISql, id: number, decision: unknown): Promise<void> {
  const [lesson] = await sql<{ scope: string; status: string }[]>`select scope, status from lessons where id = ${id} for update`;
  if (!lesson || lesson.scope !== "company") throw new UserError("الدرس مو موجود.");
  if (lesson.status !== "proposed") throw new UserError("الدرس مو بانتظار موافقتك.");
  if (decision !== "approve" && decision !== "reject") throw new UserError("طلب مو صحيح.");
  await sql`update lessons set status = ${decision === "approve" ? "approved" : "rejected"}, updated_at = now() where id = ${id}`;
}

// ---------- Reading ----------

export async function loadTasks(sql: ISql, taskId?: number) {
  const tasks = await sql<Task[]>`
    select id, title, brief, expected_result as "expectedResult", created_by as "createdBy", due::text as due, status, report,
      ceo_note as "ceoNote", ceo_rounds as "ceoRounds"
    from tasks where ${taskId === undefined ? sql`true` : sql`id = ${taskId}`} order by id desc`;
  const steps = await sql<Step[]>`
    select ${stepColumns(sql)} from task_steps s where s.task_id = any(${tasks.map((task) => task.id)}::int[]) order by s.position`;
  const retros = await sql`select task_id as "taskId", employee_id as "employeeId", hard, wrong, suggest from retros where task_id = any(${tasks.map((task) => task.id)}::int[])`;
  return tasks.map((task) => ({
    ...task,
    steps: steps.filter((step) => step.taskId === task.id),
    retros: retros.filter((retro) => retro.taskId === task.id),
  }));
}

/** What the app shows: tasks, company lessons (Wael sees only those) and performance. */
export async function loadCompany(sql: ISql) {
  return {
    employees: await sql`select id, name, department from employees order by department, id`,
    tasks: await loadTasks(sql),
    lessons: await sql`
      select id, title, do_text as "doText", dont_text as "dontText", why, version, status from lessons
      where scope = 'company' and status <> 'rejected' order by status = 'proposed' desc, id desc`,
    performance: await sql`select * from performance`,
    standards: await loadStandards(sql, false),
  };
}

// ---------- Posts made by a step ----------

/** The posts of a batch task, for the employees. */
export function loadTaskPosts(sql: ISql, taskId: number) {
  return sql<{ id: string; date: string; time: string; format: string; platforms: string; status: string; topic: string; caption: string; visual: string; media: string | null; note: string }[]>`
    select id, date::text as date, time, format, platforms, status, topic, caption, visual, media, note
    from posts where task_id = ${taskId} order by date, time, id`;
}

/**
 * An employee writes into a post of its own started step's task. New text goes to Wael for text approval;
 * media is only accepted after he approved the text (so the voice is made once, from approved words).
 */
export async function writePost(
  sql: ISql,
  stepId: number,
  postId: string,
  fields: { topic?: unknown; caption?: unknown; visual?: unknown; media?: unknown },
  mediaFiles: string[],
): Promise<string> {
  const step = await lockStep(sql, stepId);
  if (step.status !== "started") throw new UserError(`Step ${stepId} is ${step.status}; start it first.`);
  const [post] = await sql<{ status: string; taskId: number | null; caption: string; format: string }[]>`
    select status, task_id as "taskId", caption, format from posts where id = ${postId} for update`;
  if (!post || post.taskId !== step.taskId) throw new UserError(`Post ${postId} is not part of task ${step.taskId}.`);
  const texts = { topic: fields.topic, caption: fields.caption, visual: fields.visual };
  const changesText = Object.values(texts).some((value) => value !== undefined);
  if (!changesText && fields.media === undefined) throw new UserError("Give topic, caption, visual or media.");
  if (!["todo", "changes", "text_review", "text_ok", "review"].includes(post.status)) throw new UserError(`Post ${postId} is ${post.status}; it cannot be changed.`);
  let status = post.status;
  if (changesText) {
    const set = (value: unknown, name: string, limit: number) => (value === undefined ? null : text(value, name, false, limit));
    await sql`
      update posts set topic = coalesce(${set(texts.topic, "topic", 300)}, topic), caption = coalesce(${set(texts.caption, "caption", 2200)}, caption),
        visual = coalesce(${set(texts.visual, "visual", 20_000)}, visual), updated_at = now()
      where id = ${postId}`;
    status = "text_review";
  }
  if (fields.media !== undefined) {
    if (changesText || !["text_ok", "review"].includes(post.status)) throw new UserError(`Wael must approve the text of ${postId} before media is added.`);
    if (typeof fields.media !== "string" || !mediaFiles.includes(fields.media)) throw new UserError(`Media file ${String(fields.media)} does not exist in the marketing folder.`);
    await sql`update posts set media = ${fields.media}, updated_at = now() where id = ${postId}`;
    status = "review";
  }
  await sql`update posts set status = ${status} where id = ${postId}`;
  return status;
}

// ---------- Standards ----------

export function loadStandards(sql: ISql, approvedOnly: boolean) {
  return sql<{ id: number; area: string; text: string; version: number; status: string }[]>`
    select id, area, text, version, status from standards
    where ${approvedOnly ? sql`status = 'approved'` : sql`status <> 'rejected'`} order by status = 'proposed' desc, id`;
}

/** Only Wael approves or rejects a proposed standard. */
export async function decideStandard(sql: ISql, id: number, decision: unknown): Promise<void> {
  const [standard] = await sql<{ status: string }[]>`select status from standards where id = ${id} for update`;
  if (!standard) throw new UserError("المعيار مو موجود.");
  if (standard.status !== "proposed") throw new UserError("المعيار مو بانتظار موافقتك.");
  if (decision !== "approve" && decision !== "reject") throw new UserError("طلب مو صحيح.");
  await sql`update standards set status = ${decision === "approve" ? "approved" : "rejected"}, decided_at = now(), updated_at = now() where id = ${id}`;
}
