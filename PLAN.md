# Plan

Marketing for **Rivo** (ريڤو), the store management platform for shops in Syria. Two tracks grow together:
- **Posts** – write posts once and publish them on all our channels together (Facebook and Instagram first).
- **Messages** – answer customers in comments, Messenger and WhatsApp.

**Goal of everything:** shop owners message us on WhatsApp, start the free trial, and subscribe.

**Vision:** stages 1–6 run for Rivo. When it brings us subscribers, stages 7–8 open it to other companies (we manage their accounts as a service).

Rule: every stage must be usable on its own before the next one starts.
Tasks for each stage live in [backlog/](backlog/).

| # | Stage | Posts | Messages | Done when |
|---|---|---|---|---|
| 1 | 🚶 Walking | One command writes 4 weeks of posts in Levantine Arabic from the Rivo config files. | – | We would actually publish what it writes. |
| 2 | 🛴 Scooter | Every post of the first 4 weeks has its approved caption and finished image or video. | Script drafts a reply to a pasted message or comment, using only the FAQ. | 4 weeks of posts are ready to schedule, and reply drafts are good. |
| 3 | 🛵 E-scooter | **Go live:** approved posts are scheduled by Claude in **Meta Business Suite** on Facebook and Instagram together. | Answered by hand, with reply drafts. | A week of posts goes out on both channels without copy-paste. |
| 4 | 🚲 Bike | More channels from the same plan (e.g. TikTok, YouTube), connected in Metricool. | – | One approved plan goes out on all our channels. |
| 5 | ⚡🚲 E-bike | Weekly report from Metricool numbers: what performs, and how many WhatsApp messages and trials came in. | **Inbox:** messages and comments arrive in one place, AI drafts a reply, a human sends it. | We know which posts bring trials, and every message is answered from one inbox. |
| 6 | 🚗 Car | Learning loop: uses the numbers to write better posts. A/B tests. | **Auto-answer** simple FAQ questions; anything else is handed to a human. | Simple questions get answered within minutes, day and night. |
| 7 | 🏎️ Porsche | Production-ready + **other companies**: each client company gets its own brand profile, connected accounts, approvers and reports. Hosting, monitoring, logins and roles, backups, security and GDPR review, billing. | Same per client company, plus conversation history per customer. | The first external client company is managed successfully. |
| 8 | ⚡🏎️ E-Porsche | Full autopilot for us and all client companies: give a goal ("50 trials this month"); an agent plans, runs, measures and adjusts campaigns within set limits. Ad budget only if we change the ads rule in [principles.md](docs/principles.md). | Qualifies leads from conversations and passes them to sales. | It reaches a goal with humans only approving the guardrails. |

## The company (replaces stages 2 and 3 as written above)

From 2026-12-15 the work is done by **a small company of AI employees** (Claude Code subagents, on Wael's subscription, no API bill).
Wael is the CEO: he creates tasks, approves results, company lessons and standards. The general manager (`gm`) plans each task and reports to him.
A task engine in code makes every step start with the employee's new lessons and refuses work until they are understood.
Full design: [communication.md](communication.md), messages (3) and (4). Tasks: [backlog/company.md](backlog/company.md).

| # | Build step | Status |
|---|---|---|
| 1 | Engine + GM + learning tables with the hard block; app pages: tasks, company lessons, performance | Done, tested with a dummy task |
| 2 | Creation + Quality (writer, designer, editor, reviewer), settings page, the «جهّز دفعة» batch as a task; archive the old unscheduled posts after Wael's yes | Built; waiting for Wael's settings, the standards and the archive |
| 3 | Learning employee + retro | – |
| 4 | Publisher (Meta Business Suite in the browser) | – |
| 5 | Research (ideas from the Rivo user guide) | – |
| 6 | Development + Analytics, once posts are published | – |

Claude schedules approved posts in Meta Business Suite through the browser, so stage 3 needs no Meta app of our own. A small local web page shows every post and its status, and is where posts are approved.

## Status per stage

| Stage | Status |
|---|---|
| 1 Walking | In progress: code and Rivo config ready; needs an API key and a quality review |
| 2 Scooter | Replaced by the company build steps above. Before that: FAQ filled in, 4 weeks of posts written, approval app ready (`npm run ui`), the full schedule is in the app (25 posts, 24 story days), 10 posts have an image or video |
| 3 E-scooter | Replaced by the company build steps above. Meta Business Suite scheduling from this computer works (posts of 15–20 Dec 2026 scheduled by Claude) |
| 4–8 | Not started |
