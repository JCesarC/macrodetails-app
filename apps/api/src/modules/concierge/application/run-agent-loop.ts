import type {
  ModelConversation,
  ModelStep,
  ToolCall,
  ToolResult,
} from '../domain/language-model.js';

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
  { maxSteps, signal }: LoopOptions,
): Promise<LoopOutcome> {
  let results: ToolResult[] = [];

  for (let step = 0; step < maxSteps; step++) {
    if (signal.aborted) return { kind: 'stopped', reason: 'cancelled' };

    const answer = await conversation.next(results);
    if (answer.kind !== 'tool-calls') return answer;

    results = await Promise.all(answer.calls.map((call) => runTool(call, tools)));
  }

  return { kind: 'stopped', reason: 'step-limit' };
}

async function runTool(call: ToolCall, tools: ToolHandlers): Promise<ToolResult> {
  try {
    const handler = tools.get(call.name);
    if (!handler) throw new Error(`Unknown tool "${call.name}"`);
    return { callId: call.id, content: await handler(call.input), isError: false };
  } catch (error) {
    const content = error instanceof Error ? error.message : String(error);
    return { callId: call.id, content, isError: true };
  }
}
