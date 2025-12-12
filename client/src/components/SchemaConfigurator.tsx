import { useState, useCallback } from 'react';
import {
  ColumnDefinition,
  ColumnType,
  ValidationRule,
  COLUMN_TYPE_LABELS,
  VALIDATION_RULE_LABELS,
  VALIDATION_RULES_BY_TYPE,
} from '../types/schema.types';
import './SchemaConfigurator.css';

interface SchemaConfiguratorProps {
  columns: ColumnDefinition[];
  sampleData?: Record<string, unknown>[];
  onChange: (columns: ColumnDefinition[]) => void;
  readOnly?: boolean;
}

/**
 * SchemaConfigurator Component
 * Hiển thị và cho phép cấu hình schema columns
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5
 */
function SchemaConfigurator({
  columns,
  sampleData = [],
  onChange,
  readOnly = false,
}: SchemaConfiguratorProps) {
  const [expandedColumn, setExpandedColumn] = useState<string | null>(null);

  const handleTypeChange = useCallback(
    (columnName: string, newType: ColumnType) => {
      const updatedColumns = columns.map((col) => {
        if (col.name === columnName) {
          // Reset validation khi đổi type
          const availableRules = VALIDATION_RULES_BY_TYPE[newType];
          let newValidation = col.validation;
          
          if (col.validation) {
            const baseRule = col.validation.split(':')[0];
            if (!availableRules.includes(baseRule)) {
              newValidation = undefined;
            }
          }
          
          return { ...col, type: newType, validation: newValidation };
        }
        return col;
      });
      onChange(updatedColumns);
    },
    [columns, onChange]
  );

  const handleRequiredChange = useCallback(
    (columnName: string, required: boolean) => {
      const updatedColumns = columns.map((col) =>
        col.name === columnName ? { ...col, required } : col
      );
      onChange(updatedColumns);
    },
    [columns, onChange]
  );

  const handleIndexedChange = useCallback(
    (columnName: string, indexed: boolean) => {
      const updatedColumns = columns.map((col) =>
        col.name === columnName ? { ...col, indexed } : col
      );
      onChange(updatedColumns);
    },
    [columns, onChange]
  );

  const handleValidationChange = useCallback(
    (columnName: string, validation: ValidationRule | undefined) => {
      const updatedColumns = columns.map((col) =>
        col.name === columnName ? { ...col, validation } : col
      );
      onChange(updatedColumns);
    },
    [columns, onChange]
  );

  const toggleExpanded = (columnName: string) => {
    setExpandedColumn(expandedColumn === columnName ? null : columnName);
  };

  const getSampleValues = (columnName: string): string[] => {
    return sampleData
      .slice(0, 3)
      .map((row) => {
        const value = row[columnName];
        if (value === null || value === undefined) return '(empty)';
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
      });
  };

  const getTypeIcon = (type: ColumnType): string => {
    const icons: Record<ColumnType, string> = {
      [ColumnType.STRING]: 'fa-font',
      [ColumnType.TEXT]: 'fa-align-left',
      [ColumnType.NUMBER]: 'fa-hashtag',
      [ColumnType.INTEGER]: 'fa-sort-numeric-up',
      [ColumnType.EMAIL]: 'fa-envelope',
      [ColumnType.DATE]: 'fa-calendar',
      [ColumnType.DATETIME]: 'fa-clock',
      [ColumnType.BOOLEAN]: 'fa-toggle-on',
    };
    return icons[type] || 'fa-font';
  };

  const renderValidationSelector = (column: ColumnDefinition) => {
    const availableRules = VALIDATION_RULES_BY_TYPE[column.type];
    
    if (availableRules.length === 0) {
      return <span className="no-validation">No validation available</span>;
    }

    const hasMinMax = availableRules.includes('min') || availableRules.includes('max');
    const currentRule = column.validation?.split(':')[0] || '';
    const currentValue = column.validation?.split(':')[1] || '';

    return (
      <div className="validation-selector">
        <select
          value={currentRule}
          onChange={(e) => {
            const rule = e.target.value;
            if (!rule) {
              handleValidationChange(column.name, undefined);
            } else if (rule === 'min' || rule === 'max') {
              handleValidationChange(column.name, `${rule}:0` as ValidationRule);
            } else {
              handleValidationChange(column.name, rule as ValidationRule);
            }
          }}
          disabled={readOnly}
          className="validation-select"
        >
          <option value="">None</option>
          {availableRules
            .filter((r) => r !== 'min' && r !== 'max')
            .map((rule) => (
              <option key={rule} value={rule}>
                {VALIDATION_RULE_LABELS[rule] || rule}
              </option>
            ))}
          {hasMinMax && <option value="min">Min Value/Length</option>}
          {hasMinMax && <option value="max">Max Value/Length</option>}
        </select>

        {(currentRule === 'min' || currentRule === 'max') && (
          <input
            type="number"
            value={currentValue}
            onChange={(e) => {
              const value = e.target.value;
              handleValidationChange(
                column.name,
                `${currentRule}:${value}` as ValidationRule
              );
            }}
            disabled={readOnly}
            className="validation-value-input"
            placeholder="Value"
          />
        )}
      </div>
    );
  };

  return (
    <div className="schema-configurator">
      <div className="schema-header">
        <h3 className="schema-title"><i className="fas fa-clipboard-list"></i> Schema Configuration</h3>
        <span className="column-count">{columns.length} columns</span>
      </div>

      <div className="columns-list">
        {columns.map((column) => {
          const isExpanded = expandedColumn === column.name;
          const samples = getSampleValues(column.name);

          return (
            <div
              key={column.name}
              className={`column-item ${isExpanded ? 'expanded' : ''}`}
            >
              <div
                className="column-header"
                onClick={() => toggleExpanded(column.name)}
              >
                <div className="column-info">
                  <span className="type-icon"><i className={`fas ${getTypeIcon(column.type)}`}></i></span>
                  <span className="column-name">{column.name}</span>
                  {column.required && (
                    <span className="badge required">Required</span>
                  )}
                  {column.indexed && (
                    <span className="badge indexed">Indexed</span>
                  )}
                  {column.validation && (
                    <span className="badge validation">{column.validation}</span>
                  )}
                </div>
                <div className="column-type-badge">
                  {COLUMN_TYPE_LABELS[column.type]}
                </div>
                <span className={`expand-icon ${isExpanded ? 'expanded' : ''}`}>
                  <i className="fas fa-chevron-down"></i>
                </span>
              </div>

              {isExpanded && (
                <div className="column-details">
                  {/* Sample Values */}
                  {samples.length > 0 && (
                    <div className="sample-values">
                      <label>Sample Values:</label>
                      <div className="samples">
                        {samples.map((sample, idx) => (
                          <span key={idx} className="sample-value">
                            {sample}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Type Selector */}
                  <div className="config-row">
                    <label>Data Type:</label>
                    <select
                      value={column.type}
                      onChange={(e) =>
                        handleTypeChange(column.name, e.target.value as ColumnType)
                      }
                      disabled={readOnly}
                      className="type-select"
                    >
                      {Object.values(ColumnType).map((type) => (
                        <option key={type} value={type}>
                          {COLUMN_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Validation Rule */}
                  <div className="config-row">
                    <label>Validation:</label>
                    {renderValidationSelector(column)}
                  </div>

                  {/* Checkboxes */}
                  <div className="config-row checkboxes">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={column.required}
                        onChange={(e) =>
                          handleRequiredChange(column.name, e.target.checked)
                        }
                        disabled={readOnly}
                      />
                      <span className="checkbox-text">
                        Required (NOT NULL)
                      </span>
                    </label>

                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={column.indexed}
                        onChange={(e) =>
                          handleIndexedChange(column.name, e.target.checked)
                        }
                        disabled={readOnly}
                      />
                      <span className="checkbox-text">
                        Create Index
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {columns.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon"><i className="fas fa-inbox"></i></span>
          <p>No columns detected</p>
        </div>
      )}
    </div>
  );
}

export default SchemaConfigurator;
