import type { Metadata } from 'next';
import { ConciergeChat } from '@/components/concierge/concierge-chat';
import { getMessages } from '@/i18n';

export const metadata: Metadata = { title: getMessages().concierge.title };

export default function ConciergePage() {
  const { concierge, catalog } = getMessages();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-heading text-3xl font-semibold text-balance">{concierge.title}</h1>
        <p className="text-pretty text-muted-foreground">{concierge.intro}</p>
      </header>
      <ConciergeChat
        labels={{
          concierge,
          product: catalog.product,
          allergens: catalog.allergens,
          occasions: catalog.occasions,
        }}
      />
    </main>
  );
}
