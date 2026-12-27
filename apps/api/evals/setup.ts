import { existsSync } from 'node:fs';
import { evalEnvironment } from './environment.js';

if (existsSync('.env')) process.loadEnvFile('.env');
Object.assign(process.env, evalEnvironment(process.env));
