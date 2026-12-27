import { describe, expect, it } from 'vitest';
import { readConciergeEvents } from './sse';

const stream = (...chunks: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
      controller.close();
    },
  });

const collect = async (body: ReadableStream<Uint8Array>) => {
  const events = [];
  for await (const event of readConciergeEvents(body)) events.push(event);
  return events;
};

describe('readConciergeEvents', () => {
  it('reads an event split across network chunks', async () => {
    const events = await collect(
      stream('\nevent: step\nid: 1\ndata: {"activi', 'ty":"searching-catalog"}\n', '\n'),
    );

    expect(events).toEqual([{ type: 'step', data: { activity: 'searching-catalog' } }]);
  });

  it('reads several events of one chunk and ignores comments', async () => {
    const events = await collect(
      stream(
        ': ping\r\n\r\nevent: step\r\ndata: {"activity":"reading-product"}\r\n\r\n' +
          'event: error\r\ndata: {"code":"timeout"}\r\n\r\n',
      ),
    );

    expect(events.map((event) => event.type)).toEqual(['step', 'error']);
  });

  it('rejects an event outside the contract', async () => {
    await expect(
      collect(stream('event: step\ndata: {"activity":"dancing"}\n\n')),
    ).rejects.toThrow();
  });
});
