import { describe, expect, it, vi } from 'vitest';
import type { GetProductUseCase, SearchProductsUseCase } from '../../catalog/index.js';
import { ConciergeToolbox } from '../application/tools/concierge-toolbox.js';
import type { ReplyDraft } from '../domain/reply-draft.js';
import { AnthropicLanguageModel } from './anthropic-language-model.js';

const UNSUPPORTED_IN_STRICT_SCHEMAS = [
  'pattern',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'maxItems',
];

const draft: ReplyDraft = {
  message: 'Te va a encantar',
  recommendations: [{ slug: 'trufas', reason: 'Le gusta el chocolate' }],
  understood: { budgetPesos: 500, excludeAllergens: [], deliveryDate: null, occasion: null },
  addsToEarlierGift: false,
  followUpQuestion: null,
};

const thinking = { type: 'thinking', thinking: '', signature: 'signed' };
const toolUse = { type: 'tool_use', id: 'toolu_1', name: 'get_product', input: { slug: 'trufas' } };
const text = (value: unknown) => ({ type: 'text', text: JSON.stringify(value), citations: null });

function message(stop_reason: string, content: unknown[]) {
  const usage = {
    input_tokens: 1000,
    cache_read_input_tokens: 2000,
    cache_creation_input_tokens: 400,
    output_tokens: 300,
  };
  return { id: 'msg_1', type: 'message', role: 'assistant', stop_reason, content, usage };
}

interface SentBody {
  model: string;
  system: { text: string }[];
  messages: { role: string; content: unknown }[];
  tools: { name: string; strict: boolean; input_schema: object }[];
  output_config: { effort: string; format: { type: string; schema: { properties: object } } };
}

function start(responses: ReturnType<typeof message>[], model = 'claude-haiku-5-5') {
  const bodies: SentBody[] = [];
  const fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(init?.body as string) as SentBody);
    return Response.json(responses[bodies.length - 1]);
  });
  const toolbox = new ConciergeToolbox({} as SearchProductsUseCase, {} as GetProductUseCase);
  const conversation = new AnthropicLanguageModel({
    apiKey: 'test-key',
    model,
    fetch: fetch as typeof globalThis.fetch,
  }).startConversation({
    messages: [{ role: 'user', content: 'Algo de chocolate' }],
    tools: toolbox.definitions,
    now: new Date('2026-12-21T21:00:00-06:00'),
    signal: new AbortController().signal,
  });
  return { conversation, bodies };
}

/** Every keyword used as a schema key, at any depth. */
function keywordsOf(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(keywordsOf);
  if (node === null || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === 'properties'
      ? Object.values(value as object).flatMap(keywordsOf)
      : [key, ...keywordsOf(value)],
  );
}

