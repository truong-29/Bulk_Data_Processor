/**
 * SchemaEditor Page
 * @description Tạo và chỉnh sửa schema
 * Requirements: 9.1, 9.4, 4.3, 4.4, 4.6
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { DataSchema, ColumnDefinition, ColumnType, COLUMN_TYPE_LABELS } from '../types/schema.types';
import { schemaApi, ApiError, CreateSchemaDto, UpdateSchemaDto } from '../services/api';
import { DotsSpinner } from '../components/common';
import './SchemaEditor.css';

interface SchemaEditorProps {
  schema?: DataSchema | null;
  onSave?: (schema: DataSchema) => void;
  onCancel?: () => void;
}

/**
 * Validation error structure for form fields
 * Requirements: 4.4
 */
export interface ValidationErrors {
  name?: string;
  columns?: Record<number, { name?: string; type?: string }>;
  general?: string;
}

/**
 * Validate schema form data and return errors for each field
 * Requirements: 4.4
 * 
 * @param name - Schema name
 * @param columns - Array of column definitions
 * @returns ValidationErrors object with errors mapped to field names
 */
export function validateSchemaForm(
  name: string,
  columns: ColumnDefinition[]
): ValidationErrors {
  const errors: ValidationErrors = {};

  // Validate name
  if (!name.trim()) {
    errors.name = 'Schema name is required';
  }

  // Validate columns
  if (columns.length === 0) {
    errors.general = 'Schema must have at least one column';
  } else {
    const columnErrors: Record<number, { name?: string; type?: string }> = {};
    const columnNames = new Set<string>();

    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      const colError: { name?: string; type?: string } = {};

      if (!col.name.trim()) {
        colError.name = 'Column name is required';
      } else {
        const normalizedName = col.name.toLowerCase();
        if (columnNames.has(normalizedName)) {
          colError.name = `Column name "${col.name}" is duplicated`;
        }
        columnNames.add(normalizedName);
      }

      if (Object.keys(colError).length > 0) {
        columnErrors[i] = colError;
      }
    }

    if (Object.keys(columnErrors).length > 0) {
      errors.columns = columnErrors;
    }
  }

  return errors;
}

/**
 * Check if there are any validation errors
 * Requirements: 4.4
 */
export function hasValidationErrors(errors: ValidationErrors): boolean {
  if (errors.name) return true;
  if (errors.general) return true;
  if (errors.columns && Object.keys(errors.columns).length > 0) return true;
  return false;
}

/**
 * Check if form has unsaved changes by comparing current state with initial state
 * Requirements: 4.6
 * 
 * @param currentName - Current schema name
 * @param currentDescription - Current schema description
 * @param currentIsTemplate - Current template flag
 * @param currentColumns - Current columns array
 * @param initialName - Initial schema name
 * @param initialDescription - Initial schema description
 * @param initialIsTemplate - Initial template flag
 * @param initialColumns - Initial columns array
 * @returns true if there are unsaved changes
 */
export function hasUnsavedChanges(
  currentName: string,
  currentDescription: string,
  currentIsTemplate: boolean,
  currentColumns: ColumnDefinition[],
  initialName: string,
  initialDescription: string,
  initialIsTemplate: boolean,
  initialColumns: ColumnDefinition[]
): boolean {
  // Check basic fields
  if (currentName !== initialName) return true;
  if (currentDescription !== initialDescription) return true;
  if (currentIsTemplate !== initialIsTemplate) return true;

  // Check columns length
  if (currentColumns.length !== initialColumns.length) return true;

  // Check each column
  for (let i = 0; i < currentColumns.length; i++) {
    const current = currentColumns[i];
    const initial = initialColumns[i];

    if (current.name !== initial.name) return true;
    if (current.type !== initial.type) return true;
    if (current.required !== initial.required) return true;
    if (current.indexed !== initial.indexed) return true;
    if (current.defaultValue !== initial.defaultValue) return true;
    if (current.validation !== initial.validation) return true;
  }

  return false;
}

/**
 * Reorder columns array by moving item from sourceIndex to targetIndex
 * Requirements: 4.3
 */
export function reorderColumns(
  columns: ColumnDefinition[],
  sourceIndex: number,
  targetIndex: number
): ColumnDefinition[] {
  if (sourceIndex === targetIndex) return columns;
  if (sourceIndex < 0 || sourceIndex >= columns.length) return columns;
  if (targetIndex < 0 || targetIndex >= columns.length) return columns;

  const result = [...columns];
  const [removed] = result.splice(sourceIndex, 1);
  result.splice(targetIndex, 0, removed);
  return result;
}

