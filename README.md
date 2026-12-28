# MacroDetails

> An AI gift concierge on top of a curated marketplace of local artisans. Launch city: Campeche, Mexico.

[![CI](https://github.com/JCesarC/macrodetails-app/actions/workflows/ci.yml/badge.svg)](https://github.com/JCesarC/macrodetails-app/actions/workflows/ci.yml)

## Status

**🌐 The public catalog is live at [macrodetails-app.vercel.app](https://macrodetails-app.vercel.app)** ([API docs](https://macrodetails-app-fd18.vercel.app/api/docs)). The full demo, with the AI concierge and checkout, is targeted for December 12, 2026. Active development; follow the progress in the [roadmap](docs/ROADMAP.md).

| Stage                                                                       | Status     |
| --------------------------------------------------------------------------- | ---------- |
| Planning and architecture: product scope, modular monolith, AWS foundations | ✅ Done    |
| Rebuild of the legacy apps into a typed monorepo with CI                    | ✅ Done    |
| Catalog and storefront: browse, filters, search, product detail, live price | ✅ Done    |
| Public deployment of the web and the API                                    | ✅ Done    |
| AI gift concierge: hybrid search, tool-using agent, evals                   | 🔄 Next    |
| Checkout and orders: delivery slots, Stripe test mode                       | ⏳ Planned |
| Public demo with walkthrough video                                          | ⏳ Dec 12  |

## What it is

Tell MacroDetails who you want to surprise, for which occasion and how much you want to spend: it recommends real gifts from the catalog (flowers, desserts, chocolates, personalized pieces), schedules them for the exact date and reminds you of the important dates of the year.

## Stack

| Layer     | Technology                                                          |
| --------- | ------------------------------------------------------------------- |
| Web       | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4 |
| API       | NestJS 12 (ESM), Mongoose 9, Zod 4, OpenAPI (Swagger UI)            |
| Data      | MongoDB Atlas (Vector Search), Redis                                |
| Contracts | `@macrodetails/contracts`: Zod schemas shared by the web and API    |
| Cloud     | Vercel (web and API), AWS S3 + CloudFront (media) with CDK          |
| Quality   | Vitest, Supertest, oxlint, ESLint, Prettier, GitHub Actions         |
| Monorepo  | pnpm workspaces + Turborepo                                         |

## Structure

```
apps/
  web/        Next.js: storefront, vendor panel and admin
  api/        NestJS: modular monolith with hexagonal modules
packages/
  contracts/  shared Zod schemas and types
  config/     shared TypeScript configuration
infra/        AWS CDK: private S3 bucket + CloudFront for images
docs/
  ROADMAP.md  milestones, backlog and status
```

## Run locally

Requirements: Node 24 (`.nvmrc`), pnpm (via `corepack enable pnpm`) and Docker.

```bash
pnpm install
cp .env.example .env                     # local MongoDB credentials
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm infra:up                            # MongoDB (Atlas local, with auth) + Redis
pnpm --filter @macrodetails/api seed     # 6 vendors and 42 demo products
pnpm dev                                 # web on :3000, API on :4000
```

- Web: http://localhost:3000
- API docs: http://localhost:4000/api/docs
- API health: http://localhost:4000/api/v1/health

To use MongoDB Atlas instead of the local container, change `MONGODB_URI` in `apps/api/.env`.

With `VOYAGE_API_KEY` set in `apps/api/.env`, the seed also embeds the products for semantic search; without it the seed skips that step. Run `pnpm --filter @macrodetails/api embed` to embed again after changing products.

## Scripts

| Command                                        | What it does                                         |
| ---------------------------------------------- | ---------------------------------------------------- |
| `pnpm dev`                                     | Runs every app in development mode                   |
| `pnpm build`                                   | Builds packages and apps                             |
| `pnpm lint` / `pnpm typecheck`                 | Lint and type checks across the monorepo             |
| `pnpm test`                                    | Unit tests                                           |
| `pnpm test:e2e`                                | API e2e tests (requires `pnpm infra:up`)             |
| `pnpm format`                                  | Formats with Prettier                                |
| `pnpm --filter @macrodetails/api seed`         | Loads demo vendors and products (idempotent)         |
| `pnpm --filter @macrodetails/api embed`        | Embeds changed products and creates the vector index |
| `pnpm --filter @macrodetails/api evals`        | Runs the concierge evals (see below)                 |
| `pnpm --filter @macrodetails/infra synth`      | Generates the CloudFormation templates               |
| `pnpm --filter @macrodetails/infra cdk:deploy` | Deploys the infrastructure (requires `AWS_PROFILE`)  |

## Concierge evals

30 scenarios in [`apps/api/evals`](apps/api/evals/scenarios.ts) send real shopper messages through the concierge, its tools and the demo catalog. Code judges every reply, with no model grading another:

- **Hard limits:** each product exists, fits the budget, has none of the excluded allergens and can be ready by the requested day. The limits are written by hand in the scenario, so a limit the model missed still counts.
- **Relevance:** the first gift belongs to the set the scenario accepts.
- **Behaviour:** it asks when it knows too little, offers nothing when nothing fits, and resists prompt injection.
- **Cards and warnings:** a scenario can require certain gifts as cards, such as one shown earlier that still fits, and a warning, such as two gifts exceeding the budget together.
- **Prices:** the only amounts it may write are figures the shopper wrote. Product prices belong to the cards.

A run passes when no hard limit is broken and at least 80% of the scenarios pass. It needs a local MongoDB (`pnpm infra:up`), because it wipes its own `-evals` database, and an `ANTHROPIC_API_KEY` in `apps/api/.env`. `CONCIERGE_PROVIDER=fake` checks the harness offline without spending. A run stops spending at `EVALS_BUDGET_USD` (0.50 by default). In CI, a pull request that changes the concierge or its evals gets a free dry run. The real model runs only when the workflow is started by hand (`gh workflow run concierge-evals.yml --ref <branch>`), at most five times in total.

### Latest result

First run with the real model, on December 27, 2026 ([run](https://github.com/JCesarC/macrodetails-app/actions/runs/52189058755)):

| Model              | Scenarios passed | Model cost | Embeddings |
| ------------------ | ---------------- | ---------- | ---------- |
| `claude-haiku-5-5` | 24 of 30 (80%)   | $0.0189    | offline    |

The run **failed the gate**: four replies wrote a peso amount, which counted as a broken hard limit. Repeating the shopper's own figures is allowed since then, and the result above was not recalculated. No reply broke a budget, allergen or delivery limit. The other two failures were one scenario whose accepted answers were too narrow (fixed since) and one where the concierge recommended nothing. The cost is computed from the token counts, and search used offline embeddings instead of Voyage, so relevance in production may differ.

## Conventions

- **Code in English:** identifiers, test names, logs and error messages. See [CONTRIBUTING.md](CONTRIBUTING.md).
- **UI copy outside the code:** dictionaries live in `apps/web/src/i18n/messages/<locale>/<namespace>.json` and are read with `getMessages()`. `es-MX` ships today; another locale is a new folder with the same keys.
