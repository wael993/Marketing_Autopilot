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
