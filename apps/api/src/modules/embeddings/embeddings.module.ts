import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { EmbeddingProvider } from './domain/embedding-provider.js';
import { FakeEmbeddingProvider } from './infrastructure/fake-embedding-provider.js';
import { UnconfiguredEmbeddingProvider } from './infrastructure/unconfigured-embedding-provider.js';
import { VoyageEmbeddingProvider } from './infrastructure/voyage-embedding-provider.js';

@Module({
  providers: [
    {
      provide: EmbeddingProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): EmbeddingProvider => {
        const dimensions = config.get('EMBEDDING_DIMENSIONS', { infer: true });
        if (config.get('EMBEDDINGS_PROVIDER', { infer: true }) === 'fake') {
          return new FakeEmbeddingProvider(dimensions);
        }

        const model = config.get('EMBEDDING_MODEL', { infer: true });
        const apiKey = config.get('VOYAGE_API_KEY', { infer: true });
        if (!apiKey) return new UnconfiguredEmbeddingProvider(model, dimensions);

        return new VoyageEmbeddingProvider({
          apiKey,
          baseUrl: config.get('VOYAGE_BASE_URL', { infer: true }),
          model,
          dimensions,
        });
      },
    },
  ],
  exports: [EmbeddingProvider],
})
export class EmbeddingsModule {}
