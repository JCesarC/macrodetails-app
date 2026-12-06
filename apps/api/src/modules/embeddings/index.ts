export { EmbeddingsModule } from './embeddings.module.js';
export {
  EmbeddingProvider,
  EmbeddingRequestError,
  EmbeddingsNotConfiguredError,
} from './domain/embedding-provider.js';
export type { EmbeddingPurpose } from './domain/embedding-provider.js';
export { FakeEmbeddingProvider } from './infrastructure/fake-embedding-provider.js';