describe('AnthropicLanguageModel', () => {
  it('sends the prompt, the day in Campeche, strict tools and the reply schema', async () => {
    const { conversation, bodies } = start([message('end_turn', [text(draft)])]);

    await conversation.next([]);

    const [body] = bodies;
    expect(body.model).toBe('claude-haiku-5-5');
    expect(body.system.at(-1)?.text).toBe('Today is Monday, 2026-12-21, in Campeche.');
    expect(body.messages).toEqual([{ role: 'user', content: 'Algo de chocolate' }]);
    expect(body.tools.map(({ name, strict }) => [name, strict])).toEqual([
      ['search_catalog', true],
      ['get_product', true],
      ['check_availability', true],
    ]);
    expect(body.output_config).toMatchObject({ effort: 'medium', format: { type: 'json_schema' } });
  });

  it('leaves out of the schemas the keywords the API rejects', async () => {
    const { conversation, bodies } = start([message('end_turn', [text(draft)])]);

    await conversation.next([]);

    const schemas = [
      ...bodies[0].tools.map((tool) => tool.input_schema),
      bodies[0].output_config.format.schema,
    ];
    const used = new Set(schemas.flatMap(keywordsOf));
    expect(used).toContain('additionalProperties');
    expect(UNSUPPORTED_IN_STRICT_SCHEMAS.filter((keyword) => used.has(keyword))).toEqual([]);
  });

  it('asks for the limits and the gifts before the text that depends on them', async () => {
    const { conversation, bodies } = start([message('end_turn', [text(draft)])]);

    await conversation.next([]);

    expect(Object.keys(bodies[0].output_config.format.schema.properties)).toEqual([
      'understood',
      'addsToEarlierGift',
      'recommendations',
      'message',
      'followUpQuestion',
    ]);
  });

  it('sends tool results after the untouched answer of the model', async () => {
    const { conversation, bodies } = start([
      message('tool_use', [thinking, toolUse]),
      message('end_turn', [text(draft)]),
    ]);

    expect(await conversation.next([])).toEqual({
      kind: 'tool-calls',
      calls: [{ id: 'toolu_1', name: 'get_product', input: { slug: 'trufas' } }],
    });
    await conversation.next([{ callId: 'toolu_1', content: 'not found', isError: true }]);

    expect(bodies[1].messages.slice(1)).toEqual([
      { role: 'assistant', content: [thinking, toolUse] },
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'toolu_1', content: 'not found', is_error: true },
        ],
      },
    ]);
  });

  it('adds a revision note after the reply', async () => {
    const answer = message('end_turn', [text(draft)]);
    const { conversation, bodies } = start([answer, answer]);

    await conversation.next([]);
    conversation.requestRevision('Replace trufas');
    await conversation.next([]);

    expect(bodies[1].messages.at(-1)).toEqual({ role: 'user', content: 'Replace trufas' });
  });

  it('reads the draft after the thinking blocks', async () => {
    const { conversation } = start([message('end_turn', [thinking, text(draft)])]);

    expect(await conversation.next([])).toEqual({ kind: 'reply', draft });
  });

  it.each([
    ['refusal', [], { reason: 'refusal' }],
    ['max_tokens', [toolUse], { reason: 'max-tokens' }],
    ['end_turn', [thinking], { reason: 'invalid-output', detail: 'no text' }],
    [
      'end_turn',
      [{ type: 'text', text: 'Hola', citations: null }],
      { reason: 'invalid-output', detail: 'not JSON' },
    ],
    [
      'end_turn',
      [text({ ...draft, message: '', recommendations: [{ slug: 'taza-de-ana', reason: '' }] })],
      {
        reason: 'invalid-output',
        detail: 'recommendations.0.reason: too_small, message: too_small',
      },
    ],
    ['pause_turn', [], { reason: 'invalid-output', detail: 'stop_reason: pause_turn' }],
  ])('stops on "%s" with content %j', async (stopReason, content, stop) => {
    const { conversation } = start([message(stopReason, content)]);

    expect(await conversation.next([])).toEqual({ kind: 'stopped', ...stop });
  });

  it('accepts a slug with a wrong format, which the catalog check rejects on its own', async () => {
    const recommendations = [...draft.recommendations, { slug: 'Taza de Ana', reason: 'Sí' }];
    const { conversation } = start([message('end_turn', [text({ ...draft, recommendations })])]);

    expect(await conversation.next([])).toEqual({
      kind: 'reply',
      draft: { ...draft, recommendations },
    });
  });

  it('adds up the tokens and the cost of every call', async () => {
    const { conversation } = start([
      message('tool_use', [toolUse]),
      message('end_turn', [text(draft)]),
    ]);

    await conversation.next([]);
    await conversation.next([{ callId: 'toolu_1', content: '{}', isError: false }]);

    const { costUsd, ...tokens } = conversation.usage;
    expect(tokens).toEqual({
      calls: 2,
      inputTokens: 2000,
      cacheReadTokens: 4000,
      cacheWriteTokens: 800,
      outputTokens: 600,
    });
    expect(costUsd).toBeCloseTo((2000 * 0.1 + 4000 * 0.01 + 800 * 0.125 + 600 * 0.5) / 1e6, 10);
  });

  it('does not report a cost for a model without a known price', async () => {
    const { conversation } = start([message('end_turn', [text(draft)])], 'claude-next');

    await conversation.next([]);

    expect(conversation.usage.costUsd).toBeNull();
  });
});
