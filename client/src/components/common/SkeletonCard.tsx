/**
 * SkeletonCard Component
 * Animated skeleton placeholder for loading states
 * Requirements: 1.7
 */
import React from 'react';
import './SkeletonCard.css';

export interface SkeletonCardProps {
  /** Size variant */
  size?: 'sm' | 'md' | 'lg';
  /** Layout variant */
  layout?: 'card' | 'row' | 'stats';
  /** Number of skeleton lines to show */
  lines?: number;
  /** Show avatar/icon placeholder */
  showIcon?: boolean;
}

export const SkeletonCard: React.FC<SkeletonCardProps> = ({
  size = 'md',
  layout = 'card',
  lines = 3,
  showIcon = true,
}) => {
  const renderLines = () => {
    return Array.from({ length: lines }, (_, index) => (
      <div
        key={index}
        className={`skeleton-card__line skeleton-card__line--${index === 0 ? 'title' : 'text'}`}
        style={{ width: index === 0 ? '70%' : `${60 + Math.random() * 30}%` }}
      />
    ));
  };

  if (layout === 'stats') {
    return (
      <div className={`skeleton-card skeleton-card--stats skeleton-card--${size}`}>
        {showIcon && <div className="skeleton-card__icon" />}
        <div className="skeleton-card__content">
          <div className="skeleton-card__line skeleton-card__line--label" />
          <div className="skeleton-card__line skeleton-card__line--value" />
        </div>
      </div>
    );
  }

  if (layout === 'row') {
    return (
      <div className={`skeleton-card skeleton-card--row skeleton-card--${size}`}>
        {showIcon && <div className="skeleton-card__icon skeleton-card__icon--small" />}
        <div className="skeleton-card__content skeleton-card__content--row">
          {renderLines()}
        </div>
      </div>
    );
  }

  return (
    <div className={`skeleton-card skeleton-card--${size}`}>
      {showIcon && <div className="skeleton-card__icon" />}
      <div className="skeleton-card__content">{renderLines()}</div>
    </div>
  );
};

export default SkeletonCard;
