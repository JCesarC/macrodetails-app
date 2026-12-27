import type { ProductSummary } from '@macrodetails/contracts';
import { getMessages } from '@/i18n';
import { ProductCardView } from './product-card-view';

interface ProductCardProps {
  product: ProductSummary;
  /** Set on the first cards above the fold to load their image eagerly. */
  priority?: boolean;
}

export function ProductCard(props: ProductCardProps) {
  return <ProductCardView {...props} labels={getMessages().catalog.product} />;
}
