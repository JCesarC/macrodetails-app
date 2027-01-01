import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { AppModule } from '../app.module.js';
import { logReport } from '../commands/embed-products.js';
import { EmbedProductsUseCase } from '../modules/catalog/index.js';
import { EmbeddingsNotConfiguredError } from '../modules/embeddings/index.js';
import {
  PRODUCT_MODEL,
  type ProductDocument,
} from '../modules/catalog/infrastructure/product.schema.js';
import { ObjectStorage, StorageNotConfiguredError } from '../modules/storage/index.js';
import {
  VENDOR_MODEL,
  type VendorDocument,
} from '../modules/vendors/infrastructure/vendor.schema.js';
import { selectCatalog, type Catalog } from './catalogs.js';
import { seedPhotoKey } from './photo-key.js';
import { pruneCatalog } from './prune-catalog.js';
import { SeedProductSchema, SeedVendorSchema } from './seed-schemas.js';

const API_DIR = join(import.meta.dirname, '..', '..');
const ASSETS_DIR = process.env.SEED_ASSETS_DIR ?? join(API_DIR, 'seed-assets', 'products');
const BACKUP_DIR = process.env.SEED_BACKUP_DIR ?? join(API_DIR, 'seed-backups');
const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
};

/**
 * Idempotent seed: upserts vendors and products by slug. `--catalog=real` loads
 * partner data and requires a photo for every product. `--replace` then deletes
 * everything outside that catalog, after backing it up.
 * Photos placed in seed-assets/products/<product-slug>/ are uploaded to the
 * media bucket when storage is configured; otherwise existing images are kept.
 * Products whose text changed are embedded again when embeddings are configured.
 */
async function main() {
  const logger = new Logger('Seed');
  const { values } = parseArgs({
    options: {
      catalog: { type: 'string', default: 'demo' },
      replace: { type: 'boolean', default: false },
    },
  });
  const catalog = selectCatalog(values.catalog);
  if (values.catalog === 'real') await requirePhotos(catalog);
  const { vendors, products } = catalog;
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });

  try {
    const vendorModel = app.get<Model<VendorDocument>>(getModelToken(VENDOR_MODEL), {
      strict: false,
    });
    const productModel = app.get<Model<ProductDocument>>(getModelToken(PRODUCT_MODEL), {
      strict: false,
    });
    const storage = app.get(ObjectStorage, { strict: false });

    const vendorIds = new Map<string, unknown>();
    for (const raw of vendors) {
      const vendor = SeedVendorSchema.parse(raw);
      const doc = await vendorModel.findOneAndUpdate({ slug: vendor.slug }, vendor, {
        upsert: true,
        returnDocument: 'after',
      });
      vendorIds.set(vendor.slug, doc._id);
    }
    logger.log(`Vendors upserted: ${vendorIds.size}`);

    let withPhotos = 0;
    for (const raw of products) {
      const { vendorSlug, imageAlt, ...product } = SeedProductSchema.parse(raw);
      const vendorId = vendorIds.get(vendorSlug);
      if (!vendorId)
        throw new Error(`Product "${product.slug}" references unknown vendor "${vendorSlug}"`);

      const images = await uploadPhotos(storage, product.slug, imageAlt, logger);
      if (images) withPhotos++;

      await productModel.updateOne(
        { slug: product.slug },
        {
          $set: { ...product, vendorId, active: true, ...(images && { images }) },
          $setOnInsert: images ? {} : { images: [] },
        },
        { upsert: true },
      );
    }
    if (values.replace) {
      const pruned = await pruneCatalog(
        { products: productModel, vendors: vendorModel },
        catalog,
        BACKUP_DIR,
      );
      logger.log(
        `Removed ${pruned.products} products and ${pruned.vendors} vendors. Backup: ${pruned.backupFile}`,
      );
    }
    await productModel.syncIndexes();
    logger.log(`Products upserted: ${products.length} (${withPhotos} with new photos)`);

    await embedProducts(app.get(EmbedProductsUseCase, { strict: false }), logger);
  } finally {
    await app.close();
  }
}

async function photoFiles(slug: string): Promise<string[]> {
  return (await readdir(join(ASSETS_DIR, slug)).catch(() => []))
    .filter((file) => extname(file).toLowerCase() in CONTENT_TYPES)
    .sort();
}

async function requirePhotos({ products }: Catalog): Promise<void> {
  const missing = [];
  for (const { slug } of products) {
    if ((await photoFiles(slug)).length === 0) missing.push(slug);
  }
  if (missing.length > 0) {
    throw new Error(`No photos in ${ASSETS_DIR} for: ${missing.join(', ')}`);
  }
}

async function embedProducts(useCase: EmbedProductsUseCase, logger: Logger): Promise<void> {
  try {
    logReport(logger, await useCase.execute());
  } catch (error) {
    if (!(error instanceof EmbeddingsNotConfiguredError)) throw error;
    logger.warn(`Skipping embeddings: ${error.message}`);
  }
}

async function uploadPhotos(
  storage: ObjectStorage,
  slug: string,
  alt: string,
  logger: Logger,
): Promise<{ url: string; alt: string }[] | null> {
  const dir = join(ASSETS_DIR, slug);
  const files = await photoFiles(slug);
  if (files.length === 0) return null;

  try {
    const images = [];
    for (const file of files) {
      const body = await readFile(join(dir, file));
      const { publicUrl } = await storage.putObject({
        key: seedPhotoKey(slug, file, body),
        body,
        contentType: CONTENT_TYPES[extname(file).toLowerCase()]!,
      });
      images.push({ url: publicUrl, alt });
    }
    return images;
  } catch (error) {
    if (error instanceof StorageNotConfiguredError) {
      logger.warn(`Skipping photos for "${slug}": ${error.message}`);
      return null;
    }
    throw error;
  }
}

await main();
