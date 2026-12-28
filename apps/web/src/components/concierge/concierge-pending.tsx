import { Skeleton } from '@/components/ui/skeleton';
import type { Messages } from '@/i18n/messages';

interface ConciergePendingProps {
  activity: keyof Messages['concierge']['activity'];
  labels: Messages['concierge']['activity'];
}

const BAR = 'bg-border motion-reduce:animate-none';

/**
 * The shape of the answer while it is on its way. Product rows appear once the
 * concierge is looking at the catalog, and screen readers hear the current step.
 */
export function ConciergePending({ activity, labels }: ConciergePendingProps) {
  return (
    <>
      <span className="sr-only">{labels[activity]}</span>
      <div aria-hidden className="flex flex-col gap-2 py-1">
        <Skeleton className={`h-4 w-11/12 ${BAR}`} />
        <Skeleton className={`h-4 w-2/3 ${BAR}`} />
      </div>
      {activity !== 'thinking' && (
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center gap-3 rounded-xl border bg-card p-2">
              <Skeleton className={`size-24 shrink-0 rounded-lg sm:size-28 ${BAR}`} />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className={`h-3 w-1/3 ${BAR}`} />
                <Skeleton className={`h-4 w-3/4 ${BAR}`} />
                <Skeleton className={`h-5 w-20 ${BAR}`} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
