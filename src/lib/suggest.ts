import { ME } from './seed';
import type { Listing } from './types';

export type TradeSuggestion = {
  listing: Listing;
  /** positivo: pones la diferencia; negativo: te la dan */
  diff: number;
  kind: 'parejo' | 'pones' | 'te_dan';
};

/**
 * Instrumentos publicados para canje con un valor cercano al de `value`.
 * Ordena por cercanía: primero los canjes parejos.
 */
export function tradeSuggestions(
  value: number,
  listings: Listing[],
  own?: { brand: string; model: string },
  limit = 10,
): TradeSuggestion[] {
  const same = (l: Listing) => !!own && l.brand.toLowerCase() === own.brand.toLowerCase() && l.model.toLowerCase() === own.model.toLowerCase();
  return listings
    .filter((l) => l.ownerId !== ME && l.status === 'activo' && l.mode !== 'venta' && !same(l))
    .filter((l) => l.price >= value * 0.5 && l.price <= value * 1.45)
    .map((l) => {
      const diff = l.price - value;
      const kind: TradeSuggestion['kind'] = Math.abs(diff) <= value * 0.1 ? 'parejo' : diff > 0 ? 'pones' : 'te_dan';
      return { listing: l, diff, kind };
    })
    .sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
    .slice(0, limit);
}
