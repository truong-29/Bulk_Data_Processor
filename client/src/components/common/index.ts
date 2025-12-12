/**
 * Common UI Components
 * Export all shared components for easy importing
 */

export { StatsCard } from './StatsCard';
export type { StatsCardProps } from './StatsCard';

export { EmptyState } from './EmptyState';
export type { EmptyStateProps, EmptyStateAction } from './EmptyState';

export { SkeletonCard } from './SkeletonCard';
export type { SkeletonCardProps } from './SkeletonCard';

export { default as FloatingActionBar } from './FloatingActionBar';
export type { FloatingActionBarProps, FloatingActionBarAction } from './FloatingActionBar';

export { MobileActionsDropdown } from './MobileActionsDropdown';
export type { MobileAction } from './MobileActionsDropdown';

export { DotsSpinner } from './DotsSpinner';
export type { DotsSpinnerProps } from './DotsSpinner';

// Helper functions for empty state logic
export { shouldShowEmptyState, filterItems } from './EmptyState.utils';
