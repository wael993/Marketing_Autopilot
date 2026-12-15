# Marketing Autopilot

The "marketing department" for **Rivo** (ريڤو), a store management platform for shops in Syria:

- **Posts:** writes posts in Levantine Arabic and, once approved, publishes them on all our channels together.
- **Customer messages:** helps answer comments and messages.

## Vision

1. **Now:** manage our own social media accounts. Goal: more free trials and subscribers.
2. **Later (once it works for us):** manage other companies' social media accounts as a service.

Built step by step: walking → scooter → e-scooter → bike → e-bike → car → Porsche → e-Porsche.
Each stage must work on its own before the next one starts.

## Status

- Current stage: **1 – Walking** (in progress: code and Rivo config ready, needs an API key and a quality review)
- Nothing is published by this project yet.

## Project structure

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Roadmap: all 8 stages, goals and "done when" criteria |
| [backlog/](backlog/) | Tasks per stage, one file per stage |
| [docs/](docs/) | Principles, decisions, open questions, [Meta setup](docs/meta-setup.md) |
| [config/](config/) | Inputs: [company.md](config/company.md) (facts), [brand.md](config/brand.md) (voice), [faq.md](config/faq.md) (answers for replies), [calendar.md](config/calendar.md) (topics, rhythm) |
| [db/](db/) | [schema.sql](db/schema.sql): database tables. `posts`: the schedule, every planned post and story day with its date, text, file and status. `old_posts`: older Facebook posts, copied from Metricool. The company tables: employees, tasks and their steps, mistakes, lessons and their progress, retros, and the `performance` view |
| [src/](src/) | Code |
| [.claude/agents/](.claude/agents/) | The AI employees, one file each (so far: the general manager `gm`) |
| `output/` | Generated posts (not in git) |

Designs, videos and the brand guidelines live outside this repo, in the `marketing` folder next to it.

## Tech

- TypeScript (Node.js)
- Claude API (Anthropic)
- PostgreSQL 18 in Docker ([docker-compose.yml](docker-compose.yml)), only reachable from this computer
- Local web page without a framework ([server.ts](src/server.ts), [ui.html](src/ui.html)); only reachable from this computer
- Meta Business Suite in the browser for publishing (from stage 3), done by Claude after approval
- Content in Levantine Arabic

## Setup

Requires Node.js 23.6 or newer (runs TypeScript directly, no build step) and Docker Desktop.

```bash
npm install
cp .env.example .env   # then put the ANTHROPIC_API_KEY in .env
```

Create `.env.db` with one line, `POSTGRES_PASSWORD=` and a long random password, before the first `npm run ui`.
The database is created on that first start; later changes to `db/schema.sql` must be applied by hand.

All posts are only in the database, not in git. Run `npm run backup` regularly and keep a copy of `output/backup.sql` somewhere else.

Check the files in [config/](config/): everything the posts say comes from there.

## Usage

Post status in the app: needs work → waiting for approval → approved → scheduled → published.
The app does not publish anything itself. Editing an approved post cancels its approval.
Finished images and videos go in `marketing/posts` or `marketing/videos`; then choose the file in the post.
`npm run generate` writes a Markdown draft; its posts are not added to the app automatically yet.

```bash
npm run ui                        # starts the database and the app: see, edit and approve posts at http://localhost:4400
npm run backup                    # saves the database in output/backup.sql (replaces the last backup)
npm run generate                  # 4 weeks of posts from today, saved in output/
npm run generate -- 2027-01-04    # the same, from a chosen start date
npm test                          # unit tests, and a database test (the database must be running)
npm run typecheck                 # TypeScript check
npm run -s task                   # the task engine: lists its commands (start, ack, submit, review, ...)
```

### The company
Wael creates a task in the app (tab «المهام»), then asks Claude Code to run the general manager on it.
The GM saves the steps; each employee starts a step with `npm run -s task -- start <step>` and ends it with `submit`.
A step stays blocked until the employee confirms every new or changed lesson in its own words (`ack`); this is checked in code ([src/company.ts](src/company.ts)), not in the prompts.
The app shows the tasks, the company lessons and standards waiting for Wael's approval, and each employee's performance.
«جهّز دفعة» (tab «المهام») makes the empty posts of the next days from the settings (tab «الإعدادات») and a task for the GM.
Post status: needs work → text waiting for approval → text approved → (image or video made) → waiting for approval → approved → scheduled → published. Old ideas are archived.
