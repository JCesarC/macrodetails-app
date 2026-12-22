import {
  LanguageModel,
  type ConversationStart,
  type ModelConversation,
  type ModelStep,
  type ModelUsage,
  type ToolResult,
} from '../../src/modules/concierge/domain/language-model.js';

type ScriptedStep = ModelStep | (() => ModelStep | Promise<ModelStep>);

/** Plays the given steps in order, repeats the last one, and records what it was sent. */
export class ScriptedConversation implements ModelConversation {
  readonly received: ToolResult[][] = [];
  readonly revisions: string[] = [];

  constructor(private readonly steps: readonly ScriptedStep[]) {}

  get usage(): ModelUsage {
    return {
      calls: this.received.length,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
  }

  async next(results: readonly ToolResult[]): Promise<ModelStep> {
    this.received.push([...results]);
    const step = this.steps[Math.min(this.received.length, this.steps.length) - 1];
    return typeof step === 'function' ? step() : step;
  }

  requestRevision(note: string): void {
    this.revisions.push(note);
  }
}

export class ScriptedLanguageModel extends LanguageModel {
  readonly model = 'scripted';
  readonly conversation: ScriptedConversation;
  start?: ConversationStart;

  constructor(steps: readonly ScriptedStep[]) {
    super();
    this.conversation = new ScriptedConversation(steps);
  }

  startConversation(start: ConversationStart): ModelConversation {
    this.start = start;
    return this.conversation;
  }
}
