import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.js';
import { RateLimitGuard } from '../../usage/index.js';
import { SearchRateLimiter } from '../application/search-rate-limiter.js';

@Injectable()
export class SearchRateLimitGuard extends RateLimitGuard {
  constructor(limiter: SearchRateLimiter, config: ConfigService<Env, true>) {
    super(limiter, config, {
      limited: 'Too many searches, try again later',
      unavailable: 'The search is not available right now',
    });
  }
}
