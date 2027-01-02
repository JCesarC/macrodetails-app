import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support/create-test-app.js';

const secret = vi.hoisted(() => {
  process.env.SEARCH_RATE_LIMIT_PER_MINUTE = '2';
  process.env.CONCIERGE_RATE_LIMIT_PER_DAY = '1';
  process.env.CONCIERGE_DAILY_BUDGET_USD = '0';
  process.env.CONCIERGE_PROXY_SECRET = 'an-e2e-secret-of-the-web';
  return process.env.CONCIERGE_PROXY_SECRET;
});

describe('Product search rate limit (e2e)', () => {
  let app: INestApplication<App>;

  const from = (ip: string) => ({ 'x-shopper-ip': ip, 'x-concierge-proxy-secret': secret });
  const search = (headers: Record<string, string>) =>
    request(app.getHttpServer())
      .get('/api/v1/products/search')
      .query({ q: 'chocolate' })
      .set(headers);

  beforeAll(async () => {
    app = await createTestApp();
    const connection = app.get<Connection>(getConnectionToken());
    await connection.dropDatabase();
    await connection.syncIndexes();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 with Retry-After once an address searches too often', async () => {
    const shopper = from('203.0.113.7');
    await search(shopper).expect(200);
    await search(shopper).expect(200);

    const blocked = await search(shopper).expect(429);

    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    await search(from('203.0.113.8')).expect(200);
  });

  it('counts searches apart from concierge messages and leaves the catalog open', async () => {
    const shopper = from('203.0.113.9');
    await search(shopper).expect(200);
    await search(shopper).expect(200);
    await search(shopper).expect(429);

    await request(app.getHttpServer())
      .post('/api/v1/concierge/messages')
      .set(shopper)
      .send({ messages: [{ role: 'user', content: 'Hola' }] })
      .expect(200);
    await request(app.getHttpServer()).get('/api/v1/products').set(shopper).expect(200);
  });
});
