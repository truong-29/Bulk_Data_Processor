/**
 * FilterPanel Component
 * @description Advanced filter panel with text, number range, date range filters
 * Requirements: 7.3
 */

import { useState, useCallback } from 'react';
import { ColumnDefinition, FilterValue, ColumnType } from '../types/schema.types';
import './FilterPanel.css';

interface FilterPanelProps {
  columns: ColumnDefinition[];
  filters: Record<string, FilterValue>;
  onFilterChange: (filters: Record<string, FilterValue>) => void;
  onClear: () => void;
}

interface RangeValue {
  min?: number | string;
  max?: number | string;
}

interface DateRangeValue {
  from?: string;
  to?: string;
}

export default function FilterPanel({
  columns,
  filters,
  onFilterChange,
  onClear,
}: FilterPanelProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggleExpand = (columnName: string) => {
    setExpanded((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(columnName)) {
        newSet.delete(columnName);
      } else {
        newSet.add(columnName);
      }
      return newSet;
    });
  };

  const handleFilterChange = useCallback(
    (columnName: string, value: FilterValue) => {
      const newFilters = { ...filters };

      // Remove filter if value is empty
      if (
        value === '' ||
        value === undefined ||
        (typeof value === 'object' &&
          value !== null &&
          Object.values(value).every((v) => v === undefined || v === ''))
      ) {
        delete newFilters[columnName];
      } else {
        newFilters[columnName] = value;
      }

      onFilterChange(newFilters);
    },
    [filters, onFilterChange]
  );

  const getActiveFilterCount = () => {
    return Object.keys(filters).length;
  };

  const renderFilterInput = (column: ColumnDefinition) => {
    const currentValue = filters[column.name];

    switch (column.type) {
      case ColumnType.NUMBER:
      case ColumnType.INTEGER:
        return (
          <NumberRangeFilter
            value={currentValue as RangeValue | undefined}
            onChange={(value) => handleFilterChange(column.name, value)}
            isInteger={column.type === ColumnType.INTEGER}
          />
        );

      case ColumnType.DATE:
      case ColumnType.DATETIME:
        return (
          <DateRangeFilter
            value={currentValue as DateRangeValue | undefined}
            onChange={(value) => handleFilterChange(column.name, value)}
            includeTime={column.type === ColumnType.DATETIME}
          />
        );

      case ColumnType.BOOLEAN:
        return (
          <BooleanFilter
            value={currentValue as string | undefined}
            onChange={(value) => handleFilterChange(column.name, value)}
          />
        );

      default:
        return (
          <TextFilter
            value={currentValue as string | undefined}
            onChange={(value) => handleFilterChange(column.name, value)}
          />
        );
    }
  };

  const hasActiveFilter = (columnName: string) => {
    return columnName in filters;
  };

  return (
    <div className="filter-panel">
      <div className="filter-panel-header">
        <h3><i className="fas fa-filter"></i> Filters</h3>
        <div className="filter-panel-actions">
          {getActiveFilterCount() > 0 && (
            <span className="active-filter-badge">
              {getActiveFilterCount()} applied
            </span>
          )}
          <button
            className="clear-filters-btn"
            onClick={onClear}
            disabled={getActiveFilterCount() === 0}
          >
            Clear all
          </button>
        </div>
      </div>

      <div className="filter-panel-body">
        {columns.map((column) => (
          <div
            key={column.name}
            className={`filter-item ${hasActiveFilter(column.name) ? 'active' : ''}`}
          >
            <div
              className="filter-item-header"
              onClick={() => toggleExpand(column.name)}
            >
              <div className="filter-item-info">
                <span className="filter-item-name">{column.name}</span>
                <span className="filter-item-type">{column.type}</span>
              </div>
              <div className="filter-item-toggle">
                {hasActiveFilter(column.name) && (
                  <span className="filter-active-dot"></span>
                )}
                <span className={`toggle-icon ${expanded.has(column.name) ? 'expanded' : ''}`}>
                  <i className="fas fa-chevron-down"></i>
                </span>
              </div>
            </div>

            {expanded.has(column.name) && (
              <div className="filter-item-content">
                {renderFilterInput(column)}
                {hasActiveFilter(column.name) && (
                  <button
                    className="clear-single-filter"
                    onClick={() => handleFilterChange(column.name, '')}
                  >
                    Clear this filter
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * TextFilter Component
 */
interface TextFilterProps {
  value: string | undefined;
  onChange: (value: string) => void;
}

function TextFilter({ value, onChange }: TextFilterProps) {
  return (
    <div className="filter-input-group">
      <label>Contains text:</label>
      <input
        type="text"
        placeholder="Enter keyword..."
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="filter-text-input"
      />
    </div>
  );
}

/**
 * NumberRangeFilter Component
 */
interface NumberRangeFilterProps {
  value: RangeValue | undefined;
  onChange: (value: RangeValue) => void;
  isInteger?: boolean;
}

function NumberRangeFilter({ value, onChange, isInteger }: NumberRangeFilterProps) {
  const handleChange = (field: 'min' | 'max', newValue: string) => {
    const currentValue = value || {};
    const parsedValue = newValue === '' ? undefined : isInteger ? parseInt(newValue, 10) : parseFloat(newValue);
    onChange({
      ...currentValue,
      [field]: parsedValue,
    });
  };

  return (
    <div className="filter-input-group">
      <label>Value range:</label>
      <div className="filter-range-inputs">
        <div className="range-input-wrapper">
          <span className="range-label">From</span>
          <input
            type="number"
            placeholder="Min"
            value={value?.min ?? ''}
            onChange={(e) => handleChange('min', e.target.value)}
            className="filter-number-input"
            step={isInteger ? 1 : 'any'}
          />
        </div>
        <div className="range-input-wrapper">
          <span className="range-label">To</span>
          <input
            type="number"
            placeholder="Max"
            value={value?.max ?? ''}
            onChange={(e) => handleChange('max', e.target.value)}
            className="filter-number-input"
            step={isInteger ? 1 : 'any'}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * DateRangeFilter Component
 */
interface DateRangeFilterProps {
  value: DateRangeValue | undefined;
  onChange: (value: DateRangeValue) => void;
  includeTime?: boolean;
}

function DateRangeFilter({ value, onChange, includeTime }: DateRangeFilterProps) {
  const handleChange = (field: 'from' | 'to', newValue: string) => {
    const currentValue = value || {};
    onChange({
      ...currentValue,
      [field]: newValue || undefined,
    });
  };

  const inputType = includeTime ? 'datetime-local' : 'date';

  return (
    <div className="filter-input-group">
      <label>Date range:</label>
      <div className="filter-range-inputs">
        <div className="range-input-wrapper">
          <span className="range-label">From</span>
          <input
            type={inputType}
            value={value?.from ?? ''}
            onChange={(e) => handleChange('from', e.target.value)}
            className="filter-date-input"
          />
        </div>
        <div className="range-input-wrapper">
          <span className="range-label">To</span>
          <input
            type={inputType}
            value={value?.to ?? ''}
            onChange={(e) => handleChange('to', e.target.value)}
            className="filter-date-input"
          />
        </div>
      </div>
    </div>
  );
}

/**
 * BooleanFilter Component
 */
interface BooleanFilterProps {
  value: string | undefined;
  onChange: (value: string) => void;
}

function BooleanFilter({ value, onChange }: BooleanFilterProps) {
  return (
    <div className="filter-input-group">
      <label>Value:</label>
      <div className="filter-boolean-options">
        <label className={`boolean-option ${value === '' || value === undefined ? 'selected' : ''}`}>
          <input
            type="radio"
            name="boolean-filter"
            checked={value === '' || value === undefined}
            onChange={() => onChange('')}
          />
          <span>All</span>
        </label>
        <label className={`boolean-option ${value === 'true' ? 'selected' : ''}`}>
          <input
            type="radio"
            name="boolean-filter"
            checked={value === 'true'}
            onChange={() => onChange('true')}
          />
          <span><i className="fas fa-check"></i> Yes</span>
        </label>
        <label className={`boolean-option ${value === 'false' ? 'selected' : ''}`}>
          <input
            type="radio"
            name="boolean-filter"
            checked={value === 'false'}
            onChange={() => onChange('false')}
          />
          <span><i className="fas fa-times"></i> No</span>
        </label>
      </div>
    </div>
  );
}
