import { useCallback } from 'react';
import type { Product } from '../domain/types';
import { useApp, type AddResult } from './AppProvider';

/**
 * Add to cart. If the cart holds another merchant's items, the product is parked
 * in `pendingConflict` and <CartConflictOverlay /> asks the user what to do.
 * Returns 'added' or 'conflict' so callers (e.g. the detail screen) know whether to close.
 */
export function useAddToCart() {
  const { addToCart, setPendingConflict } = useApp();
  return useCallback(
    (p: Product): AddResult => {
      const result = addToCart(p);
      if (result === 'conflict') setPendingConflict(p);
      return result;
    },
    [addToCart, setPendingConflict],
  );
}
