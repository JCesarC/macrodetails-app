import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { CatalogModule } from '../catalog/index.js';
import { RunConciergeTurnUseCase } from './application/run-concierge-turn.use-case.js';
import { ConciergeToolbox } from './application/tools/concierge-toolbox.js';
import { LanguageModel } from './domain/language-model.js';
import { AnthropicLanguageModel } from './infrastructure/anthropic-language-model.js';
import { FakeLanguageModel } from './infrastructure/fake-language-model.js';
import { UnconfiguredLanguageModel } from './infrastructure/unconfigured-language-model.js';
import { ConciergeController } from './presentation/concierge.controller.js';

@Module({
  imports: [CatalogModule],
  controllers: [ConciergeController],
  providers: [
    ConciergeToolbox,
    RunConciergeTurnUseCase,
    {
      provide: LanguageModel,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): LanguageModel => {
        if (config.get('CONCIERGE_PROVIDER', { infer: true }) === 'fake') {
          return new FakeLanguageModel();
        }

        const apiKey = config.get('ANTHROPIC_API_KEY', { infer: true });
        if (!apiKey) return new UnconfiguredLanguageModel();

        return new AnthropicLanguageModel({
          apiKey,
          model: config.get('CONCIERGE_MODEL', { infer: true }),
        });
      },
    },
  ],
})
export class ConciergeModule {}
