import { LanguageModel, LanguageModelNotConfiguredError } from '../domain/language-model.js';

/** Used when ANTHROPIC_API_KEY is not set, so the rest of the API still boots without it. */
export class UnconfiguredLanguageModel extends LanguageModel {
  readonly model = 'unconfigured';

  startConversation(): never {
    throw new LanguageModelNotConfiguredError();
  }
}
