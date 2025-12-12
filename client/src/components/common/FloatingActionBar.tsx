/**
 * FloatingActionBar Component
 * @description Floating action bar for bulk operations on selected rows
 * Requirements: 2.5
 * 
 * **Feature: ui-ux-redesign, Property 4: Row selection shows action bar**
 */

import './FloatingActionBar.css';

export interface FloatingActionBarAction {
  id: string;
  label: string;
  icon?: string;
  variant?: 'primary' | 'danger' | 'secondary';
  onClick: () => void;
  disabled?: boolean;
}

export interface FloatingActionBarProps {
  selectedCount: number;
  actions: FloatingActionBarAction[];
  onClearSelection?: () => void;
}

export default function FloatingActionBar({
  selectedCount,
  actions,
  onClearSelection,
}: FloatingActionBarProps) {
  // Property 4: Row selection shows action bar
  // When selectedCount > 0, the action bar should be visible
  // When selectedCount === 0, the action bar should be hidden
  const isVisible = selectedCount > 0;

  if (!isVisible) {
    return null;
  }

  return (
    <div className="floating-action-bar" data-testid="floating-action-bar">
      <div className="floating-action-bar-content">
        <div className="floating-action-bar-info">
          <span className="selected-count">
            <i className="fas fa-check-circle"></i>
            {selectedCount} rows selected
          </span>
          {onClearSelection && (
            <button
              className="clear-selection-btn"
              onClick={onClearSelection}
              aria-label="Bỏ chọn tất cả"
            >
              <i className="fas fa-times"></i>
              Bỏ chọn
            </button>
          )}
        </div>

        <div className="floating-action-bar-actions">
          {actions.map((action) => (
            <button
              key={action.id}
              className={`action-btn action-btn-${action.variant || 'secondary'}`}
              onClick={action.onClick}
              disabled={action.disabled}
              aria-label={action.label}
            >
              {action.icon && <i className={action.icon}></i>}
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
