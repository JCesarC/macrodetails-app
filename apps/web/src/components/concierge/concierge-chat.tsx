'use client';

import { RefreshCw, SendHorizontal, Square } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CONCIERGE_MAX_MESSAGE_LENGTH, type ConciergeActivity } from '@macrodetails/contracts';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Messages } from '@/i18n/messages';
import { askConcierge } from '@/lib/concierge/ask';
import { toRequestMessages, type Turn } from '@/lib/concierge/conversation';
import { ConciergeAnswer, type ConciergeLabels } from './concierge-answer';

export function ConciergeChat({ labels }: { labels: ConciergeLabels }) {
  const t: Messages['concierge'] = labels.concierge;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [activity, setActivity] = useState<ConciergeActivity | null>(null);
  const request = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const latest = useRef<HTMLLIElement>(null);
  const last = turns.at(-1);
  const busy = last !== undefined && last.outcome === null;

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    latest.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [turns.length, last?.outcome]);

  async function ask(question: string, past: Turn[]) {
    const controller = new AbortController();
    const id = nextId.current++;
    request.current = controller;
    setActivity(null);
    setTurns([...past, { id, question, outcome: null }]);

    const outcome = await askConcierge(toRequestMessages(past, question), {
      signal: controller.signal,
      onActivity: setActivity,
    });
    setTurns((current) => current.map((turn) => (turn.id === id ? { ...turn, outcome } : turn)));
  }

  function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setDraft('');
    void ask(question, turns);
  }

  function restart() {
    request.current?.abort();
    setTurns([]);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send(draft);
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      {turns.length === 0 ? (
        <section aria-label={t.examplesLabel} className="flex flex-col items-start gap-2">
          {t.examples.map((example) => (
            <Button
              key={example}
              variant="outline"
              className="h-auto justify-start py-2 text-left whitespace-normal"
              onClick={() => send(example)}
            >
              {example}
            </Button>
          ))}
        </section>
      ) : (
        <ol className="flex flex-col gap-8">
          {turns.map((turn) => (
            <li
              key={turn.id}
              ref={turn === last ? latest : undefined}
              className="flex scroll-mt-20 flex-col gap-4"
            >
              <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 break-words whitespace-pre-wrap text-primary-foreground">
                <span className="sr-only">{t.you}: </span>
                {turn.question}
              </p>
              <div aria-live="polite" className="flex flex-col gap-4">
                <span className="sr-only">{t.assistant}: </span>
                {turn.outcome ? (
                  <ConciergeAnswer
                    outcome={turn.outcome}
                    labels={labels}
                    onRetry={
                      turn === last ? () => void ask(turn.question, turns.slice(0, -1)) : undefined
                    }
                  />
                ) : (
                  <p className="animate-pulse text-muted-foreground motion-reduce:animate-none">
                    {t.activity[activity ?? 'thinking']}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      <form
        onSubmit={onSubmit}
        className="sticky bottom-0 mt-auto flex flex-col gap-2 border-t bg-background py-3"
      >
        <div className="flex items-end gap-2">
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            aria-label={t.inputLabel}
            placeholder={t.placeholder}
            maxLength={CONCIERGE_MAX_MESSAGE_LENGTH}
            rows={1}
            className="max-h-40 min-h-11 resize-none"
          />
          {busy ? (
            <Button
              key="stop"
              type="button"
              variant="outline"
              size="icon-lg"
              aria-label={t.stop}
              onClick={() => request.current?.abort()}
            >
              <Square aria-hidden />
            </Button>
          ) : (
            <Button
              key="send"
              type="submit"
              size="icon-lg"
              aria-label={t.send}
              disabled={!draft.trim()}
            >
              <SendHorizontal aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>{t.demoNotice}</p>
          {turns.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={restart}>
              <RefreshCw aria-hidden />
              {t.restart}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
