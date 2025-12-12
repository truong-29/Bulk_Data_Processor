import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  SchemaMatch,
  ImportMode,
  ImportOptions,
  ColumnDefinition,
} from '../types/schema.types';
import { schemaApi } from '../services/api';
import './SchemaMatchSelector.css';

const MAX_VISIBLE_SCHEMAS = 3;

interface SchemaMatchSelectorProps {
  matchingSchemas: SchemaMatch[];
  suggestedSchema: ColumnDefinition[];
  onSelect: (options: ImportOptions) => void;
  defaultDatasetName?: string;
  /** Layout mode: 'vertical' (default) or 'horizontal' for remaining sections */
  remainingLayout?: 'vertical' | 'horizontal';
}

/**
 * SchemaMatchSelector Component
 * Hiển thị matching schemas và cho phép chọn mode import
 * Requirements: 3.4, 3.5, 3.6
 */
function SchemaMatchSelector({
  matchingSchemas,
  suggestedSchema,
  onSelect,
  defaultDatasetName = '',
  remainingLayout = 'vertical',
}: SchemaMatchSelectorProps) {
  const [selectedMode, setSelectedMode] = useState<ImportMode>('new_schema');
  const [selectedSchemaId, setSelectedSchemaId] = useState<string | null>(null);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | null>(null);
  const [datasetName, setDatasetName] = useState(defaultDatasetName);
  const [schemaName, setSchemaName] = useState('');
  const [schemaNameError, setSchemaNameError] = useState<string | null>(null);
  const [isCheckingName, setIsCheckingName] = useState(false);

  const [showAllExact, setShowAllExact] = useState(false);
  const [showAllPartial, setShowAllPartial] = useState(false);

  const exactMatches = matchingSchemas.filter((m) => m.matchType === 'exact');
  const partialMatches = matchingSchemas.filter((m) => m.matchType === 'partial');

  const selectedSchema = matchingSchemas.find((m) => m.schemaId === selectedSchemaId);

  // Visible schemas based on expand state - keep original order, don't reorder on selection
  const visibleExactMatches = useMemo(() => {
    if (showAllExact || exactMatches.length <= MAX_VISIBLE_SCHEMAS) {
      return exactMatches;
    }
    return exactMatches.slice(0, MAX_VISIBLE_SCHEMAS);
  }, [exactMatches, showAllExact]);

  const visiblePartialMatches = useMemo(() => {
    if (showAllPartial || partialMatches.length <= MAX_VISIBLE_SCHEMAS) {
      return partialMatches;
    }
    return partialMatches.slice(0, MAX_VISIBLE_SCHEMAS);
  }, [partialMatches, showAllPartial]);

  // Debounced check for schema name existence
  const checkSchemaName = useCallback(async (name: string) => {
    if (!name.trim()) {
      setSchemaNameError(null);
      return;
    }

    setIsCheckingName(true);
    try {
      const result = await schemaApi.checkNameExists(name);
      if (result.exists) {
        setSchemaNameError(`Schema "${name}" already exists. Please choose a different name.`);
      } else {
        setSchemaNameError(null);
      }
    } catch {
      // Ignore errors during check
      setSchemaNameError(null);
    } finally {
      setIsCheckingName(false);
    }
  }, []);

  // Check schema name when it changes (with debounce)
  useEffect(() => {
    if (selectedMode !== 'new_schema' || !schemaName.trim()) {
      setSchemaNameError(null);
      return;
    }

    const timer = setTimeout(() => {
      checkSchemaName(schemaName);
    }, 500);

    return () => clearTimeout(timer);
  }, [schemaName, selectedMode, checkSchemaName]);

  const handleModeChange = (mode: ImportMode) => {
    setSelectedMode(mode);
    if (mode === 'new_schema') {
      setSelectedSchemaId(null);
      setSelectedDatasetId(null);
    }
  };

  const handleSchemaSelect = (schemaId: string) => {
    setSelectedSchemaId(schemaId);
    setSelectedDatasetId(null);
    if (selectedMode === 'new_schema') {
      setSelectedMode('new_dataset');
    }
    
    // Auto-expand if selected schema is not in visible list
    const isInExactVisible = visibleExactMatches.some(m => m.schemaId === schemaId);
    const isInExact = exactMatches.some(m => m.schemaId === schemaId);
    if (isInExact && !isInExactVisible) {
      setShowAllExact(true);
    }
    
    const isInPartialVisible = visiblePartialMatches.some(m => m.schemaId === schemaId);
    const isInPartial = partialMatches.some(m => m.schemaId === schemaId);
    if (isInPartial && !isInPartialVisible) {
      setShowAllPartial(true);
    }
  };

  const handleDatasetSelect = (datasetId: string) => {
    setSelectedDatasetId(datasetId);
    setSelectedMode('append');
  };

  const handleConfirm = () => {
    const options: ImportOptions = {
      mode: selectedMode,
      // Dataset name: use input or fallback to default (file name)
      datasetName: datasetName.trim() || defaultDatasetName || 'Untitled Dataset',
    };

    if (selectedMode === 'append' && selectedDatasetId) {
      options.targetDatasetId = selectedDatasetId;
      options.existingSchemaId = selectedSchemaId || undefined;
    } else if (selectedMode === 'new_dataset' && selectedSchemaId) {
      options.existingSchemaId = selectedSchemaId;
    } else if (selectedMode === 'new_schema') {
      // Schema name is required and must be English only
      options.schemaName = schemaName.trim();
      options.columns = suggestedSchema;
    }

    onSelect(options);
  };

  const getMatchIcon = (matchType: 'exact' | 'partial'): JSX.Element => {
    return matchType === 'exact' 
      ? <i className="fas fa-check-circle text-success"></i>
      : <i className="fas fa-exclamation-circle text-warning"></i>;
  };

  const isValid = (): boolean => {
    if (selectedMode === 'append' && !selectedDatasetId) return false;
    if (selectedMode === 'new_dataset' && !selectedSchemaId) return false;
    // Schema name is required for new_schema mode and must not have error
    if (selectedMode === 'new_schema') {
      if (!schemaName.trim()) return false;
      if (schemaNameError) return false;
      if (isCheckingName) return false;
    }
    return true;
  };

  // Helper function to render remaining sections
  function renderRemainingSections() {
    return (
      <>
        {/* Matching Schemas */}
        {matchingSchemas.length > 0 && selectedMode !== 'new_schema' && (
          <div className="matches-section">
            <h3 className="section-title"><i className="fas fa-search"></i> Matching Schemas</h3>

            {exactMatches.length > 0 && (
              <div className="match-group">
                <h4 className="group-title">
                  <span className="match-badge exact">Exact Matches</span>
                  <span className="match-count">{exactMatches.length}</span>
                </h4>
                <div className="schema-list compact">
                  {visibleExactMatches.map((match) => (
                    <div
                      key={match.schemaId}
                      className={`schema-card compact ${
                        selectedSchemaId === match.schemaId ? 'selected' : ''
                      }`}
                      onClick={() => handleSchemaSelect(match.schemaId)}
                    >
                      <div className="schema-header">
                        <span className="match-icon">{getMatchIcon(match.matchType)}</span>
                        <span className="schema-name">{match.schemaName}</span>
                        <span className="schema-meta-inline">
                          <span className="column-count">{match.matchedColumns.length} cols</span>
                          <span className="dataset-count">{match.datasets.length} ds</span>
                        </span>
                        <span className="match-percentage">{match.matchPercentage}%</span>
                      </div>

                      {/* Datasets for append */}
                      {selectedSchemaId === match.schemaId &&
                        match.datasets.length > 0 &&
                        selectedMode === 'append' && (
                          <div className="datasets-list">
                            <span className="datasets-label">Select dataset to append:</span>
                            {match.datasets.slice(0, 3).map((dataset) => (
                              <div
                                key={dataset.id}
                                className={`dataset-item ${
                                  selectedDatasetId === dataset.id ? 'selected' : ''
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDatasetSelect(dataset.id);
                                }}
                              >
                                <span className="dataset-name">{dataset.name}</span>
                                <span className="dataset-info">
                                  {dataset.rowCount.toLocaleString()} rows
                                </span>
                              </div>
                            ))}
                            {match.datasets.length > 3 && (
                              <div className="more-datasets">
                                +{match.datasets.length - 3} more datasets
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                  ))}
                </div>
                {exactMatches.length > MAX_VISIBLE_SCHEMAS && (
                  <button 
                    className="show-more-btn"
                    onClick={() => setShowAllExact(!showAllExact)}
                  >
                    {showAllExact ? (
                      <><i className="fas fa-chevron-up"></i> Show less</>
                    ) : (
                      <><i className="fas fa-chevron-down"></i> Show {exactMatches.length - MAX_VISIBLE_SCHEMAS} more</>
                    )}
                  </button>
                )}
              </div>
            )}

            {partialMatches.length > 0 && selectedMode === 'new_dataset' && (
              <div className="match-group">
                <h4 className="group-title">
                  <span className="match-badge partial">Partial Matches</span>
                  <span className="match-count">{partialMatches.length}</span>
                </h4>
                <div className="schema-list compact">
                  {visiblePartialMatches.map((match) => (
                    <div
                      key={match.schemaId}
                      className={`schema-card compact ${
                        selectedSchemaId === match.schemaId ? 'selected' : ''
                      }`}
                      onClick={() => handleSchemaSelect(match.schemaId)}
                    >
                      <div className="schema-header">
                        <span className="match-icon">{getMatchIcon(match.matchType)}</span>
                        <span className="schema-name">{match.schemaName}</span>
                        <span className="schema-meta-inline">
                          <span className="column-count">
                            {match.matchedColumns.length}/{match.matchedColumns.length + match.missingColumns.length} cols
                          </span>
                        </span>
                        <span className="match-percentage">{match.matchPercentage}%</span>
                      </div>
                      {selectedSchemaId === match.schemaId && (
                        <>
                          {match.missingColumns.length > 0 && (
                            <div className="column-diff">
                              <span className="diff-label missing">
                                Missing: {match.missingColumns.join(', ')}
                              </span>
                            </div>
                          )}
                          {match.extraColumns.length > 0 && (
                            <div className="column-diff">
                              <span className="diff-label extra">
                                Extra: {match.extraColumns.join(', ')}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
                {partialMatches.length > MAX_VISIBLE_SCHEMAS && (
                  <button 
                    className="show-more-btn"
                    onClick={() => setShowAllPartial(!showAllPartial)}
                  >
                    {showAllPartial ? (
                      <><i className="fas fa-chevron-up"></i> Show less</>
                    ) : (
                      <><i className="fas fa-chevron-down"></i> Show {partialMatches.length - MAX_VISIBLE_SCHEMAS} more</>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Name Inputs */}
        {selectedMode !== 'append' && (
          <div className="input-section">
            {selectedMode === 'new_schema' && (
              <label className="input-label">
                <i className="fas fa-clipboard-list"></i> Schema Name
                <div className="input-with-status">
                  <input
                    type="text"
                    value={schemaName}
                    onChange={(e) => {
                      // Only allow English letters, numbers, underscore
                      const value = e.target.value.replace(/[^a-zA-Z0-9_]/g, '');
                      setSchemaName(value);
                    }}
                    placeholder="e.g. products, customers, orders..."
                    className={`text-input ${schemaNameError ? 'input-error' : ''}`}
                    required
                  />
                  {isCheckingName && <span className="input-status checking"><i className="fas fa-spinner fa-spin"></i></span>}
                  {!isCheckingName && schemaName && !schemaNameError && (
                    <span className="input-status valid"><i className="fas fa-check"></i></span>
                  )}
                </div>
                {schemaNameError ? (
                  <span className="input-error-message"><i className="fas fa-exclamation-triangle"></i> {schemaNameError}</span>
                ) : (
                  <span className="input-hint">Only English letters, numbers, underscore (like database table name)</span>
                )}
              </label>
            )}

            <label className="input-label">
              <i className="fas fa-folder"></i> Dataset Name (optional)
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                placeholder="Leave empty to use file name"
                className="text-input"
              />
              <span className="input-hint">Display name, can use Vietnamese</span>
            </label>
          </div>
        )}

        {/* Summary */}
        <div className="summary-section">
          <div className="summary-content">
            {selectedMode === 'new_schema' && (
              <p>
                <i className="fas fa-file-alt"></i> Will create new schema with {suggestedSchema.length} columns and
                import data into new dataset.
              </p>
            )}
            {selectedMode === 'new_dataset' && selectedSchema && (
              <p>
                <i className="fas fa-clipboard-list"></i> Will use schema "{selectedSchema.schemaName}" and create new
                dataset.
              </p>
            )}
            {selectedMode === 'append' && selectedDatasetId && selectedSchema && (
              <p>
                <i className="fas fa-layer-group"></i> Will append data to existing dataset using schema "
                {selectedSchema.schemaName}".
              </p>
            )}
          </div>

          <button
            className="confirm-button"
            onClick={handleConfirm}
            disabled={!isValid()}
          >
            <i className="fas fa-play"></i> {selectedMode === 'append' ? 'Append Data' : 'Create & Import'}
          </button>
        </div>
      </>
    );
  }

  return (
    <div className={`schema-match-selector ${remainingLayout === 'horizontal' ? 'layout-horizontal' : ''}`}>
      {/* Mode Selection */}
      <div className="mode-section">
        <h3 className="section-title"><i className="fas fa-bullseye"></i> Import Mode</h3>
        <div className="mode-options">
          <label
            className={`mode-option ${selectedMode === 'new_schema' ? 'selected' : ''}`}
          >
            <input
              type="radio"
              name="importMode"
              checked={selectedMode === 'new_schema'}
              onChange={() => handleModeChange('new_schema')}
            />
            <div className="mode-content">
              <span className="mode-icon"><i className="fas fa-plus-circle"></i></span>
              <div className="mode-info">
                <span className="mode-title">Create New Schema</span>
                <span className="mode-desc">
                  Create a new schema and dataset from detected columns
                </span>
              </div>
            </div>
          </label>

          <label
            className={`mode-option ${selectedMode === 'new_dataset' ? 'selected' : ''} ${
              matchingSchemas.length === 0 ? 'disabled' : ''
            }`}
          >
            <input
              type="radio"
              name="importMode"
              checked={selectedMode === 'new_dataset'}
              onChange={() => handleModeChange('new_dataset')}
              disabled={matchingSchemas.length === 0}
            />
            <div className="mode-content">
              <span className="mode-icon"><i className="fas fa-clipboard-list"></i></span>
              <div className="mode-info">
                <span className="mode-title">Use Existing Schema</span>
                <span className="mode-desc">
                  Create new dataset using an existing schema
                </span>
              </div>
            </div>
          </label>

          <label
            className={`mode-option ${selectedMode === 'append' ? 'selected' : ''} ${
              !exactMatches.some((m) => m.datasets.length > 0) ? 'disabled' : ''
            }`}
          >
            <input
              type="radio"
              name="importMode"
              checked={selectedMode === 'append'}
              onChange={() => handleModeChange('append')}
              disabled={!exactMatches.some((m) => m.datasets.length > 0)}
            />
            <div className="mode-content">
              <span className="mode-icon"><i className="fas fa-layer-group"></i></span>
              <div className="mode-info">
                <span className="mode-title">Append to Dataset</span>
                <span className="mode-desc">
                  Add data to an existing dataset
                </span>
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Remaining Sections Container */}
      <div className="remaining-sections">
        {renderRemainingSections()}
      </div>
    </div>
  );
}

export default SchemaMatchSelector;
