import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.js';
import { ConciergeRateLimiter } from '../application/concierge-rate-limiter.js';
import { clientAddress } from '../domain/client-address.js';

/** Stops a client that asks too often. Without its counters the endpoint closes. */
@Injectable()
export class ConciergeRateLimitGuard implements CanActivate {
  private readonly logger = new Logger(ConciergeRateLimitGuard.name);

  constructor(
    private readonly limiter: ConciergeRateLimiter,
    private readonly config: ConfigService<Env, true>,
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
      throw new ServiceUnavailableException('The concierge is not available right now');
    });
    if (result.allowed) return true;

    http.getResponse<ServerResponse>().setHeader('Retry-After', result.retryAfterSeconds);
    throw new HttpException(
      'Too many messages to the concierge, try again later',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
