/**
 * MobileActionsDropdown Component
 * Dropdown menu for actions on mobile devices
 * Requirements: 6.5
 */

import { useState, useRef, useEffect } from 'react';
import './MobileActionsDropdown.css';

export interface MobileAction {
  id: string;
  label: string;
  icon?: string;
  onClick: () => void;
  variant?: 'default' | 'danger' | 'primary';
  disabled?: boolean;
}

interface MobileActionsDropdownProps {
  actions: MobileAction[];
  triggerIcon?: string;
  className?: string;
}

export function MobileActionsDropdown({
  actions,
  triggerIcon = 'fa-ellipsis-v',
  className = '',
}: MobileActionsDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  // Close dropdown on escape key
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen]);

  const handleActionClick = (action: MobileAction) => {
    if (!action.disabled) {
      action.onClick();
      setIsOpen(false);
    }
  };

  if (actions.length === 0) return null;

  return (
    <div 
      ref={dropdownRef} 
      className={`mobile-actions-dropdown ${className}`}
    >
      <button
        type="button"
        className="mobile-actions-trigger"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label="More actions"
      >
        <i className={`fas ${triggerIcon}`}></i>
      </button>

      <div className={`mobile-actions-menu ${isOpen ? 'open' : ''}`}>
        {actions.map((action, index) => (
          <div key={action.id}>
            {index > 0 && actions[index - 1].variant !== action.variant && (
              <div className="mobile-actions-menu-divider" />
            )}
            <button
              type="button"
              className={`mobile-actions-menu-item ${action.variant || 'default'} ${action.disabled ? 'disabled' : ''}`}
              onClick={() => handleActionClick(action)}
              disabled={action.disabled}
            >
              {action.icon && <i className={`fas ${action.icon}`}></i>}
              <span>{action.label}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default MobileActionsDropdown;
