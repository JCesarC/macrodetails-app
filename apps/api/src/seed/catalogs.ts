import { products as demoProducts } from './data/products.js';
import { products as rellenaProducts } from './data/rellena/products.js';
import { vendors as rellenaVendors } from './data/rellena/vendors.js';
import { vendors as demoVendors } from './data/vendors.js';
import type { SeedProduct, SeedVendor } from './seed-schemas.js';

export interface Catalog {
  vendors: SeedVendor[];
  products: SeedProduct[];
}

/** `demo` is fictional data for development and evals; `real` is what partners sell. */
export const catalogs = {
  demo: { vendors: demoVendors, products: demoProducts },
  real: { vendors: rellenaVendors, products: rellenaProducts },
} satisfies Record<string, Catalog>;

export function selectCatalog(name: string): Catalog {
  if (name !== 'demo' && name !== 'real') {
    throw new Error(`Unknown catalog "${name}": use "demo" or "real"`);
  }
  return catalogs[name];
}
