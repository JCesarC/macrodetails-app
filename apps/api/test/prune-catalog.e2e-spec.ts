import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ProductSchema,
  type ProductDocument,
} from '../src/modules/catalog/infrastructure/product.schema.js';
import {
  VendorSchema,
  type VendorDocument,
} from '../src/modules/vendors/infrastructure/vendor.schema.js';
import { catalogs } from '../src/seed/catalogs.js';
import { pruneCatalog } from '../src/seed/prune-catalog.js';

describe('pruneCatalog', () => {
  let connection: mongoose.Connection;
  let backupDir: string;

  beforeAll(async () => {
    const url = new URL(process.env.MONGODB_URI!);
    url.pathname = '/macrodetails-prune-test';
    connection = await mongoose.createConnection(url.toString()).asPromise();
    backupDir = await mkdtemp(join(tmpdir(), 'prune-'));
  });

  afterAll(async () => {
    await connection.dropDatabase();
    await connection.close();
    await rm(backupDir, { recursive: true, force: true });
  });

  it('backs everything up and keeps only the catalog', async () => {
    const products = connection.model<ProductDocument>('Product', ProductSchema);
    const vendors = connection.model<VendorDocument>('Vendor', VendorSchema);
    const kept = catalogs.real.products[0]!.slug;
    await products.collection.insertMany([{ slug: kept }, { slug: 'ficticio' }]);
    await vendors.collection.insertMany([{ slug: 'rellena-de-amor' }, { slug: 'inventado' }]);

    const result = await pruneCatalog({ products, vendors }, catalogs.real, backupDir);

    expect(result).toMatchObject({ products: 1, vendors: 1 });
    expect((await products.find().lean()).map((p) => p.slug)).toEqual([kept]);
    const backup = await readFile(result.backupFile, 'utf8');
    expect(backup).toContain('ficticio');
    expect(backup).toContain('inventado');
  });
});
