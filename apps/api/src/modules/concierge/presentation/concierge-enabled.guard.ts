import { Injectable, ServiceUnavailableException, type CanActivate } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.js';

/** Closes the endpoint while CONCIERGE_ENABLED is off, before anything can cost money. */
@Injectable()
export class ConciergeEnabledGuard implements CanActivate {
  constructor(private readonly config: ConfigService<Env, true>) {}

  canActivate(): boolean {
    if (this.config.get('CONCIERGE_ENABLED', { infer: true })) return true;
    throw new ServiceUnavailableException('The concierge is turned off');
  }
}
