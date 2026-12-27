import { ConciergeEventSchema, type ConciergeEvent } from '@macrodetails/contracts';

/**
 * Reads the server-sent events of a concierge turn. The browser's EventSource
 * only sends GET requests, so the body of the POST is parsed here. A network
 * chunk can end in the middle of an event, so text is buffered until the
 * blank line that closes it.
 * @throws When an event does not match the contract.
 */
export async function* readConciergeEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ConciergeEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';

      for (const block of blocks) {
        const event = parseBlock(block);
        if (event) yield event;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function parseBlock(block: string): ConciergeEvent | null {
  let type = '';
  const data: string[] = [];

  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) type = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
  }

  if (data.length === 0) return null;
  return ConciergeEventSchema.parse({ type, data: JSON.parse(data.join('\n')) });
}
