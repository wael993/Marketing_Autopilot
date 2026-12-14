# Stage 1 – 🚶 Walking

**Goal:** Company description in; Claude writes a week of Facebook/Instagram posts into a file. Posted manually.
**Done when:** We would actually publish what it writes.

## Before starting
- [x] Answer the stage-1 questions (see [docs/decisions.md](../docs/decisions.md))
- [ ] Fill in `config/company.md` (postponed; questions in [docs/open-questions.md](../docs/open-questions.md))
- [ ] Get a company Anthropic API key and put it in `.env` (never in code)

## Tasks
- [x] Project setup: TypeScript, `package.json`, `tsconfig.json`, `.env.example`, `.gitignore`
- [x] Input: short company description (text file)
- [x] Script: send description to Claude, get 7 posts back (Facebook + Instagram versions, German + English)
- [x] Output: save posts to a Markdown file
- [x] Error handling: missing API key, API errors
- [x] One small test
- [x] README: how to run it
- [ ] Review the output quality and tune the prompt
