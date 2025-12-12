/**
 * StatsCard Component
 * Displays statistics with icon, label, value, and optional trend
 * Requirements: 1.1, 2.1
 */
import React from 'react';
import './StatsCard.css';

export interface StatsCardProps {
  icon: string;
  label: string;
  value: string | number;
  trend?: {
    value: number;
    direction: 'up' | 'down';
  };
  color?: 'blue' | 'green' | 'yellow' | 'red';
}

export const StatsCard: React.FC<StatsCardProps> = ({
  icon,
  label,
  value,
  trend,
  color = 'blue',
}) => {
  return (
    <div className={`stats-card stats-card--${color}`}>
      <div className="stats-card__icon-wrapper">
        <i className={`stats-card__icon ${icon}`}></i>
      </div>
      <div className="stats-card__content">
        <span className="stats-card__label">{label}</span>
        <span className="stats-card__value">{value}</span>
        {trend && (
          <span
            className={`stats-card__trend stats-card__trend--${trend.direction}`}
          >
            <i className={`fas fa-arrow-${trend.direction}`}></i> {Math.abs(trend.value)}%
          </span>
        )}
      </div>
    </div>
  );
};

export default StatsCard;
