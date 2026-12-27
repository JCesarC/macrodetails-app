import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const base = { MONGODB_URI: 'mongodb://localhost:27017/test' };

describe('validateEnv', () => {
  it('applies defaults', () => {
    expect(validateEnv(base)).toMatchObject({
      NODE_ENV: 'development',
      PORT: 4000,
      AWS_REGION: 'us-east-2',
    });
  });

  it('treats empty media variables as unset', () => {
    const env = validateEnv({ ...base, MEDIA_BUCKET: '', MEDIA_BASE_URL: '' });

    expect(env.MEDIA_BUCKET).toBeUndefined();
    expect(env.MEDIA_BASE_URL).toBeUndefined();
  });

  it('defaults to Voyage embeddings through Atlas, disabled until a key is set', () => {
    const env = validateEnv({ ...base, VOYAGE_API_KEY: '' });

    expect(env).toMatchObject({
      EMBEDDINGS_PROVIDER: 'voyage',
      VOYAGE_BASE_URL: 'https://ai.mongodb.com/v1',
      EMBEDDING_MODEL: 'voyage-4',
      EMBEDDING_DIMENSIONS: 1024,
    });
    expect(env.VOYAGE_API_KEY).toBeUndefined();
  });

  it('keeps the concierge off until it is turned on', () => {
    expect(validateEnv({ ...base, CONCIERGE_ENABLED: '', ANTHROPIC_API_KEY: '' })).toMatchObject({
      CONCIERGE_ENABLED: false,
      CONCIERGE_PROVIDER: 'anthropic',
      CONCIERGE_MODEL: 'claude-haiku-5-5',
    });
    expect(validateEnv({ ...base, CONCIERGE_ENABLED: 'false' }).CONCIERGE_ENABLED).toBe(false);
    expect(validateEnv({ ...base, CONCIERGE_ENABLED: 'true' }).CONCIERGE_ENABLED).toBe(true);
  });

  it('limits the concierge by default, and reads an empty limit as unset', () => {
    expect(validateEnv({ ...base, CONCIERGE_DAILY_BUDGET_USD: '' })).toMatchObject({
      CONCIERGE_RATE_LIMIT_PER_MINUTE: 5,
      CONCIERGE_RATE_LIMIT_PER_DAY: 40,
      CONCIERGE_DAILY_BUDGET_USD: 1,
      CONCIERGE_TURN_RESERVE_USD: 0.02,
    });
    expect(validateEnv({ ...base, CONCIERGE_DAILY_BUDGET_USD: '0' })).toMatchObject({
      CONCIERGE_DAILY_BUDGET_USD: 0,
    });
    expect(() => validateEnv({ ...base, CONCIERGE_PROXY_SECRET: 'short' })).toThrow(
      /CONCIERGE_PROXY_SECRET/,
    );
  });

  it('rejects an unknown embeddings provider', () => {
    expect(() => validateEnv({ ...base, EMBEDDINGS_PROVIDER: 'openai' })).toThrow(
      /EMBEDDINGS_PROVIDER/,
    );
  });

  it.each([
    'mongodb+srv://user:secret@cluster0.example.mongodb.net',
    'mongodb+srv://user:secret@cluster0.example.mongodb.net/',
    'mongodb+srv://user:secret@cluster0.example.mongodb.net/?retryWrites=true&w=majority',
  ])('rejects a MongoDB URI without a database name: %s', (uri) => {
    expect(() => validateEnv({ MONGODB_URI: uri })).toThrow(/database name/);
  });

  it('accepts a MongoDB URI with a database name and options', () => {
    const uri =
      'mongodb+srv://user:secret@cluster0.example.mongodb.net/macrodetails?retryWrites=true';

    expect(validateEnv({ MONGODB_URI: uri }).MONGODB_URI).toBe(uri);
  });

  it('names the missing variable in the error', () => {
    expect(() => validateEnv({})).toThrow(/MONGODB_URI/);
  });
});
