import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { applyChange, listMedia, resolveMedia, type Post } from "./posts.ts";

const files = ["posts/a.png", "posts/b.png"];
const post: Post = {
  id: "2026-12-19", date: "2026-12-19", time: "14:00", topic: "t", format: "image", caption: "c", visual: "",
  media: "posts/a.png", todo: "", todoDone: false, status: "review", note: "", link: "", platforms: "both",
};

test("approves, schedules and publishes in that order only", () => {
  assert.throws(() => applyChange(post, { status: "scheduled" }, files));
  assert.throws(() => applyChange(post, { status: "published" }, files));
  const approved = applyChange(post, { status: "approved" }, files);
  const scheduled = applyChange(approved, { status: "scheduled" }, files);
  assert.equal(applyChange(scheduled, { status: "published" }, files).status, "published");
});

test("does not approve a post without media or with an open problem", () => {
  assert.throws(() => applyChange({ ...post, media: null, status: "todo" }, { status: "approved" }, files));
  assert.throws(() => applyChange({ ...post, todo: "fix" }, { status: "approved" }, files));
  assert.equal(applyChange({ ...post, todo: "fix" }, { todoDone: true, status: "approved" }, files).status, "approved");
});

test("editing an approved post cancels the approval", () => {
  const approved: Post = { ...post, status: "approved" };
  assert.equal(applyChange(approved, { caption: "new" }, files).status, "review");
  assert.equal(applyChange(approved, { media: "posts/b.png" }, files).status, "review");
  assert.equal(applyChange(approved, { caption: "c" }, files).status, "approved");
  assert.equal(applyChange({ ...approved, todo: "fix", todoDone: true }, { todoDone: false }, files).status, "review");
});

test("moving a post keeps its approval; wrong dates and times are rejected", () => {
  const moved = applyChange({ ...post, status: "approved" }, { date: "2026-12-24", time: "20:30" }, files);
  assert.deepEqual([moved.date, moved.time, moved.status], ["2026-12-24", "20:30", "approved"]);
  for (const change of [{ date: "2027-02-30" }, { date: "" }, { date: 5 }, { time: "24:00" }, { time: "8:00" }]) {
    assert.throws(() => applyChange(post, change, files), JSON.stringify(change));
  }
  assert.throws(() => applyChange({ ...post, status: "scheduled" }, { date: "2026-12-24" }, files));
});

test("a post without text is not ready; a story needs no text", () => {
  const empty: Post = { ...post, caption: "", media: null, status: "todo" };
  const withMedia = applyChange(empty, { caption: "", media: "posts/a.png" }, files);
  assert.equal(withMedia.status, "todo");
  assert.throws(() => applyChange(withMedia, { status: "approved" }, files));
  assert.equal(applyChange(withMedia, { caption: "c" }, files).status, "review");
  assert.equal(applyChange({ ...empty, format: "story" }, { media: "posts/a.png" }, files).status, "review");
});

test("a scheduled post cannot be edited", () => {
  assert.throws(() => applyChange({ ...post, status: "scheduled" }, { caption: "new" }, files));
});

test("asking for changes needs a note; adding media moves a post to review", () => {
  assert.throws(() => applyChange(post, { status: "changes" }, files));
  assert.equal(applyChange(post, { status: "changes", note: "n" }, files).status, "changes");
  assert.equal(applyChange({ ...post, media: null, status: "todo" }, { media: "posts/b.png" }, files).status, "review");
});

test("rejects invalid input", () => {
  for (const change of [{ caption: " " }, { caption: "x".repeat(2201) }, { caption: 5 }, { media: "../.env" }, { media: null }, { status: "x" }, { link: "javascript:alert(1)" }]) {
    assert.throws(() => applyChange(post, change, files), JSON.stringify(change).slice(0, 60));
  }
});

test("serves only media files inside the marketing folder", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rivo-"));
  const root = path.join(dir, "marketing");
  try {
    mkdirSync(path.join(root, "posts", "week"), { recursive: true });
    for (const file of ["marketing/posts/week/a.png", "marketing/.env", "marketing/posts/notes.md", "secret.png"]) writeFileSync(path.join(dir, file), "x");
    assert.ok(resolveMedia(root, "posts/week/a.png"));
    for (const bad of [".env", "posts/notes.md", "../secret.png", "posts/../../secret.png", path.join(dir, "secret.png"), "posts/missing.png"]) {
      assert.equal(resolveMedia(root, bad), null, bad);
    }
    assert.deepEqual(listMedia(root), ["posts/week/a.png"]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("the text is approved before media; media then moves the post to review; archived posts are locked", () => {
  const draft: Post = { ...post, media: null, status: "text_review" };
  assert.throws(() => applyChange({ ...draft, status: "todo" }, { status: "text_ok" }, files));
  assert.throws(() => applyChange(draft, { status: "approved" }, files));
  const textOk = applyChange(draft, { status: "text_ok" }, files);
  assert.equal(textOk.status, "text_ok");
  assert.equal(applyChange(textOk, { media: "posts/a.png" }, files).status, "review");
  assert.throws(() => applyChange({ ...post, status: "archived" }, { note: "x" }, files), /مؤرشف/);
});
