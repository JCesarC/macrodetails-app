import Link from 'next/link';
import type { ReactNode } from 'react';
import { Clock } from 'lucide-react';
import type { ProductSummary } from '@macrodetails/contracts';
import { formatMessage } from '@/i18n/format';
import type { Messages } from '@/i18n/messages';
import { formatLeadTime, formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ProductImage } from './product-image';

const CARD_CLASS =
  'group flex w-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-[box-shadow,transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg active:translate-y-0 motion-reduce:transition-none motion-reduce:hover:translate-y-0';

interface ProductCardViewProps {
  labels: Messages['catalog']['product'];
  product: ProductSummary;
  /** Set on the first cards above the fold to load their image eagerly. */
  priority?: boolean;
  /** `row` puts a small photo beside the details, for lists inside a conversation. */
  layout?: 'grid' | 'row';
  /** Closes a `row` card, outside its link. */
  footer?: ReactNode;
}

/** Takes its labels, so Client Components can render it without shipping the dictionary. */
export function ProductCardView({
  product,
  priority,
  labels: t,
  layout = 'grid',
  footer,
}: ProductCardViewProps) {
  const price = product.hasPricedChoices
    ? formatMessage(t.fromPrice, { price: formatPrice(product.price) })
    : formatPrice(product.price);

  if (layout === 'row') {
    return (
      <div className={CARD_CLASS}>
        <Link
          href={`/products/${product.slug}`}
          className="flex items-center gap-3 rounded-xl p-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
        >
          <ProductImage
            image={product.images[0]}
            category={product.category}
            sizes="112px"
            priority={priority}
            noImageLabel={t.noImage}
            className="size-24 shrink-0 rounded-lg sm:size-28"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="line-clamp-2 text-sm leading-5 font-medium transition-colors group-hover:text-primary">
              {product.name}
            </h3>
            <p className="truncate text-xs text-muted-foreground">
              {formatMessage(t.by, { vendor: product.vendor.name })}
            </p>
            <p className="text-base font-semibold tabular-nums">{price}</p>
            <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3" aria-hidden />
              {formatLeadTime(product.leadTimeHours, t)}
            </p>
          </div>
        </Link>
        {footer}
      </div>
    );
  }

  return (
    <Link
      href={`/products/${product.slug}`}
      className={cn(
        CARD_CLASS,
        'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
      )}
    >
      <div className="relative">
        <ProductImage
          image={product.images[0]}
          category={product.category}
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          priority={priority}
          noImageLabel={t.noImage}
          className="aspect-square transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-foreground shadow-sm backdrop-blur-sm">
          <Clock className="size-3" aria-hidden />
          {formatLeadTime(product.leadTimeHours, t)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="truncate text-xs text-muted-foreground">
          {formatMessage(t.by, { vendor: product.vendor.name })}
        </p>
        <h3 className="line-clamp-2 min-h-10 text-sm leading-5 font-medium transition-colors group-hover:text-primary">
          {product.name}
        </h3>
        <p className="mt-auto pt-1 text-base font-semibold tabular-nums">{price}</p>
      </div>
    </Link>
  );
}
