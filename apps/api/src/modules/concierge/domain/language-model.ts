import type { ConciergeMessage } from '@macrodetails/contracts';
import type { z } from 'zod';
import type { ReplyDraft } from './reply-draft.js';

/** A tool the model asked to run. `id` ties the result back to this request. */
export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResult {
  callId: string;
  /** Text the model reads: JSON data, or what went wrong. */
  content: string;
  isError: boolean;
}

/** What the model did with one request. */
export type ModelStep =
  | { kind: 'tool-calls'; calls: ToolCall[] }
  | { kind: 'reply'; draft: ReplyDraft }
  | { kind: 'stopped'; reason: 'refusal' | 'max-tokens' }
  /** `detail` says what was wrong without quoting the output. */
  | { kind: 'stopped'; reason: 'invalid-output'; detail: string };

export interface ModelUsage {
  /** Requests sent to the model. */
  calls: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  /** Null when the price of the model is unknown. */
  costUsd: number | null;
}

/**
 * One turn with the model. The adapter keeps the history in the shape its
 * provider needs and only ever appends to it.
 */
export interface ModelConversation {
  readonly usage: ModelUsage;

  /**
   * Sends the results of the tools the model asked for in the previous step
   * and returns its next step. The first call has no results to send.
   */
  next(results: readonly ToolResult[]): Promise<ModelStep>;

  /** Adds a note about the last reply. The model reads it on the following `next`. */
  requestRevision(note: string): void;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: z.ZodType;
}

export interface ConversationStart {
  messages: readonly ConciergeMessage[];
  tools: readonly ToolDefinition[];
  now: Date;
  /** Aborts the request in flight. */
  signal: AbortSignal;
}

/** Port: a language model that can use tools and answers with a reply draft. */
export abstract class LanguageModel {
  /** Model name, kept in the log of every turn. */
  abstract readonly model: string;

  abstract startConversation(start: ConversationStart): ModelConversation;
}

export class LanguageModelNotConfiguredError extends Error {
  constructor() {
    super('The concierge has no model: set ANTHROPIC_API_KEY, or CONCIERGE_PROVIDER=fake');
    this.name = 'LanguageModelNotConfiguredError';
  }
}
