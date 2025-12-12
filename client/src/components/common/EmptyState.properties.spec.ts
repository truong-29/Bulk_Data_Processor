/**
 * **Feature: ui-ux-redesign, Property 2: Empty filter results show empty state**
 * **Validates: Requirements 1.6**
 *
 * *For any* filter criteria that returns zero datasets, the UI should render
 * the empty state component instead of the data grid.
 */
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { shouldShowEmptyState, filterItems } from './EmptyState.utils';

describe('EmptyState Property Tests', () => {
  // Arbitrary for generating dataset-like items
  const itemArb = fc.record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 100 }),
    status: fc.constantFrom('active', 'pending', 'error'),
  });

  const itemsArb = fc.array(itemArb, { minLength: 0, maxLength: 50 });

  // Arbitrary for search terms that won't match any generated names
  const unmatchableSearchArb = fc.constantFrom(
    '___NOMATCH___',
    '###INVALID###',
    '~~~NOTFOUND~~~',
    '@@@MISSING@@@',
  );

  describe('Property 2: Empty filter results show empty state', () => {
    it('should show empty state when items array is empty and not loading', () => {
      fc.assert(
        fc.property(fc.boolean(), (isLoading) => {
          const emptyItems: { name: string }[] = [];
          const result = shouldShowEmptyState(emptyItems, isLoading);

          // When not loading and items are empty, should show empty state
          if (!isLoading) {
            return result === true;
          }
          // When loading, should not show empty state (show loading instead)
          return result === false;
        }),
        { numRuns: 100 },
      );
    });

    it('should not show empty state when items exist', () => {
      fc.assert(
        fc.property(
          fc.array(itemArb, { minLength: 1, maxLength: 50 }),
          fc.boolean(),
          (items, isLoading) => {
            const result = shouldShowEmptyState(items, isLoading);
            // When items exist, should never show empty state
            return result === false;
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should show empty state when filter returns no results', () => {
      fc.assert(
        fc.property(itemsArb, unmatchableSearchArb, (items, searchTerm) => {
          const filteredItems = filterItems(items, searchTerm);
          const shouldShow = shouldShowEmptyState(filteredItems, false);

          // If filter returns empty array, should show empty state
          if (filteredItems.length === 0) {
            return shouldShow === true;
          }
          return shouldShow === false;
        }),
        { numRuns: 100 },
      );
    });

    it('should not show empty state while loading regardless of items', () => {
      fc.assert(
        fc.property(itemsArb, (items) => {
          const result = shouldShowEmptyState(items, true);
          // While loading, never show empty state
          return result === false;
        }),
        { numRuns: 100 },
      );
    });

    it('empty state visibility is consistent with filter results', () => {
      fc.assert(
        fc.property(
          itemsArb,
          fc.string({ minLength: 0, maxLength: 50 }),
          (items, searchTerm) => {
            const filteredItems = filterItems(items, searchTerm);
            const showEmptyState = shouldShowEmptyState(filteredItems, false);

            // Empty state should be shown if and only if filtered items is empty
            return showEmptyState === (filteredItems.length === 0);
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
