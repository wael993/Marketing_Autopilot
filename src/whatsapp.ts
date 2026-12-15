import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ISql } from "postgres";
import { UserError, type Post } from "./posts.ts";

// WhatsApp Status: Wael posts by hand, any time on the same day, everything that goes on Facebook or Instagram that day.
// This prepares one folder per day to copy to the phone, and records the days he marked as posted.

const READY = ["approved", "scheduled", "published"];
const NAMES: Record<Post["format"], string> = { image: "صورة", carousel: "كاروسيل", reel: "فيديو", story: "قصة" };

type DayPost = Pick<Post, "id" | "time" | "format" | "caption" | "media" | "status">;

/** The slides of a carousel whose media is the combined «…-all.png»; otherwise the media itself. */
function slides(media: string, mediaFiles: string[]): string[] {
  // shortcut: slides are found by the designer's naming «<name>-all.png» → «<name>-1.png»…; if that naming changes, store the slides on the post.
  const match = /^(.*)-all(\.\w+)$/.exec(media);
  if (!match) return [media];
  const [, prefix, ext] = match;
  const found = mediaFiles
    .filter((file) => file.startsWith(`${prefix}-`) && file.endsWith(ext))
    .map((file) => ({ file, n: file.slice(prefix.length + 1, -ext.length) }))
    .filter((s) => /^\d+$/.test(s.n))
    .sort((a, b) => Number(a.n) - Number(b.n))
    .map((s) => s.file);
  return found.length ? found : [media];
}

/** What goes into the day folder: files numbered in posting order, and text.txt with the caption of each number. */
export function planDay(date: string, posts: DayPost[], mediaFiles: string[]) {
  const ready = posts.filter((p) => READY.includes(p.status) && p.media).sort((a, b) => (a.time + a.id < b.time + b.id ? -1 : 1));
  // The batch folder: where most of the day's images are; a day of only videos goes to posts/.
  const folders = ready.map((p) => path.posix.dirname(p.media!)).filter((dir) => dir.startsWith("posts/"));
  const batch = folders.sort((a, b) => folders.filter((f) => f === b).length - folders.filter((f) => f === a).length)[0] ?? "posts";
  const files: { from: string; name: string }[] = [];
  const text: string[] = [];
  ready.forEach((post, i) => {
    const number = String(i + 1).padStart(2, "0");
    const parts = post.format === "carousel" ? slides(post.media!, mediaFiles) : [post.media!];
    parts.forEach((from, k) => {
      const suffix = parts.length > 1 ? `-${k + 1}` : "";
      files.push({ from, name: `${number}${suffix}-${post.format}${path.posix.extname(from)}` });
    });
    const head = parts.length > 1 ? `${number} · ${NAMES[post.format]} · ${parts.length} صور (${number}-1 لـ ${number}-${parts.length})` : `${number} · ${NAMES[post.format]}`;
    text.push(`${head}\n${post.caption || "(بدون نص)"}`);
  });
  return {
    folder: `${batch}/whatsapp/${date}`,
    files,
    text: text.join("\n\n") + "\n",
    notReady: posts.filter((p) => p.status !== "archived" && !(READY.includes(p.status) && p.media)).length,
  };
}

const checkDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new UserError("التاريخ مو صحيح.");
};

async function dayPosts(sql: ISql, date: string) {
  return sql<DayPost[]>`select id, time, format, caption, media, status from posts where date = ${date} and status <> 'archived'`;
}

/** The days that have posts from yesterday on: how many are ready, and whether Wael posted them. */
export async function loadWhatsapp(sql: ISql, today: string) {
  return sql<{ date: string; ready: number; notReady: number; postedAt: string | null }[]>`
    select p.date::text as date,
      count(*) filter (where p.status in ('approved', 'scheduled', 'published') and p.media is not null)::int as ready,
      count(*) filter (where not (p.status in ('approved', 'scheduled', 'published') and p.media is not null))::int as "notReady",
      to_char(w.posted_at at time zone 'Asia/Damascus', 'YYYY-MM-DD HH24:MI') as "postedAt"
    from posts p left join whatsapp_days w on w.date = p.date
    where p.status <> 'archived' and p.date >= ${today}::date - 1
    group by p.date, w.posted_at order by p.date`;
}

/** Writes the day folder from scratch, so it holds only this day's files. */
export async function exportDay(sql: ISql, date: string, marketingDir: string, mediaFiles: string[]) {
  checkDate(date);
  const plan = planDay(date, await dayPosts(sql, date), mediaFiles);
  if (plan.files.length === 0) throw new UserError("ما في منشورات موافق عليها بهاليوم.");
  const base = path.resolve(marketingDir, "posts");
  const dir = path.resolve(marketingDir, plan.folder);
  // Only ever delete our own day folder inside posts/.
  if (!dir.startsWith(base + path.sep) || path.basename(path.dirname(dir)) !== "whatsapp") throw new Error(`Unexpected folder ${dir}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const file of plan.files) copyFileSync(path.resolve(marketingDir, file.from), path.join(dir, file.name));
  writeFileSync(path.join(dir, "text.txt"), plan.text, "utf8");
  return { folder: plan.folder, files: plan.files.length, notReady: plan.notReady };
}

/** «نزّلتها», or undo it. */
export async function markPosted(sql: ISql, date: string, posted: boolean) {
  checkDate(date);
  if (posted) await sql`insert into whatsapp_days (date) values (${date}) on conflict do nothing`;
  else await sql`delete from whatsapp_days where date = ${date}`;
}
