import { Anthropic } from '@anthropic-ai/sdk';
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema';
import { z } from 'zod';
import {
  LanguageModel,
  type ConversationStart,
  type ModelConversation,
  type ModelStep,
  type ModelUsage,
  type ToolDefinition,
  type ToolResult,
} from '../domain/language-model.js';
import { ReplyDraftSchema } from '../domain/reply-draft.js';
import { CONCIERGE_PROMPT, todayPrompt } from './concierge-prompt.js';
import { costUsd } from './model-pricing.js';

/** Room for thinking plus a short reply; thinking tokens count towards this limit. */
const MAX_OUTPUT_TOKENS = 8_000;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 1;

export interface AnthropicLanguageModelOptions {
  apiKey: string;
  model: string;
  fetch?: typeof globalThis.fetch;
}

/** Claude through the Messages API, with tools and a structured final reply. */
export class AnthropicLanguageModel extends LanguageModel {
  readonly model: string;
  private readonly client: Anthropic;

  constructor({ apiKey, model, fetch }: AnthropicLanguageModelOptions) {
    super();
    this.model = model;
    this.client = new Anthropic({
      apiKey,
      fetch,
      timeout: REQUEST_TIMEOUT_MS,
      maxRetries: MAX_RETRIES,
    });
  }

  startConversation(start: ConversationStart): ModelConversation {
    return new AnthropicConversation(this.client, this.model, start);
  }
}

type RequestBase = Omit<Anthropic.MessageCreateParamsNonStreaming, 'messages'>;

/**
 * Keeps the history exactly as the API returned it, thinking blocks
 * included, and only appends to it: Claude rejects or ignores its earlier
 * reasoning when anything before it changes.
 */
class AnthropicConversation implements ModelConversation {
  private readonly request: RequestBase;
  private readonly messages: Anthropic.MessageParam[];
  private readonly signal: AbortSignal;
  private readonly tokens = {
    calls: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
  };

  constructor(
    private readonly client: Anthropic,
    private readonly model: string,
    { messages, tools, now, signal }: ConversationStart,
  ) {
    this.signal = signal;
    this.messages = messages.map(({ role, content }) => ({ role, content }));
    this.request = {
      model,
      max_tokens: MAX_OUTPUT_TOKENS,
      cache_control: { type: 'ephemeral' },
      system: [
        { type: 'text', text: CONCIERGE_PROMPT, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: todayPrompt(now) },
      ],
      tools: tools.map(toAnthropicTool),
      thinking: { type: 'adaptive' },
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: toStrictSchema(ReplyDraftSchema) },
      },
    };
  }

  get usage(): ModelUsage {
    return { ...this.tokens, costUsd: costUsd(this.model, this.tokens) };
  }

  async next(results: readonly ToolResult[]): Promise<ModelStep> {
    if (results.length > 0) {
      this.messages.push({ role: 'user', content: results.map(toToolResultBlock) });
    }
    this.tokens.calls += 1;
    const response = await this.client.messages.create(
      { ...this.request, messages: this.messages },
      { signal: this.signal },
    );
    this.countTokens(response.usage);
    this.messages.push({ role: 'assistant', content: response.content });
    return toModelStep(response);
  }

  requestRevision(note: string): void {
    this.messages.push({ role: 'user', content: note });
  }

  private countTokens(usage: Anthropic.Usage): void {
    this.tokens.inputTokens += usage.input_tokens;
    this.tokens.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
    this.tokens.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
    this.tokens.outputTokens += usage.output_tokens;
  }
}

/**
 * Tool calls are only read when the model stopped to use tools: a response
 * cut by the token limit can carry a call with half of its input.
 */
function toModelStep({ stop_reason, content }: Anthropic.Message): ModelStep {
  switch (stop_reason) {
    case 'tool_use':
      return {
        kind: 'tool-calls',
        calls: content.flatMap((block) =>
          block.type === 'tool_use' ? [{ id: block.id, name: block.name, input: block.input }] : [],
        ),
      };
    case 'end_turn':
      return parseDraft(content);
    case 'refusal':
      return { kind: 'stopped', reason: 'refusal' };
    case 'max_tokens':
    case 'model_context_window_exceeded':
      return { kind: 'stopped', reason: 'max-tokens' };
    default:
      return invalidOutput(`stop_reason: ${stop_reason}`);
  }
}

function parseDraft(content: Anthropic.ContentBlock[]): ModelStep {
  const text = content.map((block) => (block.type === 'text' ? block.text : '')).join('');
  if (text === '') return invalidOutput('no text');

  const json = parseJson(text);
  if (json === undefined) return invalidOutput('not JSON');

  const draft = ReplyDraftSchema.safeParse(json);
  if (draft.success) return { kind: 'reply', draft: draft.data };
  return invalidOutput(
    draft.error.issues.map(({ path, code }) => `${path.join('.')}: ${code}`).join(', '),
  );
}

function invalidOutput(detail: string): ModelStep {
  return { kind: 'stopped', reason: 'invalid-output', detail };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function toToolResultBlock({
  callId,
  content,
  isError,
}: ToolResult): Anthropic.ToolResultBlockParam {
  return { type: 'tool_result', tool_use_id: callId, content, is_error: isError };
}

function toAnthropicTool({ name, description, inputSchema }: ToolDefinition): Anthropic.Tool {
  return {
    name,
    description,
    strict: true,
    input_schema: toStrictSchema(inputSchema) as Anthropic.Tool.InputSchema,
  };
}

/**
 * The API rejects keywords such as `maxLength` or `pattern` in strict
 * schemas. The SDK moves them into descriptions, so the model still reads
 * them, and Zod enforces them when the answer comes back.
 */
function toStrictSchema(schema: z.ZodType): Record<string, unknown> {
  return transformJSONSchema(z.toJSONSchema(schema, { override: dropPatternOfFormats }));
}

/** `format: date` already says it; the long regular expression would only cost tokens. */
function dropPatternOfFormats({ jsonSchema }: { jsonSchema: z.core.JSONSchema.BaseSchema }): void {
  if (jsonSchema.format) delete jsonSchema.pattern;
}
