import { describe, expect, it, vi } from 'vitest';
import { ScriptedConversation } from '../../../../test/support/scripted-language-model.js';
import type { ModelStep } from '../domain/language-model.js';
import { runAgentLoop, type ToolHandler, type ToolHandlers } from './run-agent-loop.js';

const MAX_STEPS = 6;

const reply: ModelStep = {
  kind: 'reply',
  draft: {
    message: 'Aquí tienes una idea',
    recommendations: [],
    understood: {
      budgetPesos: null,
      excludeAllergens: [],
      deliveryDate: null,
      occasion: null,
    },
    addsToEarlierGift: false,
    followUpQuestion: null,
  },
};

/** The model asks for these tools; each call gets the id `call-<name>`. */
const ask = (...names: string[]): ModelStep => ({
  kind: 'tool-calls',
  calls: names.map((name) => ({ id: `call-${name}`, name, input: { from: name } })),
});

const after =
  (ms: number, content: string): ToolHandler =>
  () =>
    new Promise((resolve) => setTimeout(() => resolve(content), ms));

function run(
  conversation: ScriptedConversation,
  tools: Record<string, ToolHandler> = {},
  signal: AbortSignal = new AbortController().signal,
) {
  const handlers: ToolHandlers = new Map(Object.entries(tools));
  return runAgentLoop(conversation, handlers, { maxSteps: MAX_STEPS, signal });
}

describe('runAgentLoop', () => {
  it('returns the reply after one call when the model needs no tools', async () => {
    const conversation = new ScriptedConversation([reply]);

    expect(await run(conversation)).toEqual(reply);
    expect(conversation.received).toEqual([[]]);
  });

  it('runs a tool with its input and sends the result under the same id', async () => {
    const conversation = new ScriptedConversation([ask('search'), reply]);
    const search = vi.fn(async () => 'three products');

    expect(await run(conversation, { search })).toEqual(reply);
    expect(search).toHaveBeenCalledWith({ from: 'search' });
    expect(conversation.received[1]).toEqual([
      { callId: 'call-search', content: 'three products', isError: false },
    ]);
  });

  it('runs the tools of one step in parallel', async () => {
    const conversation = new ScriptedConversation([ask('first', 'second'), reply]);
    let markSecondStarted = () => {};
    const secondStarted = new Promise<void>((resolve) => (markSecondStarted = resolve));
    const first = () =>
      Promise.race([secondStarted.then(() => 'overlapped'), after(200, 'ran alone')({})]);
    const second = async () => {
      markSecondStarted();
      return 'done';
    };

    await run(conversation, { first, second });

    expect(conversation.received[1][0].content).toBe('overlapped');
  });

  it('sends all the results together, in the order they were requested', async () => {
    const conversation = new ScriptedConversation([ask('slow', 'fast'), reply]);

    await run(conversation, { slow: after(20, 'slow'), fast: after(1, 'fast') });

    expect(conversation.received).toHaveLength(2);
    expect(conversation.received[1].map((result) => result.content)).toEqual(['slow', 'fast']);
  });

  it('reports a failing tool to the model without losing the other results', async () => {
    const conversation = new ScriptedConversation([ask('broken', 'search'), reply]);
    const broken = () => Promise.reject(new Error('Mongo is down'));

    expect(await run(conversation, { broken, search: after(1, 'ok') })).toEqual(reply);
    expect(conversation.received[1]).toEqual([
      { callId: 'call-broken', content: 'Mongo is down', isError: true },
      { callId: 'call-search', content: 'ok', isError: false },
    ]);
  });

  it('reports a tool that does not exist as an error', async () => {
    const conversation = new ScriptedConversation([ask('teleport'), reply]);

    expect(await run(conversation)).toEqual(reply);
    expect(conversation.received[1]).toEqual([
      { callId: 'call-teleport', content: expect.stringContaining('teleport'), isError: true },
    ]);
  });

  it('gives up when the model never stops asking for tools', async () => {
    const conversation = new ScriptedConversation([ask('search')]);

    expect(await run(conversation, { search: after(0, 'ok') })).toEqual({
      kind: 'stopped',
      reason: 'step-limit',
    });
    expect(conversation.received).toHaveLength(MAX_STEPS);
  });

  it('returns a refusal or a truncated answer as it came', async () => {
    for (const reason of ['refusal', 'max-tokens'] as const) {
      const conversation = new ScriptedConversation([{ kind: 'stopped', reason }]);

      expect(await run(conversation)).toEqual({ kind: 'stopped', reason });
      expect(conversation.received).toHaveLength(1);
    }
  });

  it('does not call the model again after the shopper leaves', async () => {
    const controller = new AbortController();
    const conversation = new ScriptedConversation([ask('search'), reply]);
    const search = async () => {
      controller.abort();
      return 'ok';
    };

    expect(await run(conversation, { search }, controller.signal)).toEqual({
      kind: 'stopped',
      reason: 'cancelled',
    });
    expect(conversation.received).toHaveLength(1);
  });
});