const DEFAULT_COLUMN: ColumnDefinition = {
  name: '',
  type: ColumnType.STRING,
  required: false,
  indexed: false,
};

export default function SchemaEditor({ schema, onSave, onCancel }: SchemaEditorProps) {
  const isEditMode = !!schema;
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isTemplate, setIsTemplate] = useState(false);
  const [columns, setColumns] = useState<ColumnDefinition[]>([{ ...DEFAULT_COLUMN }]);
  
  const [loading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Validation errors state - Requirements: 4.4
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});
  
  // Drag and drop state - Requirements: 4.3
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  
  // New column animation state - Requirements: 4.2
  const [newColumnIndex, setNewColumnIndex] = useState<number | null>(null);

  // Track initial state for unsaved changes detection - Requirements: 4.6
  const initialStateRef = useRef({
    name: '',
    description: '',
    isTemplate: false,
    columns: [{ ...DEFAULT_COLUMN }] as ColumnDefinition[],
  });

  // Confirmation dialog state - Requirements: 4.6
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const pendingNavigationRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (schema) {
      const initialName = schema.name;
      const initialDescription = schema.description || '';
      const initialIsTemplate = schema.isTemplate;
      const initialColumns = schema.columns.length > 0 ? [...schema.columns] : [{ ...DEFAULT_COLUMN }];
      
      setName(initialName);
      setDescription(initialDescription);
      setIsTemplate(initialIsTemplate);
      setColumns(initialColumns);
      
      // Store initial state
      initialStateRef.current = {
        name: initialName,
        description: initialDescription,
        isTemplate: initialIsTemplate,
        columns: initialColumns,
      };
    } else {
      // Reset initial state for new schema
      initialStateRef.current = {
        name: '',
        description: '',
        isTemplate: false,
        columns: [{ ...DEFAULT_COLUMN }],
      };
    }
  }, [schema]);

  // Check for unsaved changes - Requirements: 4.6
  const checkUnsavedChanges = useCallback((): boolean => {
    return hasUnsavedChanges(
      name,
      description,
      isTemplate,
      columns,
      initialStateRef.current.name,
      initialStateRef.current.description,
      initialStateRef.current.isTemplate,
      initialStateRef.current.columns
    );
  }, [name, description, isTemplate, columns]);

  // Handle navigation with unsaved changes check - Requirements: 4.6
  const handleNavigationAttempt = useCallback((navigateFn: () => void) => {
    if (checkUnsavedChanges()) {
      pendingNavigationRef.current = navigateFn;
      setShowConfirmDialog(true);
    } else {
      navigateFn();
    }
  }, [checkUnsavedChanges]);

  // Confirm navigation - Requirements: 4.6
  const confirmNavigation = useCallback(() => {
    setShowConfirmDialog(false);
    if (pendingNavigationRef.current) {
      pendingNavigationRef.current();
      pendingNavigationRef.current = null;
    }
  }, []);

  // Cancel navigation - Requirements: 4.6
  const cancelNavigation = useCallback(() => {
    setShowConfirmDialog(false);
    pendingNavigationRef.current = null;
  }, []);

  const validateForm = (): boolean => {
    const errors = validateSchemaForm(name, columns);
    setValidationErrors(errors);
    setError(errors.general || null);
    
    // Scroll to first error - Requirements: 4.4
    if (hasValidationErrors(errors)) {
      if (errors.name) {
        document.querySelector('.form-input.error')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (errors.columns) {
        const firstErrorIndex = Math.min(...Object.keys(errors.columns).map(Number));
        const errorRow = document.querySelector(`.column-row:nth-child(${firstErrorIndex + 1})`);
        errorRow?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return false;
    }
    
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      let savedSchema: DataSchema;

      if (isEditMode && schema) {
        const updateDto: UpdateSchemaDto = {
          name: name.trim(),
          description: description.trim() || undefined,
          isTemplate,
          columns,
        };
        savedSchema = await schemaApi.update(schema.id, updateDto);
        setSuccess('Schema updated successfully!');
      } else {
        const createDto: CreateSchemaDto = {
          name: name.trim(),
          description: description.trim() || undefined,
          isTemplate,
          columns,
        };
        savedSchema = await schemaApi.create(createDto);
        setSuccess('Schema created successfully!');
      }

      setTimeout(() => {
        onSave?.(savedSchema);
      }, 1000);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setValidationErrors(prev => ({ ...prev, name: 'Schema name already exists' }));
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : 'An error occurred');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddColumn = () => {
    const newIndex = columns.length;
    setColumns([...columns, { ...DEFAULT_COLUMN }]);
    setNewColumnIndex(newIndex);
    // Clear animation state after animation completes - Requirements: 4.2
    setTimeout(() => setNewColumnIndex(null), 600);
  };

  const handleRemoveColumn = (index: number) => {
    if (columns.length <= 1) return;
    setColumns(columns.filter((_, i) => i !== index));
  };

  const handleColumnChange = (index: number, field: keyof ColumnDefinition, value: unknown) => {
    const newColumns = [...columns];
    newColumns[index] = { ...newColumns[index], [field]: value };
    setColumns(newColumns);
  };

  // Drag and drop handlers - Requirements: 4.3
  const handleDragStart = useCallback((e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
    // Add dragging class after a small delay to allow the drag image to be captured
    setTimeout(() => {
      const row = e.currentTarget;
      row.classList.add('dragging');
    }, 0);
  }, []);

  const handleDragEnd = useCallback((e: React.DragEvent<HTMLTableRowElement>) => {
    e.currentTarget.classList.remove('dragging');
    setDraggedIndex(null);
    setDropTargetIndex(null);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLTableRowElement>, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedIndex !== null && draggedIndex !== index) {
      setDropTargetIndex(index);
    }
  }, [draggedIndex]);

  const handleDragLeave = useCallback(() => {
    setDropTargetIndex(null);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent<HTMLTableRowElement>, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      const reordered = reorderColumns(columns, draggedIndex, targetIndex);
      setColumns(reordered);
    }
    setDraggedIndex(null);
    setDropTargetIndex(null);
  }, [draggedIndex, columns]);

  if (loading) {
    return (
      <div className="schema-editor-container">
        <div className="editor-loading">
          <DotsSpinner size="md" />
          <span>Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="schema-editor-container">
      <div className="schema-editor-header">
        <div className="header-left">
          <button className="back-btn" onClick={() => handleNavigationAttempt(() => onCancel?.())} title="Go back">
            <i className="fas fa-arrow-left"></i>
          </button>
          <h1>{isEditMode ? 'Edit Schema' : 'Create New Schema'}</h1>
        </div>
        <div className="header-actions">
          <button className="cancel-btn" onClick={() => handleNavigationAttempt(() => onCancel?.())}>
            Cancel
          </button>
          <button className="save-btn" onClick={handleSave} disabled={saving}>
            {saving ? (
              <>
                <i className="fas fa-spinner fa-spin"></i> Saving...
              </>
            ) : (
              <>
                <i className="fas fa-save"></i> {isEditMode ? 'Update' : 'Create Schema'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="editor-error">
          <span><i className="fas fa-exclamation-triangle"></i> {error}</span>
          <button onClick={() => setError(null)}><i className="fas fa-times"></i></button>
        </div>
      )}

      {/* Success Message */}
      {success && (
        <div className="editor-success">
          <i className="fas fa-check-circle"></i> {success}
        </div>
      )}

      {/* Unsaved Changes Confirmation Dialog - Requirements: 4.6 */}
      {showConfirmDialog && (
        <div className="confirm-dialog-overlay">
          <div className="confirm-dialog">
            <div className="confirm-dialog-header">
              <i className="fas fa-exclamation-triangle"></i>
              <h3>Unsaved Changes</h3>
            </div>
            <p>You have unsaved changes. Are you sure you want to leave this page?</p>
            <div className="confirm-dialog-actions">
              <button className="cancel-btn" onClick={cancelNavigation}>
                Stay
              </button>
              <button className="confirm-btn" onClick={confirmNavigation}>
                Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Two-Column Layout - Requirements: 4.1 */}
      <div className="editor-content">
        {/* Left Column - Basic Info */}
        <div className="editor-section basic-info">
          <h2 className="section-title"><i className="fas fa-info-circle"></i> Basic Information</h2>
          
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">
                Schema Name <span className="required">*</span>
              </label>
              <input
                type="text"
                className={`form-input ${validationErrors.name ? 'error' : ''}`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setValidationErrors(prev => ({ ...prev, name: undefined }));
                }}
                placeholder="Enter schema name..."
              />
              {validationErrors.name && <span className="field-error">{validationErrors.name}</span>}
            </div>
            
            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="form-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this schema..."
                rows={4}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Template</label>
              <div className="form-checkbox-group">
                <input
                  type="checkbox"
                  className="form-checkbox"
                  id="isTemplate"
                  checked={isTemplate}
                  onChange={(e) => setIsTemplate(e.target.checked)}
                />
                <label htmlFor="isTemplate" className="checkbox-label">
                  Mark as template
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column - Columns Definition */}
        <div className="editor-section columns-section">
        <div className="columns-header">
          <h2 className="section-title"><i className="fas fa-columns"></i> Column Definitions</h2>
          <button className="add-column-btn" onClick={handleAddColumn}>
            <i className="fas fa-plus"></i> Add Column
          </button>
        </div>

        {columns.length > 0 ? (
          <div className="columns-table-wrapper">
            <table className="columns-table">
              <thead>
                <tr>
                  <th style={{ width: '40px' }}></th>
                  <th style={{ width: '22%' }}>Column Name *</th>
                  <th style={{ width: '18%' }}>Data Type</th>
                  <th style={{ width: '10%' }}>Required</th>
                  <th style={{ width: '10%' }}>Index</th>
                  <th style={{ width: '22%' }}>Default Value</th>
                  <th style={{ width: '8%' }}></th>
                </tr>
              </thead>
              <tbody>
                {columns.map((col, index) => (
                  <tr 
                    key={index}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragEnd={handleDragEnd}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, index)}
                    className={`column-row ${draggedIndex === index ? 'dragging' : ''} ${dropTargetIndex === index ? 'drop-target' : ''} ${newColumnIndex === index ? 'new-column animate-in' : ''}`}
                  >
                    <td className="drag-handle-cell">
                      <span className="drag-handle" title="Drag to reorder">
                        <i className="fas fa-grip-vertical"></i>
                      </span>
                    </td>
                    <td className="column-name-cell">
                      <input
                        type="text"
                        className={`column-input ${validationErrors.columns?.[index]?.name ? 'error' : ''}`}
                        value={col.name}
                        onChange={(e) => {
                          handleColumnChange(index, 'name', e.target.value);
                          // Clear validation error for this column
                          if (validationErrors.columns?.[index]) {
                            setValidationErrors(prev => {
                              const newColumns = { ...prev.columns };
                              if (newColumns[index]) {
                                delete newColumns[index].name;
                                if (Object.keys(newColumns[index]).length === 0) {
                                  delete newColumns[index];
                                }
                              }
                              return { ...prev, columns: Object.keys(newColumns).length > 0 ? newColumns : undefined };
                            });
                          }
                        }}
                        placeholder="Column name..."
                      />
                      {validationErrors.columns?.[index]?.name && (
                        <span className="column-field-error">{validationErrors.columns[index].name}</span>
                      )}
                    </td>
                    <td>
                      <select
                        className="column-select"
                        value={col.type}
                        onChange={(e) => handleColumnChange(index, 'type', e.target.value as ColumnType)}
                      >
                        {Object.entries(COLUMN_TYPE_LABELS).map(([type, label]) => (
                          <option key={type} value={type}>{label}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="column-checkbox"
                        checked={col.required}
                        onChange={(e) => handleColumnChange(index, 'required', e.target.checked)}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="column-checkbox"
                        checked={col.indexed}
                        onChange={(e) => handleColumnChange(index, 'indexed', e.target.checked)}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="column-input"
                        value={col.defaultValue as string || ''}
                        onChange={(e) => handleColumnChange(index, 'defaultValue', e.target.value || undefined)}
                        placeholder="Default value..."
                      />
                    </td>
                    <td>
                      <button
                        className="remove-column-btn"
                        onClick={() => handleRemoveColumn(index)}
                        disabled={columns.length <= 1}
                        title="Delete column"
                      >
                        <i className="fas fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="drag-hint"><i className="fas fa-info-circle"></i> Drag and drop to reorder columns</p>
          </div>
        ) : (
          <div className="columns-empty">
            <i className="fas fa-columns"></i>
            <p>No columns yet. Click "Add Column" to get started.</p>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
