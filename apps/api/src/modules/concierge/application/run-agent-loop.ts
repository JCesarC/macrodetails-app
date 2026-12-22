import type { ModelConversation, ModelStep } from '../domain/language-model.js';

/** Runs one tool. It rejects when the input is invalid or the tool fails. */
export type ToolHandler = (input: unknown) => Promise<string>;

/** Tools available in the turn, by name. */
export type ToolHandlers = ReadonlyMap<string, ToolHandler>;

export type LoopOutcome =
  | Exclude<ModelStep, { kind: 'tool-calls' }>
  | { kind: 'stopped'; reason: 'step-limit' | 'cancelled' };

export interface LoopOptions {
  /** Most calls to `conversation.next` the loop may make. */
  maxSteps: number;
  signal: AbortSignal;
}

/**
 * Lets the model use tools until it answers. Each round asks the model for
 * its next step, runs in parallel every tool it asked for, and sends all
 * the results back together, in the order they were requested.
 *
 * A tool that fails or does not exist never breaks the loop: the model gets
 * an error result and can correct itself. The loop ends when the model
 * replies or stops, after `maxSteps` calls to the model, or when the signal
 * is aborted, which is checked before every call.
 */
export async function runAgentLoop(
  conversation: ModelConversation,
  tools: ToolHandlers,
  options: LoopOptions,
): Promise<LoopOutcome> {
  throw new Error('AI-03 exercise 1: implement runAgentLoop (see the guide)');
}
