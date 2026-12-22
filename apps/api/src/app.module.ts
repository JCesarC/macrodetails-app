import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MongooseError } from 'mongoose';
import { describeMongoUri } from './config/describe-mongo-uri.js';
import { validateEnv, type Env } from './config/env.js';
import { CatalogModule } from './modules/catalog/index.js';
import { ConciergeModule } from './modules/concierge/index.js';
import { HealthModule } from './modules/health/health.module.js';
import { StorageModule } from './modules/storage/index.js';
import { VendorsModule } from './modules/vendors/index.js';

const DATABASE_SELECTION_TIMEOUT_MS = 5_000;
const DATABASE_RETRY_ATTEMPTS = 2;
const DATABASE_RETRY_DELAY_MS = 1_000;

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const uri = config.get('MONGODB_URI', { infer: true });
        return {
          uri,
          serverSelectionTimeoutMS: DATABASE_SELECTION_TIMEOUT_MS,
          retryAttempts: DATABASE_RETRY_ATTEMPTS,
          retryDelay: DATABASE_RETRY_DELAY_MS,
          connectionErrorFactory: (error: MongooseError) =>
            Object.assign(
              new MongooseError(`${error.message} [connecting to ${describeMongoUri(uri)}]`),
              { cause: error },
            ),
        };
      },
    }),
    HealthModule,
    StorageModule,
    VendorsModule,
    CatalogModule,
    ConciergeModule,
  ],
})
export class AppModule {}
