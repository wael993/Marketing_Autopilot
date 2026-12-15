import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

export type Status = "todo" | "text_review" | "text_ok" | "review" | "changes" | "approved" | "scheduled" | "published" | "archived";

export interface Post {
  id: string;
  date: string;
  time: string;
  topic: string;
  format: "image" | "carousel" | "reel" | "story";
  caption: string;
  /** Design idea or reel script. */
  visual: string;
  /** Finished file, relative to the marketing folder. */
  media: string | null;
  /** What must be solved before publishing; empty if nothing. */
  todo: string;
  todoDone: boolean;
  status: Status;
  platforms: "both" | "facebook" | "instagram";
  note: string;
  link: string;
}

export const MEDIA_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
};
const CAPTION_LIMIT = 2200; // Instagram's limit

export class UserError extends Error {}

function text(value: unknown, limit: number): string {
  if (typeof value !== "string" || value.length > limit) throw new UserError("النص طويل كتير أو مو صحيح.");
  return value.trim();
}

/** Applies one change from the page. Throws a UserError (shown to the user) if it is not allowed. */
export function applyChange(post: Post, change: Record<string, unknown>, mediaFiles: string[]): Post {
  const next = { ...post };
  if (post.status === "archived") throw new UserError("المنشور مؤرشف.");
  const locked = post.status === "scheduled" || post.status === "published";

  if (["caption", "media", "todoDone", "date", "time"].some((field) => field in change)) {
    if (locked) throw new UserError("المنشور مجدول أو منشور. رجّعو للمراجعة قبل ما تعدّلو.");
  }
  if ("caption" in change) {
    next.caption = text(change.caption, CAPTION_LIMIT);
    if (next.caption === "" && post.caption !== "") throw new UserError("النص فاضي.");
  }
  if ("date" in change) {
    const date = new Date(`${text(change.date, 10)}T00:00:00Z`);
    // Compared with the input because JavaScript turns 2027-02-30 into 2 March.
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== change.date) throw new UserError("التاريخ مو صحيح.");
    next.date = change.date;
  }
  if ("time" in change) {
    next.time = text(change.time, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(next.time)) throw new UserError("الوقت مو صحيح.");
  }
  if ("media" in change) {
    if (typeof change.media !== "string" || !mediaFiles.includes(change.media)) throw new UserError("الملف مو موجود.");
    next.media = change.media;
  }
  if ("todoDone" in change) next.todoDone = change.todoDone === true;
  if ("note" in change) next.note = text(change.note, 2000);
  if ("link" in change) {
    next.link = text(change.link, 500);
    if (next.link !== "" && !/^https:\/\//.test(next.link)) throw new UserError("الرابط لازم يبلّش بـ https://");
  }

  // An approval is only valid for exactly what was approved.
  const edited = next.caption !== post.caption || next.media !== post.media || (post.todoDone && !next.todoDone);
  if (edited && post.status === "approved") next.status = "review";
  const written = next.caption !== "" || next.format === "story";
  if (next.media && written && (post.status === "todo" || post.status === "text_ok")) next.status = "review";

  if ("status" in change) {
    const open = next.todo !== "" && !next.todoDone;
    switch (change.status) {
      case "review":
        next.status = next.media && written ? "review" : "todo";
        break;
      case "text_ok":
        // Wael approves the text before the media is made (saves voice credits).
        if (post.status !== "text_review") throw new UserError("النص مو بانتظار موافقتك.");
        next.status = "text_ok";
        break;
      case "changes":
        if (next.note === "") throw new UserError("اكتب شو بدك يتعدّل.");
        next.status = "changes";
        break;
      case "approved":
        if (!next.media) throw new UserError("ما في صورة أو فيديو لسّا.");
        if (!written) throw new UserError("النص لسّا ما انكتب.");
        if (open) throw new UserError("في شي ناقص قبل النشر. حلّو وعلّم عليه، وبعدين وافق.");
        next.status = "approved";
        break;
      case "scheduled":
        if (next.status !== "approved") throw new UserError("لازم توافق عليه قبل ما ينجدول.");
        next.status = "scheduled";
        break;
      case "published":
        if (next.status !== "approved" && next.status !== "scheduled") throw new UserError("لازم توافق عليه قبل النشر.");
        next.status = "published";
        break;
      default:
        throw new UserError("حالة مو معروفة.");
    }
  }
  return next;
}

/** Full path of a media file, or null if it is outside the folder, not a media type, or missing. */
export function resolveMedia(root: string, relative: string): string | null {
  const base = path.resolve(root);
  const full = path.resolve(base, relative);
  const allowed = full.startsWith(base + path.sep) && path.extname(full).toLowerCase() in MEDIA_TYPES;
  return allowed && existsSync(full) ? full : null;
}

export function listMedia(root: string): string[] {
  return ["posts", "videos"]
    .filter((folder) => existsSync(path.join(root, folder)))
    .flatMap((folder) =>
      (readdirSync(path.join(root, folder), { recursive: true }) as string[]).map((file) => path.join(folder, file)),
    )
    .filter((file) => path.extname(file).toLowerCase() in MEDIA_TYPES)
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => !file.includes("/whatsapp/")) // copies made for WhatsApp, never a post's own file
    .sort();
}
