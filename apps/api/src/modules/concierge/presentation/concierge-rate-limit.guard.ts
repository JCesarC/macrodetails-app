import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.js';
import { RateLimitGuard } from '../../usage/index.js';
import { ConciergeRateLimiter } from '../application/concierge-rate-limiter.js';

@Injectable()
export class ConciergeRateLimitGuard extends RateLimitGuard {
  constructor(limiter: ConciergeRateLimiter, config: ConfigService<Env, true>) {
    super(limiter, config, {
      limited: 'Too many messages to the concierge, try again later',
      unavailable: 'The concierge is not available right now',
    });
  }
}
