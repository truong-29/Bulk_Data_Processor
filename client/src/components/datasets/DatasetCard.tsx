/**
 * DatasetCard Component
 * Card-based layout for displaying dataset information in grid view
 * Requirements: 1.2, 1.3, 1.4
 */
import React from 'react';
import { Dataset } from '../../types/schema.types';
import './DatasetCard.css';

export interface DatasetCardProps {
  /** Dataset data to display */
  dataset: Dataset;
  /** Click handler for navigation - Requirements: 1.4 */
  onClick: (dataset: Dataset) => void;
}

/**
 * Format row count with locale-aware number formatting
 */
const formatRowCount = (count: number): string => {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toLocaleString();
};

/**
 * Format date to locale string
 */
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

/**
 * Get status class name based on status value
 */
const getStatusClassName = (status: string): string => {
  const normalizedStatus = status.toLowerCase();
  if (['active', 'completed'].includes(normalizedStatus)) {
    return 'dataset-card__status--active';
  }
  if (['importing', 'pending', 'processing'].includes(normalizedStatus)) {
    return 'dataset-card__status--importing';
  }
  if (['error', 'failed'].includes(normalizedStatus)) {
    return 'dataset-card__status--error';
  }
  return 'dataset-card__status--active';
};


export const DatasetCard: React.FC<DatasetCardProps> = ({ dataset, onClick }) => {
  const handleClick = () => {
    onClick(dataset);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick(dataset);
    }
  };

  return (
    <article
      className="dataset-card"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label={`Dataset: ${dataset.name}`}
      data-testid="dataset-card"
      data-dataset-id={dataset.id}
    >
      {/* Header with name and status */}
      <header className="dataset-card__header">
        <h3 className="dataset-card__name" title={dataset.name}>
          {dataset.name}
        </h3>
        <span
          className={`dataset-card__status ${getStatusClassName(dataset.status)}`}
        >
          {dataset.status}
        </span>
      </header>

      {/* Description */}
      <p
        className={`dataset-card__description ${
          !dataset.description ? 'dataset-card__description--empty' : ''
        }`}
      >
        {dataset.description || 'No description'}
      </p>

      {/* Meta information */}
      <div className="dataset-card__meta">
        {/* Schema info */}
        <div className="dataset-card__meta-row">
          <i className="dataset-card__meta-icon fas fa-clipboard-list"></i>
          <span className="dataset-card__meta-label">Schema:</span>
          <span className="dataset-card__schema">
            {dataset.schema?.name || 'N/A'}
          </span>
        </div>

        {/* Footer with rows and date */}
        <div className="dataset-card__footer">
          <span className="dataset-card__rows">
            <i className="dataset-card__meta-icon fas fa-table"></i>
            {formatRowCount(dataset.rowCount)} rows
          </span>
          <span className="dataset-card__date">
            <i className="dataset-card__meta-icon fas fa-calendar-alt"></i>
            {formatDate(dataset.createdAt)}
          </span>
        </div>
      </div>
    </article>
  );
};

export default DatasetCard;
