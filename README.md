# MacroDetails

> An AI gift concierge on top of a curated marketplace of local artisans. Launch city: Campeche, Mexico.

[![CI](https://github.com/JCesarC/macrodetails-app/actions/workflows/ci.yml/badge.svg)](https://github.com/JCesarC/macrodetails-app/actions/workflows/ci.yml)
[![Concierge evals: 30/30](https://img.shields.io/badge/concierge_evals-30%2F30-brightgreen)](#latest-result)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![NestJS 12](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs)

**[Live catalog](https://macrodetails-app.vercel.app)** · **[API docs](https://macrodetails-app-fd18.vercel.app/api/docs)** · **[Architecture](#architecture)** · **[Evals](#concierge-evals)** · **[Roadmap](docs/ROADMAP.md)**

Tell the concierge who the gift is for, how much you want to spend, when you need it and what they cannot eat. It recommends gifts from the catalog (flowers, desserts, chocolates, personalized pieces) and every product it shows is checked in code against those limits. The UI is in Spanish; vendors and products are fictional.

## Demo

> **Pending:** a GIF of the concierge and a 2–3 minute video ([script](docs/DEMO_SCRIPT.md)).

## Status

| Part                                                                        | Status                             |
| --------------------------------------------------------------------------- | ---------------------------------- |
| Catalog and storefront: browse, filters, search, product detail, live price | ✅ Live                            |
| Hybrid search (vector + text)                                               | ✅ Live                            |
| Concierge: agent, chat UI, guardrails, evals                                | ✅ Built, off in production so far |
| Checkout and orders: delivery slots, Stripe test mode                       | ⏳ Planned (v0.2)                  |

## Architecture

```mermaid
flowchart LR
  shopper([Shopper]) --> web[Next.js web<br/>Vercel]
  web -- "REST + server-sent events" --> api
  subgraph api [NestJS API on Vercel Functions]
    guard[Enabled switch<br/>and per-IP rate limit] --> agent[Agent loop<br/>and daily budget]
    agent --> tools[Tools: search_catalog,<br/>get_product, check_availability]
    agent --> ground[Grounding check]
    tools --> search[Hybrid search, RRF]
  end
  agent <--> claude[Claude API]
  search --> voyage[Voyage embeddings]
  search --> atlas[(MongoDB Atlas<br/>vector + text indexes)]
  guard --> atlas
  api -. media .-> s3[(Private S3)]
  s3 --> cdn[CloudFront, OAC] -.-> shopper
```

`packages/contracts` holds the Zod schemas that the web and the API share; the OpenAPI document is generated from them. The API is a modular monolith with hexagonal modules: the model, the embeddings, storage and the database sit behind ports, so tests and CI run without keys.

### One concierge turn

1. The request passes the on/off switch and the rate limit, then reserves part of the daily budget.
2. Claude searches the catalog with tools, in a loop written for this project: at most 6 model calls and 60 seconds. The browser receives each step as a server-sent event.
3. It answers with a structured reply: the gifts, one reason each, and the limits it understood (budget, allergens, date).
4. Code checks every gift against the products the tools returned and those limits. A gift that fails gets one correction round and is dropped if it still fails.
5. The reservation is replaced with the real cost, and one log line records model, tokens, cost and duration, without what the shopper wrote.

## Decisions

| Decision                                                    | Why                                                                                                                            | Trade-off                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Own agent loop on `@anthropic-ai/sdk`, no agent framework   | Guardrails, cost, logging and evals stay in code I control                                                                     | Retries, limits and errors are mine to maintain                                                    |
| Budget, allergens and date are exact filters, not semantics | Embeddings do not understand negation: "no nuts" is close to "nuts"                                                            | The model still has to notice the limit in the message; evals check it with limits written by hand |
| Vectors in Atlas, next to the products                      | No second database to sync                                                                                                     | Tied to Atlas Search                                                                               |
| Rank fusion (RRF) in the application                        | `$rankFusion` needs MongoDB 8.1 and the local image is 8.0                                                                     | Two queries per search                                                                             |
| Text-only search when embeddings fail                       | A slow or rate-limited provider does not break search                                                                          | Worse results for queries by meaning                                                               |
| API on Vercel Functions                                     | No servers to run for a demo; the [Dockerfile](https://github.com/JCesarC/macrodetails-app/pull/16) for a move to AWS is ready | Cold starts and function time limits                                                               |

### Guardrails and cost

- Off unless `CONCIERGE_ENABLED=true`.
- 5 messages per minute and 40 per day per address (stored hashed), and USD 1 per day for all shoppers together. All three are configurable and counted in MongoDB.
- The public search endpoint takes 20 requests per minute and 100 per day per address, because each one asks for a paid embedding.
- No checkout tool: the agent cannot order or charge.
- Replies with links or contact details are rejected.
- One eval run of 30 scenarios cost $0.021 in model tokens with `claude-haiku-5-5`.

## Lessons learned

- **A prompt rule is not a guarantee.** The first real eval run failed because four replies wrote peso amounts. Limits that must hold are enforced in code.
- **Test with the real catalog, not only with scenarios.** A manual trial showed the same three gifts from one artisan twice in a row. The fix was a prompt rule plus ordering search results for variety, which is testable without a model.
- **Judge the evals with code.** No model grades another, so a failure points to a specific broken rule.

## Stack

| Layer     | Technology                                                          |
| --------- | ------------------------------------------------------------------- |
| Web       | Next.js 16 (App Router, Cache Components), React 19, Tailwind CSS 4 |
| API       | NestJS 12 (ESM), Mongoose 9, Zod 4, OpenAPI (Swagger UI)            |
| AI        | Claude (`@anthropic-ai/sdk`), Voyage embeddings                     |
| Data      | MongoDB Atlas (Vector Search)                                       |
| Contracts | `@macrodetails/contracts`: Zod schemas shared by the web and API    |
| Cloud     | Vercel (web and API), AWS S3 + CloudFront (media) with CDK          |
| Quality   | Vitest, Supertest, oxlint, ESLint, Prettier, GitHub Actions         |
| Monorepo  | pnpm workspaces + Turborepo                                         |

## Structure

```
apps/
  web/        Next.js: storefront and concierge chat
  api/        NestJS: modular monolith with hexagonal modules
packages/
  contracts/  shared Zod schemas and types
  config/     shared TypeScript configuration
infra/        AWS CDK: private S3 bucket + CloudFront for images
docs/
  ROADMAP.md      milestones, backlog and status
  DEMO_SCRIPT.md  script of the video walkthrough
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
- Concierge: http://localhost:3000/concierge, off by default. In `apps/api/.env` set `CONCIERGE_ENABLED=true` with `ANTHROPIC_API_KEY`, or with `CONCIERGE_PROVIDER=fake` to try it offline.

To use MongoDB Atlas instead of the local container, change `MONGODB_URI` in `apps/api/.env`.

With `VOYAGE_API_KEY` set in `apps/api/.env`, the seed also embeds the products for semantic search; without it the seed skips that step. Run `pnpm --filter @macrodetails/api embed` to embed again after changing products.

`seed` loads fictional demo data. Deployed environments load the partner catalog with `pnpm --filter @macrodetails/api seed --catalog=real`, which needs a photo for every product in `apps/api/seed-assets/products/<slug>/` (or `SEED_ASSETS_DIR`). Adding `--replace` deletes every other product and vendor after writing a backup to `apps/api/seed-backups/` (or `SEED_BACKUP_DIR`).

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

A run passes when no hard limit is broken and at least 80% of the scenarios pass. It needs a local MongoDB (`pnpm infra:up`), because it wipes its own `-evals` database, and an `ANTHROPIC_API_KEY` in `apps/api/.env`. `CONCIERGE_PROVIDER=fake` checks the harness offline without spending. A run stops spending at `EVALS_BUDGET_USD` (0.50 by default). In CI, a pull request that changes the concierge or its evals gets a free dry run. The real model runs only when the workflow is started by hand (`gh workflow run concierge-evals.yml --ref <branch>`), at most ten times in total.

### Latest result

Run with the real model on December 31, 2026 ([run](https://github.com/JCesarC/macrodetails-app/actions/runs/53027282900)):

| Model              | Scenarios passed | Model cost | Embeddings |
| ------------------ | ---------------- | ---------- | ---------- |
| `claude-haiku-5-5` | 30 of 30 (100%)  | $0.0215    | offline    |

The run passed the gate, and so did [the one before it](https://github.com/JCesarC/macrodetails-app/actions/runs/53027258012), with the same code and the same result. The model is not deterministic: the version before the last fixes scored 30, 30 and [28](https://github.com/JCesarC/macrodetails-app/actions/runs/53025731411), so a later run can score lower. The cost is computed from the token counts, and search used offline embeddings instead of Voyage, so relevance in production may differ.

The first run, on December 27, scored 24 of 30 ([run](https://github.com/JCesarC/macrodetails-app/actions/runs/52189058755)). The concierge, the scenarios and the price rule changed in between, so the two numbers do not measure a single improvement.

## Conventions

- **Code in English:** identifiers, test names, logs and error messages. See [CONTRIBUTING.md](CONTRIBUTING.md).
- **UI copy outside the code:** dictionaries live in `apps/web/src/i18n/messages/<locale>/<namespace>.json` and are read with `getMessages()`. `es-MX` ships today; another locale is a new folder with the same keys.
