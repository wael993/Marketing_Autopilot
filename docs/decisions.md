# Decisions

Record each decision with date and reason.

| Date | Decision | Reason |
|---|---|---|
| 2026-12-14 | Build in 8 stages (walking → e-Porsche), see [PLAN.md](../PLAN.md) | Grow step by step, each stage usable on its own |
| 2026-12-14 | Internal company project: acts as the company's marketing department | Company has no clients yet and needs marketing |
| 2026-12-14 | Scope: auto-posting (Facebook, Instagram, more later) + answering customers (WhatsApp, Messenger) | Requested by developer |
| 2026-12-14 | Facebook first, then Instagram; customer messaging from stage 5 | Posting is lower risk than talking to customers; all are Meta, one setup |
| 2026-12-14 | Company: software solutions service provider (Dienstleister) | Defines tone and audience for the prompts |
| 2026-12-14 | Customer messages: Facebook Messenger + comments on Facebook/Instagram posts | Requested by developer; WhatsApp still open (see open-questions) |
| 2026-12-14 | Language: TypeScript (Node.js) | Developer choice |
| 2026-12-14 | Content in German and English | Developer choice |
| 2026-12-14 | AI: Claude API | Approved by developer |
| 2026-12-14 | No git repository for now | Developer choice |
| 2026-12-14 | Vision: first our own accounts; after proven success (sales, brand), manage other companies' accounts as a service (stage 7+) | Prove it on ourselves before selling it |
| 2026-12-14 | Company-specific data lives in config/data files from stage 1 | Cheap now, makes stage 7 (other companies) possible without a rewrite |
| 2026-12-14 | Node.js ≥ 23.6 runs TypeScript directly (no build step); tests with built-in `node:test` | Fewest tools and dependencies |
| 2026-12-14 | Dependencies: `@anthropic-ai/sdk` only; dev: `typescript`, `@types/node` | Official Claude SDK; type checking |
| 2026-12-14 | Model `claude-opus-5-5`, effort `medium`, server-side refusal fallback on | Current default model; enough quality for posts at moderate cost |
| 2026-12-14 | Stage 1 output: Markdown file in `output/` (not in git) | Simple to read and copy; generated content is not source |
| 2026-12-14 | Config split: `company.md` facts, `brand.md` voice/style, `faq.md` reply answers, `calendar.md` dates/rhythm | Each fact in one place; voice moved out of `company.md` |
| 2026-12-14 | Reply drafts may only use facts from `faq.md`; everything else goes to a human | No invented answers to customers |
| 2026-12-14 | The company is **Rivo**, a store management platform for shops in Syria. Replaces "software solutions service provider" | Confirmed by developer |
| 2026-12-14 | Content only in Levantine Arabic, no emojis, no hashtags. Replaces "German and English" | Rivo brand rules |
| 2026-12-14 | One caption and one visual for Facebook and Instagram | Matches the posts already made; all channels are managed at once |
| 2026-12-14 | Publish through Metricool in stages 3–4; no own Meta app and no web app for now | Rivo's Facebook and Instagram are already connected there |
| 2026-12-14 | Get everything ready first, then start posting | Developer choice |
| 2026-12-14 | The calendar holds an ordered topic list; dates and weekdays are calculated from the start date | The start date is open, and the old schedule had wrong weekdays |
| 2026-12-14 | 5 posts a week: Sat, Sun, Mon, Wed, Thu; Friday rest (proposal, adjust in `config/calendar.md`) | 20 posts in 4 weeks, the assumed limit of the free Metricool plan |
| 2026-12-14 | The project is in a git repository. Replaces "No git repository for now" | Repository exists |
| 2026-12-14 | Small local web app to see and approve posts, plain Node.js, data in `data/posts.json`. Replaces "no web app for now" | Developer wants to see everything in one place; no new dependency, database or hosting needed |
| 2026-12-14 | Phone number in posts without spaces | With spaces it appears in reverse order inside Arabic text |
| 2026-12-14 | Posts are stored in PostgreSQL (Docker, this computer only), with the `postgres` package. Replaces `data/posts.json` | Requested and approved by developer |
| 2026-12-14 | Claude schedules approved posts in Meta Business Suite through the browser, after asking for the date or using the one in the app. Replaces "Publish through Metricool" for now | Developer wants Claude to publish; Metricool needs public links for local files, and its data can be old |
| 2026-12-14 | The app is the only schedule: 25 posts and 24 story days with their dates were moved from the Excel file, which is no longer used. Posts up to 7 times a week; replaces "5 posts a week" for the first 4 weeks | Developer wants one place to work in |
| 2026-12-15 | No paid server and no Meta API for now; approved posts are scheduled in batches in Meta Business Suite through the browser | Nothing earned yet; no new costs |
| 2026-12-15 | The work is done by a company of AI employees (Claude Code subagents on Wael's subscription) with a GM, a task engine and a learning system. Replaces stages 2 and 3 as written | Wael's design, communication.md message (3) |
| 2026-12-15 | The learning rules are enforced in code (`src/company.ts`): a step is blocked until the employee confirms each new or changed lesson in its own words; submitting is refused otherwise | Prompts alone can be skipped |
| 2026-12-15 | Lessons: employee lessons run without Wael; company lessons and standards need his approval. A lesson is verified after it was applied and 3 passed steps in a row without the mistake; if the mistake comes back, it starts again | Wael's answers in communication.md |
| 2026-12-15 | One command line for the engine, `npm run -s task -- <command>`, used by agents and humans; each call is one transaction | One place for the rules; no new dependency |
| 2026-12-15 | `task:ack` takes the step too (`ack <step> <lesson> "<text>"`) | The step says which employee confirms and what "the current step" is |
| 2026-12-15 | Task status `in_review` dropped: review happens per step | Simpler; the steps already show it |
| 2026-12-15 | First-pass rate = share of finished tasks with the employee that Wael approved without changes | Matches "Wael approved without changes" in the design |
| 2026-12-15 | The review is the reviewer's verdict on the step itself; no separate reviewer steps | Approved by Wael; a separate step only repeated the check |
| 2026-12-15 | Text approval before media: posts go `text_review` → `text_ok` → media → `review` → `approved`; the code refuses media before the text is approved | Saves ElevenLabs credits; the voice is made once from approved words |
| 2026-12-15 | Posts get `task_id` (the batch that made them) and `platforms`; `posts.step_id` was not added | A batch post is worked on by several steps (text, then media) |
| 2026-12-15 | Settings are one checked JSON value in a `settings` table; the default daily mix is empty | Wael fills in the mix himself; no schema change per new setting |
| 2026-12-15 | A batch starts the day after the last batch day, at the earliest tomorrow; existing posts of a day count toward its mix | Scheduled posts stay and fill their slot |
| 2026-12-15 | The database moved to port 5435 | 5434 is used by Rivo's `store-local-pg` |
