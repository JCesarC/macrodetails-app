import type { IncomingMessage, ServerResponse } from 'node:http';
import { Logger, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import type { Env } from './config/env.js';

type RequestListener = (request: IncomingMessage, response: ServerResponse) => void;

const logger = new Logger('Bootstrap');

let requestListener: Promise<RequestListener> | undefined;

async function createApp(abortOnError: boolean): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { abortOnError });
  configureApp(app);
  return app;
}

async function createRequestListener(): Promise<RequestListener> {
  const app = await createApp(false);
  await app.init();
  return app.getHttpAdapter().getInstance() as RequestListener;
}

/**
 * Serverless entry point used by Vercel Functions.
 * Vercel imports this module instead of running it, so the app never listens on a port:
 * the first request boots Nest once and every request is handed to its HTTP adapter.
 * A failed boot answers 503 and is not cached, so the next request retries it.
 * @param request Incoming HTTP request.
 * @param response Response to write to.
 */
export default async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  requestListener ??= createRequestListener().catch((error: unknown) => {
    requestListener = undefined;
    throw error;
  });
  try {
    const listener = await requestListener;
    listener(request, response);
  } catch (error) {
    logger.error(error);
    response.statusCode = 503;
    response.end('Service unavailable');
  }
}

if (import.meta.main) {
  const app = await createApp(true);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
}
