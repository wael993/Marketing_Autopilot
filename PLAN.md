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

Claude schedules approved posts in Meta Business Suite through the browser, so stage 3 needs no Meta app of our own. A small local web page shows every post and its status, and is where posts are approved.

## Status per stage

| Stage | Status |
|---|---|
| 1 Walking | In progress: code and Rivo config ready; needs an API key and a quality review |
| 2 Scooter | Started: FAQ filled in, 4 weeks of posts written, approval app ready (`npm run ui`), the full schedule is in the app (25 posts, 24 story days), 10 posts have an image or video |
| 3 E-scooter | Not started; Meta Business Suite posts to Facebook and Instagram together, the upload from this computer is not tested yet |
| 4–8 | Not started |
