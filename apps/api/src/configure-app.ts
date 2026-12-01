import { INestApplication, StandardSchemaValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import type { HelmetOptions } from 'helmet';
import type { Env } from './config/env.js';
import { setupOpenApi } from './openapi/setup-openapi.js';

type Middleware = (request: IncomingMessage, response: ServerResponse, next: () => void) => void;

const helmet = createRequire(import.meta.url)('helmet') as (options?: HelmetOptions) => Middleware;

/**
 * HTTP setup shared by main.ts and the e2e tests,
 * so the tests exercise exactly the same app that gets deployed.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.use(helmet());
  app.enableCors({ origin: config.get('WEB_ORIGIN', { infer: true }), credentials: true });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Validates every @Body/@Query/@Param that declares a Zod `schema`.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  setupOpenApi(app);
}
