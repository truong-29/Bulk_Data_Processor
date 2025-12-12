/**
 * SchemaCard Component
 * Card-based layout for displaying schema information in grid view
 * Requirements: 3.2, 3.3, 3.4
 */
import React, { useState } from 'react';
import { DataSchema } from '../../types/schema.types';
import './SchemaCard.css';

export interface SchemaCardProps {
  /** Schema data to display */
  schema: DataSchema;
  /** View handler */
  onView: (schema: DataSchema) => void;
  /** Edit handler */
  onEdit: (schema: DataSchema) => void;
  /** Delete handler */
  onDelete: (schema: DataSchema) => void;
}

/**
 * Format date to locale string
 */
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  return date.toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const SchemaCard: React.FC<SchemaCardProps> = ({
  schema,
  onView,
  onEdit,
  onDelete,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const handleView = (e: React.MouseEvent) => {
    e.stopPropagation();
    onView(schema);
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit(schema);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDelete(schema);
  };

  const handleCardClick = () => {
    onView(schema);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onView(schema);
    }
  };

  return (
    <article
      className="schema-card"
      onClick={handleCardClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      role="button"
      tabIndex={0}
      aria-label={`Schema: ${schema.name}`}
      data-testid="schema-card"
      data-schema-id={schema.id}
    >
      {/* Header with name and template badge */}
      <header className="schema-card__header">
        <h3 className="schema-card__name" title={schema.name}>
          {schema.name}
        </h3>
        {schema.isTemplate && (
          <span className="schema-card__template-badge" data-testid="template-badge">
            <span className="schema-card__template-icon">📐</span>
            Template
          </span>
        )}
      </header>

      {/* Description preview */}
      <p
        className={`schema-card__description ${
          !schema.description ? 'schema-card__description--empty' : ''
        }`}
      >
        {schema.description || 'No description'}
      </p>

      {/* Meta information */}
      <div className="schema-card__meta">
        {/* Column count badge */}
        <div className="schema-card__column-count" data-testid="column-count">
          <span className="schema-card__meta-icon">📊</span>
          <span className="schema-card__column-value">
            {schema.columns.length} columns
          </span>
        </div>

        {/* Creation date */}
        <div className="schema-card__date" data-testid="creation-date">
          <span className="schema-card__meta-icon">📅</span>
          <span>{formatDate(schema.createdAt)}</span>
        </div>
      </div>

      {/* Action buttons - hover reveal - Requirements: 3.3 */}
      <div
        className={`schema-card__actions ${isHovered ? 'schema-card__actions--visible' : ''}`}
        data-testid="action-buttons"
      >
        <button
          className="schema-card__action-btn schema-card__action-btn--view"
          onClick={handleView}
          aria-label="Xem schema"
          title="Xem"
        >
          👁
        </button>
        <button
          className="schema-card__action-btn schema-card__action-btn--edit"
          onClick={handleEdit}
          aria-label="Edit schema"
          title="Edit"
        >
          ✏️
        </button>
        <button
          className="schema-card__action-btn schema-card__action-btn--delete"
          onClick={handleDelete}
          aria-label="Delete schema"
          title="Delete"
        >
          🗑
        </button>
      </div>
    </article>
  );
};

export default SchemaCard;
