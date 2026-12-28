import { z } from 'zod';
import type { ConciergeActivity, Product } from '@macrodetails/contracts';
import type { ToolDefinition } from '../../domain/language-model.js';

/** State shared by the tools of one turn. */
export interface TurnContext {
  now: Date;
  /** Every product the tools returned: the only ones that can be recommended. */
  seen: Map<string, Product>;
  /** Slugs recommended earlier in the conversation. */
  shown: ReadonlySet<string>;
}

export interface ConciergeTool extends ToolDefinition {
  /** What the shopper sees while the tool runs. */
  activity: ConciergeActivity;
  run(input: unknown, turn: TurnContext): Promise<unknown>;
}

/** A failure explained for the model, which can correct its request and try again. */
export class ToolInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolInputError';
  }
}

interface ToolSpec<Schema extends z.ZodType> {
  name: string;
  description: string;
  activity: ConciergeActivity;
  inputSchema: Schema;
  execute: (input: z.infer<Schema>, turn: TurnContext) => Promise<unknown>;
}

/** Builds a tool that validates its input before running: a model can send anything. */
export function defineTool<Schema extends z.ZodType>(spec: ToolSpec<Schema>): ConciergeTool {
  const { execute, ...definition } = spec;
  return {
    ...definition,
    async run(input, turn) {
      const parsed = spec.inputSchema.safeParse(input);
      if (!parsed.success) {
        throw new ToolInputError(`Invalid input:\n${z.prettifyError(parsed.error)}`);
      }
      return execute(parsed.data, turn);
    },
  };
}
