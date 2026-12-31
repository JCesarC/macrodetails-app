import { appendFile, writeFile } from 'node:fs/promises';
import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppModule } from '../src/app.module.js';
import type { Env } from '../src/config/env.js';
import { EmbedProductsUseCase, SearchProductsUseCase } from '../src/modules/catalog/index.js';
import { RunConciergeTurnUseCase } from '../src/modules/concierge/application/run-concierge-turn.use-case.js';
import { ConciergeTurnError } from '../src/modules/concierge/domain/concierge-turn-error.js';
import { campecheDay } from '../src/modules/concierge/domain/delivery-date.js';
import { UsageCounters } from '../src/modules/usage/index.js';
import { products } from '../src/seed/data/products.js';
import { vendors } from '../src/seed/data/vendors.js';
import { SeedProductSchema, SeedVendorSchema } from '../src/seed/seed-schemas.js';
import { dropSearchIndexes, eventually } from '../test/support/search-indexes.js';
import { seedCatalog } from './catalog.js';
import { checkScenario, type TurnResult } from './checks.js';
import { gate, renderReport, summarize, type ScenarioResult } from './report.js';
import { EVAL_NOW, scenarios, type Scenario } from './scenarios.js';

/** Past this many turns in a row that could not run, the rest would fail the same way. */
const MAX_CONSECUTIVE_ERRORS = 3;

const INFRASTRUCTURE_ERRORS = ['unavailable', 'timeout', 'daily-limit'];

async function loadCatalog(app: INestApplicationContext): Promise<void> {
  const connection = app.get<Connection>(getConnectionToken());
  await dropSearchIndexes(connection.collection('products'));
  await connection.dropDatabase();
  await connection.syncIndexes();

  const inserted = await connection
    .collection('vendors')
    .insertMany(vendors.map((vendor) => SeedVendorSchema.parse(vendor)));
  const vendorIds = new Map(vendors.map(({ slug }, i) => [slug, inserted.insertedIds[i]]));
  await connection.collection('products').insertMany(
    products.map((raw) => {
      const { vendorSlug, imageAlt: _, ...product } = SeedProductSchema.parse(raw);
      const vendorId = vendorIds.get(vendorSlug);
      return { ...product, vendorId, images: [], active: true, createdAt: EVAL_NOW };
    }),
  );
  await app.get(EmbedProductsUseCase).execute();
}

/** Atlas indexes in the background: without this, the first scenarios would search half a catalog. */
async function waitForIndexes(search: SearchProductsUseCase): Promise<void> {
  await eventually(async () => {
    const found = await search.findProducts({
      q: 'regalo',
      limit: products.length,
      excludeAllergens: [],
    });
    return found.mode === 'hybrid' && found.products.length === products.length ? true : undefined;
  });
}

async function runTurn(
  useCase: RunConciergeTurnUseCase,
  { messages }: Scenario,
): Promise<TurnResult> {
  try {
    const reply = await useCase.execute(
      { messages },
      { signal: new AbortController().signal, now: EVAL_NOW },
    );
    return {
      kind: 'reply',
      message: reply.message,
      recommendations: reply.recommendations.map(({ product, reason }) => ({
        slug: product.slug,
        reason,
      })),
      followUpQuestion: reply.followUpQuestion,
    };
  } catch (error) {
    if (!(error instanceof ConciergeTurnError)) throw error;
    const { code, reason, detail } = error;
    return { kind: 'error', code: code === 'cancelled' ? 'unavailable' : code, reason, detail };
  }
}

describe('Concierge evals', () => {
  let app: INestApplicationContext;

  beforeAll(async () => {
    app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
    await loadCatalog(app);
    await waitForIndexes(app.get(SearchProductsUseCase));
  }, 180_000);

  afterAll(async () => {
    await app?.close();
  });

  it('recommends only what exists and respects the limits of the shopper', async () => {
    const useCase = app.get(RunConciergeTurnUseCase);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    const catalog = seedCatalog();
    const results: ScenarioResult[] = [];
    let errorsInARow = 0;

    for (const scenario of scenarios) {
      const { id, group } = scenario;
      if (errorsInARow === MAX_CONSECUTIVE_ERRORS) {
        results.push({ id, group, failures: [], error: 'skipped after repeated errors' });
        continue;
      }

      const result = await runTurn(useCase, scenario);
      if (result.kind === 'error' && INFRASTRUCTURE_ERRORS.includes(result.code)) {
        errorsInARow++;
        results.push({ id, group, failures: [], error: result.code });
        continue;
      }
      errorsInARow = 0;
      results.push({ id, group, failures: checkScenario(scenario, result, catalog, EVAL_NOW) });
    }

    const spentMicroUsd = await app
      .get(UsageCounters)
      .add(`spend:${campecheDay(EVAL_NOW)}`, 0, new Date(Date.now() + 60_000));
    const model =
      config.get('CONCIERGE_PROVIDER', { infer: true }) === 'fake'
        ? 'fake'
        : config.get('CONCIERGE_MODEL', { infer: true });
    const report = renderReport(results, {
      model,
      embeddings: config.get('EMBEDDINGS_PROVIDER', { infer: true }),
      costUsd: spentMicroUsd / 1_000_000,
    });

    console.log(report);
    await writeFile('evals/report.md', report);
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
    }

    expect(gate(summarize(results), model)).toEqual([]);
  });
});
