import { Injectable, Logger } from '@nestjs/common';
import type { ConciergeActivity } from '@macrodetails/contracts';
import { GetProductUseCase, SearchProductsUseCase } from '../../../catalog/index.js';
import type { ToolDefinition } from '../../domain/language-model.js';
import type { ToolHandler, ToolHandlers } from '../run-agent-loop.js';
import { checkAvailabilityTool } from './check-availability.tool.js';
import { ToolInputError, type ConciergeTool, type TurnContext } from './concierge-tool.js';
import { getProductTool } from './get-product.tool.js';
import { searchCatalogTool } from './search-catalog.tool.js';

/** A turn needs a few searches. Past this, a model that was talked into looping stops spending. */
export const MAX_TOOL_CALLS_PER_TURN = 10;

/** The read-only tools of the concierge, bound to one turn at a time. */
@Injectable()
export class ConciergeToolbox {
  private readonly logger = new Logger(ConciergeToolbox.name);
  private readonly tools: readonly ConciergeTool[];

  constructor(search: SearchProductsUseCase, getProduct: GetProductUseCase) {
    this.tools = [
      searchCatalogTool(search),
      getProductTool(getProduct),
      checkAvailabilityTool(getProduct),
    ];
  }

  get definitions(): readonly ToolDefinition[] {
    return this.tools;
  }

  handlersFor(turn: TurnContext, onActivity: (activity: ConciergeActivity) => void): ToolHandlers {
    let calls = 0;

    return new Map(
      this.tools.map((tool): [string, ToolHandler] => [
        tool.name,
        async (input) => {
          if (++calls > MAX_TOOL_CALLS_PER_TURN) {
            throw new ToolInputError('Too many tool calls. Reply with what you already have.');
          }
          onActivity(tool.activity);
          return JSON.stringify(await this.run(tool, input, turn));
        },
      ]),
    );
  }

  /** The model reads error messages, so an internal failure is logged and never described to it. */
  private async run(tool: ConciergeTool, input: unknown, turn: TurnContext): Promise<unknown> {
    try {
      return await tool.run(input, turn);
    } catch (error) {
      if (error instanceof ToolInputError) throw error;
      this.logger.error(`Tool ${tool.name} failed`, (error as Error).stack);
      throw new Error('The catalog is not available right now', { cause: error });
    }
  }
}
