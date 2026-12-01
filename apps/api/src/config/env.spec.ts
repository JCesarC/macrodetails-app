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
