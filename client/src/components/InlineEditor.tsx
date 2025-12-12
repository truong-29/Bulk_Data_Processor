/**
 * InlineEditor Component
 * @description Inline cell editing with validation based on column type
 * Requirements: 8.1, 8.2, 8.3
 */

import { useState, useRef, useEffect, useCallback } from 'react';
import { ColumnDefinition, ColumnType, ValidationRule } from '../types/schema.types';
import './InlineEditor.css';

interface InlineEditorProps {
  value: unknown;
  column: ColumnDefinition;
  onSave: (value: unknown) => Promise<void>;
  onCancel?: () => void;
  disabled?: boolean;
}

interface ValidationResult {
  valid: boolean;
  message?: string;
}

export default function InlineEditor({
  value,
  column,
  onSave,
  onCancel,
  disabled = false,
}: InlineEditorProps) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(null);

  // Initialize edit value when entering edit mode
  const startEditing = useCallback(() => {
    if (disabled) return;
    setEditing(true);
    setEditValue(formatValueForEdit(value, column.type));
    setError(null);
  }, [disabled, value, column.type]);

  // Focus input when editing starts
  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      if (inputRef.current instanceof HTMLInputElement) {
        inputRef.current.select();
      }
    }
  }, [editing]);

  const formatValueForEdit = (val: unknown, type: ColumnType): string => {
    if (val === null || val === undefined) return '';

    switch (type) {
      case ColumnType.DATE:
        // Format as YYYY-MM-DD for date input
        if (val instanceof Date) {
          return val.toISOString().split('T')[0];
        }
        return String(val).split('T')[0];
      case ColumnType.DATETIME:
        // Format as YYYY-MM-DDTHH:mm for datetime-local input
        if (val instanceof Date) {
          return val.toISOString().slice(0, 16);
        }
        return String(val).slice(0, 16);
      case ColumnType.BOOLEAN:
        return val ? 'true' : 'false';
      default:
        return String(val);
    }
  };

  const formatDisplayValue = (val: unknown): string => {
    if (val === null || val === undefined) return '-';

    switch (column.type) {
      case ColumnType.BOOLEAN:
        return val ? 'Yes' : 'No';
      case ColumnType.DATE:
        return new Date(val as string).toLocaleDateString('en-US');
      case ColumnType.DATETIME:
        return new Date(val as string).toLocaleString('en-US');
      case ColumnType.NUMBER:
        return typeof val === 'number' ? val.toLocaleString('en-US') : String(val);
      case ColumnType.INTEGER:
        return typeof val === 'number' ? val.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(val);
      default:
        return String(val);
    }
  };

  const parseValue = (strValue: string): unknown => {
    if (strValue === '' && !column.required) return null;

    switch (column.type) {
      case ColumnType.NUMBER:
        return strValue === '' ? null : parseFloat(strValue);
      case ColumnType.INTEGER:
        return strValue === '' ? null : parseInt(strValue, 10);
      case ColumnType.BOOLEAN:
        return strValue === 'true';
      case ColumnType.DATE:
      case ColumnType.DATETIME:
        return strValue || null;
      default:
        return strValue;
    }
  };

  const validateValue = (strValue: string): ValidationResult => {
    // Check required
    if (column.required && (strValue === '' || strValue === null || strValue === undefined)) {
      return { valid: false, message: 'This field is required' };
    }

    // Skip further validation if empty and not required
    if (strValue === '') {
      return { valid: true };
    }

    // Type-specific validation
    switch (column.type) {
      case ColumnType.NUMBER:
      case ColumnType.INTEGER: {
        const num = column.type === ColumnType.INTEGER ? parseInt(strValue, 10) : parseFloat(strValue);
        if (isNaN(num)) {
          return { valid: false, message: 'Value must be a number' };
        }
        if (column.type === ColumnType.INTEGER && !Number.isInteger(num)) {
          return { valid: false, message: 'Value must be an integer' };
        }
        break;
      }
      case ColumnType.EMAIL: {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(strValue)) {
          return { valid: false, message: 'Invalid email address' };
        }
        break;
      }
      case ColumnType.DATE:
      case ColumnType.DATETIME: {
        const date = new Date(strValue);
        if (isNaN(date.getTime())) {
          return { valid: false, message: 'Invalid date' };
        }
        break;
      }
    }

    // Validation rule check
    if (column.validation) {
      const ruleResult = validateRule(strValue, column.validation, column.type);
      if (!ruleResult.valid) {
        return ruleResult;
      }
    }

    return { valid: true };
  };

  const validateRule = (
    strValue: string,
    rule: ValidationRule,
    type: ColumnType
  ): ValidationResult => {
    if (rule === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(strValue)) {
        return { valid: false, message: 'Invalid email address' };
      }
    }

    if (rule === 'positive') {
      const num = parseFloat(strValue);
      if (num <= 0) {
        return { valid: false, message: 'Value must be positive' };
      }
    }

    if (rule === 'url') {
      try {
        new URL(strValue);
      } catch {
        return { valid: false, message: 'Invalid URL' };
      }
    }

    if (rule === 'phone') {
      const phoneRegex = /^[\d\s\-+()]{8,20}$/;
      if (!phoneRegex.test(strValue)) {
        return { valid: false, message: 'Invalid phone number' };
      }
    }

    if (rule.startsWith('min:')) {
      const minValue = parseFloat(rule.split(':')[1]);
      if (type === ColumnType.NUMBER || type === ColumnType.INTEGER) {
        const num = parseFloat(strValue);
        if (num < minValue) {
          return { valid: false, message: `Minimum value is ${minValue}` };
        }
      } else {
        if (strValue.length < minValue) {
          return { valid: false, message: `Minimum length is ${minValue} characters` };
        }
      }
    }

    if (rule.startsWith('max:')) {
      const maxValue = parseFloat(rule.split(':')[1]);
      if (type === ColumnType.NUMBER || type === ColumnType.INTEGER) {
        const num = parseFloat(strValue);
        if (num > maxValue) {
          return { valid: false, message: `Maximum value is ${maxValue}` };
        }
      } else {
        if (strValue.length > maxValue) {
          return { valid: false, message: `Maximum length is ${maxValue} characters` };
        }
      }
    }

    return { valid: true };
  };

  const handleSave = async () => {
    // Validate
    const validation = validateValue(editValue);
    if (!validation.valid) {
      setError(validation.message || 'Invalid value');
      return;
    }

    // Parse and save
    setSaving(true);
    setError(null);

    try {
      const parsedValue = parseValue(editValue);
      await onSave(parsedValue);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error saving');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setEditing(false);
    setError(null);
    onCancel?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  const renderInput = () => {
    const commonProps = {
      value: editValue,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setEditValue(e.target.value),
      onKeyDown: handleKeyDown,
      disabled: saving,
      className: `inline-editor-input ${error ? 'has-error' : ''}`,
    };

    switch (column.type) {
      case ColumnType.TEXT:
        return (
          <textarea
            ref={inputRef as React.RefObject<HTMLTextAreaElement>}
            {...commonProps}
            rows={3}
          />
        );

      case ColumnType.NUMBER:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="number"
            step="any"
            {...commonProps}
          />
        );

      case ColumnType.INTEGER:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="number"
            step="1"
            {...commonProps}
          />
        );

      case ColumnType.DATE:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="date"
            {...commonProps}
          />
        );

      case ColumnType.DATETIME:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="datetime-local"
            {...commonProps}
          />
        );

      case ColumnType.BOOLEAN:
        return (
          <select
            ref={inputRef as React.RefObject<HTMLSelectElement>}
            {...commonProps}
          >
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        );

      case ColumnType.EMAIL:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="email"
            {...commonProps}
          />
        );

      default:
        return (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type="text"
            {...commonProps}
          />
        );
    }
  };

  if (!editing) {
    return (
      <div
        className={`inline-editor-display ${disabled ? 'disabled' : ''}`}
        onDoubleClick={startEditing}
        title={disabled ? 'Cannot edit' : 'Double-click to edit'}
      >
        <span className="display-value">{formatDisplayValue(value)}</span>
        {!disabled && <span className="edit-hint"><i className="fas fa-pencil-alt"></i></span>}
      </div>
    );
  }

  return (
    <div className="inline-editor-container">
      <div className="inline-editor-input-wrapper">
        {renderInput()}
      </div>

      {error && <div className="inline-editor-error">{error}</div>}

      <div className="inline-editor-actions">
        <button
          className="inline-editor-btn save-btn"
          onClick={handleSave}
          disabled={saving}
          title="Save (Enter)"
        >
          {saving ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-check"></i>}
        </button>
        <button
          className="inline-editor-btn cancel-btn"
          onClick={handleCancel}
          disabled={saving}
          title="Cancel (Esc)"
        >
          <i className="fas fa-times"></i>
        </button>
      </div>
    </div>
  );
}
