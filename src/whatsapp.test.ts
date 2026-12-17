import { test } from "node:test";
import assert from "node:assert/strict";
import { planDay } from "./whatsapp.ts";

const post = (id: string, time: string, format: "image" | "carousel" | "reel" | "story", media: string | null, status = "scheduled", caption = "") =>
  ({ id, time, format, caption, media, status }) as Parameters<typeof planDay>[1][number];

const media = ["posts/b/c-1.png", "posts/b/c-10.png", "posts/b/c-2.png", "posts/b/c-all.png", "posts/b/c-x.png"];

test("numbers the day's ready posts in posting order, with each carousel slide and the captions", () => {
  const plan = planDay("2026-12-16", [
    post("reel", "18:00", "reel", "videos/r.mp4", "approved", "فيديو"),
    post("story", "09:00", "story", "posts/b/s.png"),
    post("carousel", "16:00", "carousel", "posts/b/c-all.png", "published", "كاروسيل"),
    post("todo", "12:00", "image", null, "text_ok"),
    post("old", "13:00", "image", "posts/b/o.png", "archived"),
  ], media);
  assert.equal(plan.folder, "posts/whatsapp/2026-12-16");
  assert.deepEqual(plan.files, [
    { from: "posts/b/s.png", name: "01-story.png" },
    { from: "posts/b/c-1.png", name: "02-1-carousel.png" },
    { from: "posts/b/c-2.png", name: "02-2-carousel.png" },
    { from: "posts/b/c-10.png", name: "02-3-carousel.png" },
    { from: "videos/r.mp4", name: "03-reel.mp4" },
  ]);
  assert.equal(plan.text, "01 · قصة\n(بدون نص)\n\n02 · كاروسيل · 3 صور (02-1 لـ 02-3)\nكاروسيل\n\n03 · فيديو\nفيديو\n");
  assert.equal(plan.notReady, 1);
});

test("a carousel without slide files uses its own media; every day goes to posts/whatsapp/<date>", () => {
  const plan = planDay("2026-12-17", [post("c", "16:00", "carousel", "posts/x/one.png"), post("r", "18:00", "reel", "videos/r.mp4")], media);
  assert.deepEqual(plan.files.map((f) => f.name), ["01-carousel.png", "02-reel.mp4"]);
  assert.equal(planDay("2026-12-18", [post("r", "18:00", "reel", "videos/r.mp4")], media).folder, "posts/whatsapp/2026-12-18");
});
