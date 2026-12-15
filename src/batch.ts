import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { ISql } from "postgres";
import { createTask } from "./company.ts";
import { UserError } from "./posts.ts";

// Settings page and «جهّز دفعة»: a batch makes empty posts for the next days from the daily mix, and a task for the company.

export const FORMATS = ["image", "carousel", "reel", "story"] as const;
export type Format = (typeof FORMATS)[number];
const PLATFORMS = ["both", "facebook", "instagram"] as const;
/** The parts a batch can make for each type. */
export const PARTS: Record<Format, string[]> = {
  image: ["caption", "design"],
  carousel: ["caption", "design"],
  reel: ["caption", "script", "voice", "video"],
  story: ["text", "design"],
};

export interface Settings {
  days: number[]; // weekdays we publish, 0 = Sunday
  sameEveryDay: boolean;
  mix: Record<Format, number>[]; // one per weekday, 0 = Sunday
  platforms: Record<Format, (typeof PLATFORMS)[number]>;
  times: Record<Format, string>; // Syria time
  gapMinutes: number; // between several posts of the same type on one day
  batchDays: number;
  produce: Record<Format, string[]>;
  charsPerReel: number; // voice characters of a ~35 s reel
}

const perType = <T>(make: (format: Format) => T) => Object.fromEntries(FORMATS.map((f) => [f, make(f)])) as Record<Format, T>;

export const DEFAULT_SETTINGS: Settings = {
  days: [0, 1, 2, 3, 4, 5, 6],
  sameEveryDay: true,
  mix: Array.from({ length: 7 }, () => perType(() => 0)), // Wael fills it in; no default mix was decided
  platforms: perType(() => "both"),
  times: { image: "14:00", carousel: "14:00", reel: "20:00", story: "10:00" },
  gapMinutes: 120,
  batchDays: 3,
  produce: perType((f) => [...PARTS[f]]),
  charsPerReel: 450,
};

function integer(value: unknown, min: number, max: number, name: string): number {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) throw new UserError(`${name}: رقم بين ${min} و ${max}.`);
  return value as number;
}

/** Checks settings sent by the page. Throws a UserError in Arabic. */
export function parseSettings(raw: unknown): Settings {
  if (typeof raw !== "object" || raw === null) throw new UserError("الإعدادات مو صحيحة.");
  const s = raw as Record<string, any>;
  if (!Array.isArray(s.days)) throw new UserError("أيام النشر مو صحيحة.");
  const days = [...new Set(s.days.map((d: unknown) => integer(d, 0, 6, "يوم النشر")))].sort();
  if (!Array.isArray(s.mix) || s.mix.length !== 7) throw new UserError("الخلطة اليومية مو صحيحة.");
  const mix = s.mix.map((day: any) => perType((f) => integer(day?.[f], 0, 10, "عدد المنشورات")));
  const sameEveryDay = s.sameEveryDay === true;
  const times = perType((f) => {
    const time = s.times?.[f];
    if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new UserError("الوقت مو صحيح.");
    return time;
  });
  const platforms = perType((f) => {
    if (!PLATFORMS.includes(s.platforms?.[f])) throw new UserError("المنصة مو صحيحة.");
    return s.platforms[f];
  });
  const produce = perType((f) => {
    const parts = s.produce?.[f];
    if (!Array.isArray(parts) || parts.some((p) => !PARTS[f].includes(p))) throw new UserError("الشغل المطلوب مو صحيح.");
    return PARTS[f].filter((p) => parts.includes(p));
  });
  return {
    days,
    sameEveryDay,
    mix: sameEveryDay ? mix.map(() => ({ ...mix[0] })) : mix,
    platforms,
    times,
    gapMinutes: integer(s.gapMinutes, 15, 600, "الفرق بين المنشورات"),
    batchDays: integer(s.batchDays, 1, 14, "أيام الدفعة"),
    produce,
    charsPerReel: integer(s.charsPerReel, 0, 5000, "أحرف الصوت لكل فيديو"),
  };
}

