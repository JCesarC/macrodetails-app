import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { EmbedProductsUseCase, type EmbedProductsReport } from '../modules/catalog/index.js';

/**
 * Embeds the products whose text changed and makes sure the vector search
 * index exists. Safe to run any number of times: unchanged products are skipped.
 */
async function main() {
  const logger = new Logger('EmbedProducts');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });
  try {
    logReport(logger, await app.get(EmbedProductsUseCase).execute());
  } finally {
    await app.close();
  }
}

export function logReport(logger: Logger, report: EmbedProductsReport): void {
  logger.log(
    `Embeddings with ${report.model}: ${report.embedded} embedded, ${report.skipped} unchanged ` +
      `(${report.total} active products). Vector index product_vector: ${report.vectorIndex}.`,
  );
  if (report.vectorIndex !== 'unchanged') {
    logger.log(
      'Atlas builds the index in the background: wait until it is READY before searching.',
    );
  }
}

if (import.meta.main) await main();
