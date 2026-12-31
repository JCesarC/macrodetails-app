import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  HttpException,
  HttpStatus,
  Logger,
  ServiceUnavailableException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.js';
import type { RateLimiter } from '../application/rate-limiter.js';
import { clientAddress } from '../domain/client-address.js';

export interface RateLimitMessages {
  limited: string;
  unavailable: string;
}

/** Stops a client that asks too often. Without its counters the endpoint closes. */
export abstract class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(this.constructor.name);

  constructor(
    private readonly limiter: RateLimiter,
    private readonly config: ConfigService<Env, true>,
    private readonly messages: RateLimitMessages,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<IncomingMessage>();
    const address = clientAddress(
      { headers: request.headers, socketAddress: request.socket.remoteAddress },
      {
        proxySecret: this.config.get('CONCIERGE_PROXY_SECRET', { infer: true }),
        behindVercel: Boolean(this.config.get('VERCEL', { infer: true })),
      },
    );

    const result = await this.limiter.hit(address).catch((error: unknown) => {
      this.logger.error('The rate limit could not be checked', (error as Error).stack);
      throw new ServiceUnavailableException(this.messages.unavailable);
    });
    if (result.allowed) return true;

    http.getResponse<ServerResponse>().setHeader('Retry-After', result.retryAfterSeconds);
    throw new HttpException(this.messages.limited, HttpStatus.TOO_MANY_REQUESTS);
  }
}
