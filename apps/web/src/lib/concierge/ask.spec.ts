import { afterEach, describe, expect, it, vi } from 'vitest';
import { askConcierge } from './ask';

const messages = [{ role: 'user' as const, content: 'Flores' }];
const reply = {
  message: 'Hola',
  recommendations: [],
  understood: { budget: null, excludeAllergens: [], deliveryDate: null, occasion: null },
  followUpQuestion: null,
};

const respond = (body: string | null, status = 200) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status })));

const ask = (signal = new AbortController().signal, onActivity = vi.fn()) =>
  askConcierge(messages, { signal, onActivity });

describe('askConcierge', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reports each step and ends with the reply', async () => {
    respond(
      'event: step\ndata: {"activity":"searching-catalog"}\n\n' +
        `event: reply\ndata: ${JSON.stringify(reply)}\n\n`,
    );
    const onActivity = vi.fn();

    await expect(ask(undefined, onActivity)).resolves.toEqual({ kind: 'reply', reply });
    expect(onActivity).toHaveBeenCalledWith('searching-catalog');
  });

  it.each([
    [503, 'off'],
    [429, 'rate-limited'],
    [502, 'unavailable'],
  ])('explains status %i as %s', async (status, code) => {
    respond(null, status);

    await expect(ask()).resolves.toEqual({ kind: 'error', code });
  });

  it('passes on the error the API sends', async () => {
    respond('event: error\ndata: {"code":"refused"}\n\n');

    await expect(ask()).resolves.toEqual({ kind: 'error', code: 'refused' });
  });

  it('is an error when the stream ends without an answer', async () => {
    respond('event: step\ndata: {"activity":"searching-catalog"}\n\n');

    await expect(ask()).resolves.toEqual({ kind: 'error', code: 'unavailable' });
  });

  it('tells a stop by the shopper apart from a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('aborted')));
    const controller = new AbortController();
    controller.abort();

    await expect(ask(controller.signal)).resolves.toEqual({ kind: 'error', code: 'stopped' });
    await expect(ask()).resolves.toEqual({ kind: 'error', code: 'unavailable' });
  });
});
