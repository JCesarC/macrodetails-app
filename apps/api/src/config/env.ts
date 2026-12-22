import { z } from 'zod';

/**
 * API environment variables, validated at startup: if anything is missing
 * the app refuses to boot and the error names the exact variable to fix.
 */
/** Treats `KEY=` (empty) in .env files the same as an unset variable. */
const emptyAsUndefined = (value: unknown) => (value === '' ? undefined : value);

const MONGODB_DATABASE_NAME = /^mongodb(?:\+srv)?:\/\/[^/]+\/[^/?]+/;

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z
    .string()
    .regex(
      MONGODB_DATABASE_NAME,
      'must include the database name after the host, e.g. mongodb+srv://user:password@cluster.mongodb.net/macrodetails',
    ),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  AWS_REGION: z.string().default('us-east-2'),
  /** Media bucket and the CDN in front of it. Optional: without them storage is disabled. */
  MEDIA_BUCKET: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  MEDIA_BASE_URL: z.preprocess(emptyAsUndefined, z.url().optional()),
  /** `fake` embeds offline and deterministically, for tests and CI. */
  EMBEDDINGS_PROVIDER: z.enum(['voyage', 'fake']).default('voyage'),
  /** Voyage model API key created in Atlas. Optional: without it embeddings are disabled. */
  VOYAGE_API_KEY: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
  VOYAGE_BASE_URL: z.url().default('https://ai.mongodb.com/v1'),
  EMBEDDING_MODEL: z.string().min(1).default('voyage-4'),
  /** Must match `numDimensions` of the vector search index. */
  EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1024),
  /** Off by default: every request to the concierge costs money. */
  CONCIERGE_ENABLED: z.preprocess(emptyAsUndefined, z.stringbool().default(false)),
  /** `fake` answers offline with search results, for tests, CI and web development. */
  CONCIERGE_PROVIDER: z.enum(['anthropic', 'fake']).default('anthropic'),
  CONCIERGE_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  /** Optional: without it the concierge answers every turn with an error. */
  ANTHROPIC_API_KEY: z.preprocess(emptyAsUndefined, z.string().min(1).optional()),
});

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = EnvSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
