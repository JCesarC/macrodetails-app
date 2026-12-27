import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createTestApp } from './support/create-test-app.js';

const secret = vi.hoisted(() => {
  process.env.CONCIERGE_RATE_LIMIT_PER_DAY = '2';
  process.env.CONCIERGE_DAILY_BUDGET_USD = '0';
  process.env.CONCIERGE_PROXY_SECRET = 'an-e2e-secret-of-the-web';
  return process.env.CONCIERGE_PROXY_SECRET;
});

describe('Concierge guardrails (e2e)', () => {
  let app: INestApplication<App>;

  const ask = (headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post('/api/v1/concierge/messages')
      .set(headers)
      .send({ messages: [{ role: 'user', content: 'Hola' }] });

  beforeAll(async () => {
    app = await createTestApp();
    const connection = app.get<Connection>(getConnectionToken());
    await connection.dropDatabase();
    await connection.syncIndexes();
  });

  afterAll(async () => {
    await app.close();
  });

  it('says in the stream that the budget of the day is spent', async () => {
    const response = await ask().expect(200);

    expect(response.text).toContain('event: error\n');
    expect(response.text).toContain('data: {"code":"daily-limit"}');
  });

  it('answers 429 with Retry-After once an address asks too often', async () => {
    const shopper = { 'x-shopper-ip': '203.0.113.7', 'x-concierge-proxy-secret': secret };
    await ask(shopper).expect(200);
    await ask(shopper).expect(200);

    const blocked = await ask(shopper).expect(429);

    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    await ask({ ...shopper, 'x-shopper-ip': '203.0.113.8' }).expect(200);
  });
});
