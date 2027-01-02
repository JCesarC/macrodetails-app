import { RateLimiter } from '../../usage/index.js';

/** Public searches, counted per address: each one asks for a paid embedding. */
export class SearchRateLimiter extends RateLimiter {}
