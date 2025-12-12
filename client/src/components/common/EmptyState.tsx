/**
 * EmptyState Component
 * Displays illustrated empty state with optional call-to-action
 * Requirements: 1.6, 2.7, 3.6
 */
import React from 'react';
import './EmptyState.css';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  action?: EmptyStateAction;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="empty-state" data-testid="empty-state">
      <div className="empty-state__illustration">
        <i className={`empty-state__icon ${icon}`}></i>
      </div>
      <h3 className="empty-state__title">{title}</h3>
      <p className="empty-state__description">{description}</p>
      {action && (
        <button
          className="empty-state__action"
          onClick={action.onClick}
          type="button"
        >
          {action.label}
        </button>
      )}
    </div>
  );
};

export default EmptyState;
