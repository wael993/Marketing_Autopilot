# Marketing Autopilot

An internal "marketing department" for our company, a software solutions service provider (Dienstleister):

- **Posts:** writes and publishes posts on Facebook, Instagram and other channels automatically.
- **Customer messages:** answers customers on Facebook Messenger and in comments on our Facebook/Instagram posts.

## Vision

1. **Now:** manage our own social media accounts. Goal: more sales and a stronger brand on the market.
2. **Later (once it works for us):** manage other companies' social media accounts as a service.

Built step by step: walking → scooter → e-scooter → bike → e-bike → car → Porsche → e-Porsche.
Each stage must work on its own before the next one starts.

## Status

- Current stage: **1 – Walking** (in progress: code ready, needs company description + API key)

## Project structure

| Path | Content |
|---|---|
| [PLAN.md](PLAN.md) | Roadmap: all 8 stages, goals and "done when" criteria |
| [backlog/](backlog/) | Tasks per stage, one file per stage |
| [docs/](docs/) | Principles, decisions, open questions, [Meta setup](docs/meta-setup.md) |
| [config/](config/) | Inputs: [company.md](config/company.md) (facts), [brand.md](config/brand.md) (voice), [faq.md](config/faq.md) (answers for replies), [calendar.md](config/calendar.md) (dates, rhythm) |
| [src/](src/) | Code |
| `output/` | Generated posts (not in git) |

## Tech

- TypeScript (Node.js)
- Claude API (Anthropic)
- Content in German and English

## Setup

Requires Node.js 23.6 or newer (runs TypeScript directly, no build step).

```bash
npm install
cp .env.example .env   # then put the company's ANTHROPIC_API_KEY in .env
```

Fill in [config/company.md](config/company.md) (remove the `TODO` line).

## Usage

```bash
npm run generate    # writes output/posts-YYYY-MM-DD.md (7 days, FB + IG, DE + EN)
npm test            # unit tests
npm run typecheck   # TypeScript check
```
