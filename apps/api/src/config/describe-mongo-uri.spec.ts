import { describe, expect, it } from 'vitest';
import { describeMongoUri } from './describe-mongo-uri.js';

describe('describeMongoUri', () => {
  it('shows user, host and database with the password length only', () => {
    expect(
      describeMongoUri(
        'mongodb+srv://jcmacro:s3cretPassw0rd12@cluster0.example.mongodb.net/macrodetails?w=majority',
      ),
    ).toBe('jcmacro@cluster0.example.mongodb.net/macrodetails (password: 16 characters)');
  });

  it('flags an Atlas password placeholder that was never replaced', () => {
    expect(
      describeMongoUri(
        'mongodb+srv://jcmacro:<db_password>@cluster0.example.mongodb.net/macrodetails',
      ),
    ).toBe(
      'jcmacro@cluster0.example.mongodb.net/macrodetails (password: placeholder <db_password> not replaced)',
    );
  });

  it('describes a connection string without credentials or database', () => {
    expect(describeMongoUri('mongodb://localhost:27017')).toBe(
      'localhost:27017/(no database) (no credentials)',
    );
  });

  it('decodes percent-encoded users and never prints the password', () => {
    const description = describeMongoUri('mongodb://app%40team:p%40ss@db.example.com/shop');

    expect(description).toBe('app@team@db.example.com/shop (password: 4 characters)');
    expect(description).not.toContain('p@ss');
  });

  it('reports a value that is not a MongoDB connection string', () => {
    expect(describeMongoUri('"mongodb+srv://user:pass@host/db"')).toBe(
      'not a mongodb:// or mongodb+srv:// connection string',
    );
  });
});
