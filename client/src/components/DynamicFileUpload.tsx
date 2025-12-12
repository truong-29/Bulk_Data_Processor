import React, { useState, useRef, useEffect, DragEvent, ChangeEvent, useCallback, useMemo } from 'react';
import { useSchemaPreview } from '../hooks/useSchemaPreview';
import { ImportOptions, ColumnDefinition } from '../types/schema.types';
import { ProgressData, UploadStatus } from '../types';
import SchemaConfigurator from './SchemaConfigurator';
import SchemaMatchSelector from './SchemaMatchSelector';
import { DotsSpinner } from './common';
import './DynamicFileUpload.css';

/**
 * Upload Step enum
 */
export enum UploadStep {
  UPLOAD = 'upload',
  PREVIEW = 'preview',
  CONFIGURE = 'configure',
  IMPORT = 'import',
}

interface DynamicFileUploadProps {
  onImportComplete?: (datasetId: string) => void;
  onImportStart?: (sessionId: string) => void;
  onReset?: () => void;
  disabled?: boolean;
  /** Progress data from WebSocket for tracking import completion */
  importProgress?: ProgressData | null;
}

const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

export function validateFileType(filename: string): boolean {
  const ext = filename.toLowerCase().slice(filename.lastIndexOf('.'));
  return ALLOWED_EXTENSIONS.includes(ext);
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * DynamicFileUpload Component
 * Step wizard: Upload → Preview → Configure → Import
 * Requirements: 1.1, 2.1
 */
function DynamicFileUpload({
  onImportComplete: _onImportComplete, // Completion is now handled via WebSocket in parent
  onImportStart,
  onReset,
  disabled = false,
  importProgress,
}: DynamicFileUploadProps) {
  const [currentStep, setCurrentStep] = useState<UploadStep>(UploadStep.UPLOAD);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [importCompleted, setImportCompleted] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Watch for import completion from WebSocket - only if sessionId matches
  useEffect(() => {
    if (
      importProgress?.status === UploadStatus.COMPLETED && 
      currentStep === UploadStep.IMPORT &&
      currentSessionId &&
      importProgress?.sessionId === currentSessionId
    ) {
      setImportCompleted(true);
    }
  }, [importProgress?.status, importProgress?.sessionId, currentStep, currentSessionId]);

  const {
    file,
    isLoading,
    error,
    headers,
    sampleData,
    matchingSchemas,
    configuredSchema,
    isImporting,
    uploadForPreview,
    updateSchema,
    importData,
    reset,
    clearError,
  } = useSchemaPreview();

  const isDisabled = disabled || isLoading || isImporting;

  // Step labels with FontAwesome icons
  const steps = [
    { key: UploadStep.UPLOAD, label: 'Upload', icon: 'fa-cloud-upload-alt' },
    { key: UploadStep.PREVIEW, label: 'Preview', icon: 'fa-eye' },
    { key: UploadStep.CONFIGURE, label: 'Configure', icon: 'fa-cog' },
    { key: UploadStep.IMPORT, label: 'Import', icon: 'fa-check' },
  ];

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDisabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    if (isDisabled) return;

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (isDisabled) return;

    const files = e.target.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }

    e.target.value = '';
  };

  const handleFile = async (selectedFile: File) => {
    if (isDisabled) return;

    setFileError(null);
    clearError();

    if (!validateFileType(selectedFile.name)) {
      setFileError('Invalid file type. Only CSV and Excel files are accepted.');
      return;
    }

    try {
      setUploadProgress(0);
      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 100);

      await uploadForPreview(selectedFile);
      
      clearInterval(progressInterval);
      setUploadProgress(100);
      
      // Move to preview step
      setCurrentStep(UploadStep.PREVIEW);
    } catch {
      setUploadProgress(0);
    }
  };

  const handleClick = () => {
    if (!isDisabled && currentStep === UploadStep.UPLOAD) {
      fileInputRef.current?.click();
    }
  };

  const handleSchemaChange = useCallback(
    (schema: ColumnDefinition[]) => {
      updateSchema(schema);
    },
    [updateSchema]
  );

  // Determine layout for remaining sections based on schema columns count
  // If Schema Configuration is short (few columns), remaining sections go horizontal
  // If Schema Configuration is ~3/4 of Import Mode height, remaining sections stay vertical
  const remainingLayout = useMemo(() => {
    // Estimate: each column item ~50px, header ~50px
    // Import Mode: mode-section ~250px, matches ~200px, input ~150px, summary ~80px = ~680px total
    // If schema height < 75% of Import Mode total, use horizontal layout
    const schemaEstimatedHeight = 50 + configuredSchema.length * 50;
    const importModeEstimatedHeight = 680;
    
    if (schemaEstimatedHeight < importModeEstimatedHeight * 0.75) {
      return 'horizontal' as const;
    }
    return 'vertical' as const;
  }, [configuredSchema.length]);

  const handleImportSelect = async (options: ImportOptions) => {
    try {
      // Update options với configured schema nếu là new_schema mode
      if (options.mode === 'new_schema') {
        options.columns = configuredSchema;
      }

      setCurrentStep(UploadStep.IMPORT);
      setImportCompleted(false); // Reset completion state
      setCurrentSessionId(null); // Reset session ID
      
      // importData now returns sessionId for WebSocket tracking
      const result = await importData(options);
      
      // Store current session ID for matching
      setCurrentSessionId(result.sessionId);
      
      // Notify parent to start WebSocket tracking
      if (onImportStart && result.sessionId) {
        onImportStart(result.sessionId);
      }
    } catch {
      // Error is handled by hook
      setCurrentStep(UploadStep.CONFIGURE);
    }
  };

  const handleBack = () => {
    if (currentStep === UploadStep.PREVIEW) {
      setCurrentStep(UploadStep.UPLOAD);
    } else if (currentStep === UploadStep.CONFIGURE) {
      setCurrentStep(UploadStep.PREVIEW);
    }
  };

  const handleNext = () => {
    if (currentStep === UploadStep.PREVIEW) {
      setCurrentStep(UploadStep.CONFIGURE);
    }
  };

  const handleReset = () => {
    reset();
    setCurrentStep(UploadStep.UPLOAD);
    setFileError(null);
    setUploadProgress(0);
    setImportCompleted(false);
    setCurrentSessionId(null);
    // Notify parent to reset progress
    onReset?.();
  };

  const getFileIcon = (filename: string) => {
    const ext = filename.toLowerCase();
    if (ext.endsWith('.csv')) return 'fa-file-csv';
    if (ext.endsWith('.xlsx') || ext.endsWith('.xls')) return 'fa-file-excel';
    return 'fa-file';
  };

  const getStepIndex = (step: UploadStep): number => {
    return steps.findIndex((s) => s.key === step);
  };

  const currentStepIndex = getStepIndex(currentStep);

  return (
    <div className="dynamic-file-upload">
      {/* Step Indicator */}
      <div className="step-indicator">
        {steps.map((step, index) => (
          <React.Fragment key={step.key}>
            <div
              className={`step-item ${
                index < currentStepIndex
                  ? 'completed'
                  : index === currentStepIndex
                  ? 'active'
                  : ''
              }`}
            >
              <div className="step-circle">
                <i className={`fas ${index < currentStepIndex ? 'fa-check' : step.icon}`}></i>
              </div>
              <span className="step-label">{step.label}</span>
            </div>
            {index < steps.length - 1 && (
              <div className={`step-connector ${index < currentStepIndex ? 'completed' : ''}`} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Step Content */}
      <div className="step-content">
        {/* Step 1: Upload */}
        {currentStep === UploadStep.UPLOAD && (
          <div className="upload-step">
            <div
              className={`file-upload-dropzone ${isDragging ? 'dragging' : ''} ${
                isLoading ? 'uploading' : ''
              } ${disabled ? 'disabled' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={handleClick}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileSelect}
                className="file-input"
                disabled={isDisabled}
              />

              {isLoading ? (
                <div className="upload-progress-section">
                  <DotsSpinner size="md" />
                  <p className="upload-status-text">Analyzing file...</p>
                  <div className="upload-progress-bar">
                    <div
                      className="upload-progress-fill"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="upload-progress-text">{uploadProgress}%</p>
                </div>
              ) : (
                <>
                  <div className="upload-icon-wrapper">
                    <i className="fas fa-cloud-upload-alt upload-icon"></i>
                  </div>
                  <p className="upload-title">Drag and drop file here</p>
                  <p className="upload-subtitle">or click to select file</p>
                  <div className="file-types-badges">
                    <span className="file-badge csv"><i className="fas fa-file-csv"></i> CSV</span>
                    <span className="file-badge excel"><i className="fas fa-file-excel"></i> XLSX</span>
                    <span className="file-badge excel"><i className="fas fa-file-excel"></i> XLS</span>
                  </div>
                </>
              )}
            </div>

            {(fileError || error) && (
              <div className="upload-error">
                <i className="fas fa-exclamation-triangle error-icon"></i>
                <span>{fileError || error}</span>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Preview */}
        {currentStep === UploadStep.PREVIEW && (
          <div className="preview-step">
            {file && (
              <div className="file-info-banner">
                <i className={`fas ${getFileIcon(file.name)} file-icon`}></i>
                <div className="file-details">
                  <span className="file-name">{file.name}</span>
                  <span className="file-size">{formatFileSize(file.size)}</span>
                </div>
                <i className="fas fa-check-circle file-check"></i>
              </div>
            )}

            <div className="preview-section">
              <h3 className="section-title"><i className="fas fa-table"></i> Data Preview</h3>
              <div className="preview-info">
                <span className="info-badge">
                  {headers.length} columns detected
                </span>
                <span className="info-badge">
                  {sampleData.length} sample rows
                </span>
              </div>

              <div className="preview-table-container">
                <table className="preview-table">
                  <thead>
                    <tr>
                      {headers.map((header) => (
                        <th key={header}>{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sampleData.slice(0, 5).map((row, idx) => (
                      <tr key={idx}>
                        {headers.map((header) => (
                          <td key={header}>
                            {row[header] !== null && row[header] !== undefined
                              ? String(row[header])
                              : ''}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="step-actions">
              <button className="btn-secondary" onClick={handleBack}>
                <i className="fas fa-arrow-left"></i> Back
              </button>
              <button className="btn-primary" onClick={handleNext}>
                Configure Schema <i className="fas fa-arrow-right"></i>
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Configure */}
        {currentStep === UploadStep.CONFIGURE && (
          <div className="configure-step">
            {file && (
              <div className="file-info-banner compact">
                <i className={`fas ${getFileIcon(file.name)} file-icon`}></i>
                <span className="file-name">{file.name}</span>
              </div>
            )}

            <div className={`configure-layout ${remainingLayout === 'horizontal' ? 'layout-horizontal-remaining' : ''}`}>
              <div className="configure-left">
                <SchemaConfigurator
                  columns={configuredSchema}
                  sampleData={sampleData}
                  onChange={handleSchemaChange}
                />
              </div>
              <div className="configure-right">
                <SchemaMatchSelector
                  matchingSchemas={matchingSchemas}
                  suggestedSchema={configuredSchema}
                  onSelect={handleImportSelect}
                  defaultDatasetName={file?.name.replace(/\.[^/.]+$/, '') || ''}
                  remainingLayout={remainingLayout}
                />
              </div>
            </div>

            <div className="step-actions">
              <button className="btn-secondary" onClick={handleBack}>
                <i className="fas fa-arrow-left"></i> Back to Preview
              </button>
            </div>

            {error && (
              <div className="upload-error">
                <i className="fas fa-exclamation-triangle error-icon"></i>
                <span>{error}</span>
              </div>
            )}
          </div>
        )}

        {/* Step 4: Import */}
        {currentStep === UploadStep.IMPORT && (
          <div className="import-step">
            {importCompleted || (importProgress?.status === UploadStatus.COMPLETED && importProgress?.sessionId === currentSessionId) ? (
              <div className="import-result-card success">
                <div className="result-header">
                  <div className="result-icon">
                    <i className="fas fa-check"></i>
                  </div>
                  <div className="result-title">
                    <h3>Import Successful</h3>
                    <p className="result-subtitle">Your data has been imported successfully</p>
                  </div>
                </div>
                <div className="result-stats">
                  <div className="stat-item">
                    <span className="stat-value">{importProgress?.totalRows?.toLocaleString() ?? 0}</span>
                    <span className="stat-label">Rows Imported</span>
                  </div>
                  <div className="stat-divider"></div>
                  <div className="stat-item">
                    <span className="stat-value success-text">Complete</span>
                    <span className="stat-label">Status</span>
                  </div>
                </div>
                <div className="result-actions">
                  <button className="btn-primary" onClick={handleReset}>
                    <i className="fas fa-plus"></i> Import Another File
                  </button>
                </div>
              </div>
            ) : importProgress?.status === UploadStatus.FAILED && importProgress?.sessionId === currentSessionId ? (
              <div className="import-result-card error">
                <div className="result-header">
                  <div className="result-icon">
                    <i className="fas fa-times"></i>
                  </div>
                  <div className="result-title">
                    <h3>Import Failed</h3>
                    <p className="result-subtitle">{importProgress?.errorMessage || error || 'An unexpected error occurred'}</p>
                  </div>
                </div>
                <div className="result-actions">
                  <button className="btn-secondary" onClick={handleBack}>
                    <i className="fas fa-arrow-left"></i> Back to Configure
                  </button>
                </div>
              </div>
            ) : (
              <div className="import-progress">
                <DotsSpinner size="lg" />
                <h3>Importing data...</h3>
                <p>Please wait while your data is being processed.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default DynamicFileUpload;
