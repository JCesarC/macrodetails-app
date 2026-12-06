import type { Collection } from 'mongoose';

/** Atlas Search builds indexes and syncs writes in the background. */
export const INDEX_READY_TIMEOUT_MS = 90_000;

/**
 * dropDatabase does not remove search indexes right away: Atlas drops them
 * asynchronously and keeps listing them meanwhile. Dropping them first,
 * and waiting until they are gone, gives every run a clean start.
 */
export async function dropSearchIndexes(collection: Collection): Promise<void> {
  const list = async () =>
    (await collection
      .listSearchIndexes()
      .toArray()
      .catch(() => [])) as { name: string }[];
  for (const { name } of await list()) await collection.dropSearchIndex(name);

  const deadline = Date.now() + 30_000;
  while ((await list()).length > 0) {
    if (Date.now() > deadline) throw new Error('Search indexes were not dropped in time');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

/**
 * Atlas Search indexes documents asynchronously: a write shows up in
 * $vectorSearch a few seconds later. Retries until `attempt` returns a value.
 */
export async function eventually<T>(attempt: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + INDEX_READY_TIMEOUT_MS - 5_000;
  while (Date.now() < deadline) {
    const value = await attempt();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error('The vector index did not return the products in time');
}
