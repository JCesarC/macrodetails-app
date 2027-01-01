import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import mongoose, { type Model } from 'mongoose';
import type { ProductDocument } from '../modules/catalog/infrastructure/product.schema.js';
import type { VendorDocument } from '../modules/vendors/infrastructure/vendor.schema.js';
import type { Catalog } from './catalogs.js';

export interface PruneResult {
  backupFile: string;
  products: number;
  vendors: number;
}

/**
 * Deletes every product and vendor that is not part of `catalog`. The whole
 * of both collections is written to an Extended JSON file first, so nothing
 * is deleted unless the backup exists.
 * @param models Product and vendor models of the target database.
 * @param catalog What must survive.
 * @param backupDir Folder for the backup file, created if missing.
 */
export async function pruneCatalog(
  models: { products: Model<ProductDocument>; vendors: Model<VendorDocument> },
  catalog: Catalog,
  backupDir: string,
): Promise<PruneResult> {
  const backup = {
    products: await models.products.find().select('+embedding').lean(),
    vendors: await models.vendors.find().lean(),
  };
  await mkdir(backupDir, { recursive: true });
  const backupFile = join(
    backupDir,
    `catalog-${new Date().toISOString().replaceAll(':', '-')}.json`,
  );
  await writeFile(backupFile, mongoose.mongo.BSON.EJSON.stringify(backup, { relaxed: false }), {
    flag: 'wx',
  });

  const products = await models.products.deleteMany({
    slug: { $nin: catalog.products.map((p) => p.slug) },
  });
  const vendors = await models.vendors.deleteMany({
    slug: { $nin: catalog.vendors.map((v) => v.slug) },
  });
  return { backupFile, products: products.deletedCount, vendors: vendors.deletedCount };
}
