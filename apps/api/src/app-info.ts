import { createRequire } from 'node:module';

const packageJson = createRequire(import.meta.url)('../package.json') as { version: string };

export const APP_INFO = {
  service: 'api',
  version: packageJson.version,
} as const;
