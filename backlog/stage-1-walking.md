# Stage 1 – 🚶 Walking

**Goal:** One command writes 4 weeks of Rivo posts in Levantine Arabic into a file.
**Done when:** We would actually publish what it writes.

## Before starting
- [x] Answer the stage-1 questions (see [docs/decisions.md](../docs/decisions.md))
- [x] Fill in `config/company.md`, `config/brand.md` and `config/calendar.md` for Rivo
- [ ] Owner checks the config files
- [ ] Get an Anthropic API key and put it in `.env` (never in code)

## Tasks
- [x] Project setup: TypeScript, `package.json`, `tsconfig.json`, `.env.example`, `.gitignore`
- [x] Script: send company, brand and calendar to Claude, get 4 weeks of posts back (one caption for all channels)
- [x] Choose the start date; weekdays are calculated, not guessed
- [x] Output: save posts to a Markdown file, never overwrite an earlier plan
- [x] Error handling: unfilled config, wrong date, missing API key, API errors
- [x] Tests
- [x] README: how to run it
- [ ] First real run, then review the Levantine Arabic and tune the prompt