export async function loadSettings(sql: ISql): Promise<Settings> {
  const [row] = await sql<{ value: unknown }[]>`select value from settings where key = 'publishing'`;
  return row ? parseSettings(row.value) : DEFAULT_SETTINGS;
}

export async function saveSettings(sql: ISql, raw: unknown): Promise<Settings> {
  const settings = parseSettings(raw);
  await sql`
    insert into settings (key, value) values ('publishing', ${sql.json(settings)})
    on conflict (key) do update set value = excluded.value, updated_at = now()`;
  return settings;
}

const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export interface Item {
  date: string;
  format: Format;
  time: string;
  platforms: string;
}

/** The posts the next batch makes: the mix of each posting day, minus posts that already exist on that day. */
export function planBatch(settings: Settings, start: string, existing: { date: string; format: string }[]): { days: string[]; items: Item[] } {
  if (settings.days.length === 0) throw new UserError("اختار يوم نشر واحد على الأقل بالإعدادات.");
  const days: string[] = [];
  for (let date = start; days.length < settings.batchDays; date = addDays(date, 1)) {
    if (settings.days.includes(new Date(date).getUTCDay())) days.push(date);
  }
  const items: Item[] = [];
  for (const date of days) {
    const mix = settings.mix[new Date(date).getUTCDay()];
    for (const format of FORMATS) {
      const have = existing.filter((post) => post.date === date && post.format === format).length;
      for (let k = have; k < mix[format]; k++) {
        const [h, m] = settings.times[format].split(":").map(Number);
        const minutes = h * 60 + m + k * settings.gapMinutes;
        if (minutes >= 24 * 60) throw new UserError("الأوقات بتطلع بعد نص الليل. قلّل الفرق بين المنشورات أو العدد.");
        const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
        items.push({ date, format, time, platforms: settings.platforms[format] });
      }
    }
  }
  return { days, items };
}

/** Voice characters: ElevenLabs is only used for reels whose batch makes the voice. */
export function estimateCredits(settings: Settings, items: Item[]) {
  if (!settings.produce.reel.includes("voice")) return { perBatch: 0, perMonth: 0 };
  const reelsPerWeek = settings.days.reduce((sum, day) => sum + settings.mix[day].reel, 0);
  return {
    perBatch: items.filter((item) => item.format === "reel").length * settings.charsPerReel,
    perMonth: Math.round((reelsPerWeek * settings.charsPerReel * 30) / 7),
  };
}

export interface Credits {
  remaining?: number;
  limit?: number;
  resetsOn?: string | null;
  error?: string;
}
let creditsCache: { at: number; value: Credits } | null = null;

/** Remaining characters of this month's ElevenLabs plan. Reads the key itself and never shows it. */
export async function readCredits(envFile: string): Promise<Credits> {
  if (creditsCache && Date.now() - creditsCache.at < 10 * 60_000) return creditsCache.value;
  let value: Credits;
  try {
    const key = parseEnv(readFileSync(envFile, "utf8")).ELEVENLABS_API_KEY;
    if (!key) throw new Error("ما لقينا مفتاح ElevenLabs.");
    const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`ElevenLabs ردّ بـ ${res.status}.`);
    const body = (await res.json()) as { character_count: number; character_limit: number; next_character_count_reset_unix?: number };
    value = {
      remaining: body.character_limit - body.character_count,
      limit: body.character_limit,
      resetsOn: body.next_character_count_reset_unix ? new Date(body.next_character_count_reset_unix * 1000).toISOString().slice(0, 10) : null,
    };
  } catch (error) {
    // Only the message: it never contains the key.
    value = { error: error instanceof Error && !(error instanceof TypeError) ? error.message : "ما قدرنا نوصل لـ ElevenLabs." };
  }
  creditsCache = { at: Date.now(), value };
  return value;
}

const MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];
const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const FORMAT_NAMES: Record<Format, string> = { image: "صورة", carousel: "كاروسيل", reel: "فيديو", story: "قصة" };
const PLATFORM_NAMES: Record<string, string> = { both: "فيسبوك وإنستغرام", facebook: "فيسبوك", instagram: "إنستغرام" };
const dayName = (date: string) => `${WEEKDAYS[new Date(date).getUTCDay()]} ${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/** Today in Syria (UTC+3 all year). */
export const syriaToday = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * The next batch: starts the day after the last batch day, at the earliest tomorrow. With `create`, saves the empty posts
 * and a task for the GM. Refuses when the voice would use more than the credits left, unless `force`.
 */
export async function prepareBatch(sql: ISql, options: { today: string; credits: Credits; create: boolean; force?: boolean }) {
  await sql`select pg_advisory_xact_lock(4400)`; // two clicks must not make the same days twice
  const settings = await loadSettings(sql);
  const [{ last }] = await sql<{ last: string | null }[]>`select max(date)::text as last from posts where task_id is not null and status <> 'archived'`;
  const tomorrow = addDays(options.today, 1);
  const start = last && last >= tomorrow ? addDays(last, 1) : tomorrow;
  const existing = await sql<{ date: string; format: string }[]>`
    select date::text as date, format from posts where status <> 'archived' and date >= ${start}`;
  const plan = planBatch(settings, start, existing);
  const estimate = estimateCredits(settings, plan.items);
  const overCredits = options.credits.remaining !== undefined && estimate.perBatch > options.credits.remaining;
  const preview = { settings, ...plan, estimate, credits: options.credits, overCredits };
  if (!options.create) return preview;

  if (plan.items.length === 0) throw new UserError("ما في شي ينعمل بهالأيام. عبّي الخلطة اليومية بالإعدادات.");
  if (overCredits && !options.force) return { ...preview, warning: `الصوت بدو حوالي ${estimate.perBatch} حرف، وباقي ${options.credits.remaining} بس.` };

  const lines = plan.days.map((date) => {
    const items = plan.items.filter((item) => item.date === date).sort((a, b) => a.time.localeCompare(b.time));
    return `- ${dayName(date)}: ${items.length ? items.map((i) => `${FORMAT_NAMES[i.format]} ${i.time} (${PLATFORM_NAMES[i.platforms]})`).join("، ") : "ما في شي جديد"}`;
  });
  const parts = FORMATS.filter((f) => plan.items.some((i) => i.format === f)).map((f) => `- ${FORMAT_NAMES[f]}: ${settings.produce[f].join(", ") || "ولا شي"}`);
  const taskId = await createTask(sql, {
    title: `دفعة: ${dayName(plan.days[0])} لـ ${dayName(plan.days.at(-1)!)}`,
    brief: `المنشورات الجديدة (بتوقيت سوريا):\n${lines.join("\n")}\n\nالشغل المطلوب لكل نوع:\n${parts.join("\n")}\n\nالمنشورات بالتطبيق: npm run -s task -- posts <رقم هالمهمة>. النصوص أول، ووائل بيوافق عليها بالتطبيق، وبعدها بس الصور والفيديوهات.`,
    expected: "كل منشورات الدفعة جاهزة ووائل موافق عليها، لتنجدول.",
  });
  await sql`update tasks set brief = replace(brief, '<رقم هالمهمة>', ${String(taskId)}) where id = ${taskId}`;
  const ids = new Set((await sql<{ id: string }[]>`select id from posts`).map((row) => row.id));
  for (const item of plan.items) {
    let id = `${item.date}-${item.format}`;
    for (let n = 2; ids.has(id); n++) id = `${item.date}-${item.format}-${n}`;
    ids.add(id);
    await sql`
      insert into posts (id, date, time, topic, format, platforms, task_id)
      values (${id}, ${item.date}, ${item.time}, '', ${item.format}, ${item.platforms}, ${taskId})`;
  }
  return { ...preview, taskId };
}
