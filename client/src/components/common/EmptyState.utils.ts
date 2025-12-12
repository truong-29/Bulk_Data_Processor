/**
 * EmptyState Utility Functions
 * Helper functions for empty state logic
 */

/**
 * Helper function that determines whether to show empty state
 * This simulates the logic used in list pages
 */
export function shouldShowEmptyState<T>(
  items: T[],
  isLoading: boolean,
): boolean {
  return !isLoading && items.length === 0;
}

/**
 * Helper function that filters items based on search term
 */
export function filterItems<T extends { name: string }>(
  items: T[],
  searchTerm: string,
): T[] {
  if (!searchTerm.trim()) {
    return items;
  }
  const lowerSearch = searchTerm.toLowerCase();
  return items.filter((item) => item.name.toLowerCase().includes(lowerSearch));
}
