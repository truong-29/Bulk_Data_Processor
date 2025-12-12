import { useState, useEffect, useCallback } from 'react';
import { useWebSocket } from '../hooks/useWebSocket';
import { ProgressData, UploadStatus, ImportError } from '../types';
import ProgressBar from './ProgressBar';
import ErrorTable from './ErrorTable';
import './ImportProgress.css';

/**
 * ImportProgress Component Props
 */
interface ImportProgressProps {
  /** Session ID để track progress */
  sessionId: string;
  /** Dataset name đang import */
  datasetName?: string;
  /** Callback khi import hoàn thành */
  onComplete?: (data: ProgressData) => void;
  /** Callback khi import thất bại */
  onError?: (data: ProgressData) => void;
  /** Cho phép cancel import */
  allowCancel?: boolean;
  /** Callback khi user cancel */
  onCancel?: () => void;
}

const initialProgress: ProgressData = {
  sessionId: '',
  percentage: 0,
  processedRows: 0,
  totalRows: 0,
  status: UploadStatus.PENDING,
};

/**
 * ImportProgress Component
 * Hiển thị progress với WebSocket updates
 * Requirements: 5.4
 */
function ImportProgress({
  sessionId,
  datasetName,
  onComplete,
  onError,
  allowCancel = false,
  onCancel,
}: ImportProgressProps) {
  const [progress, setProgress] = useState<ProgressData>({
    ...initialProgress,
    sessionId,
  });
  const [errors, setErrors] = useState<ImportError[]>([]);
  const [isStale, setIsStale] = useState(false);
  const [lastUpdateTime, setLastUpdateTime] = useState<number>(Date.now());

  // Handle progress updates from WebSocket
  const handleProgress = useCallback((data: ProgressData) => {
    setProgress(data);
    setLastUpdateTime(Date.now());
    setIsStale(false);

    // Collect errors
    if (data.errors && data.errors.length > 0) {
      setErrors((prev) => {
        const existingIds = new Set(prev.map((e) => e.id));
        const newErrors = data.errors!.filter((e) => !existingIds.has(e.id));
        return [...prev, ...newErrors];
      });
    }
  }, []);

  // Handle completion
  const handleComplete = useCallback(
    (data: ProgressData) => {
      setProgress(data);
      setLastUpdateTime(Date.now());
      setIsStale(false);

      if (data.status === UploadStatus.COMPLETED) {
        onComplete?.(data);
      } else if (data.status === UploadStatus.FAILED) {
        onError?.(data);
      }
    },
    [onComplete, onError]
  );

  // Connect to WebSocket
  useWebSocket(sessionId, {
    onProgress: handleProgress,
    onComplete: handleComplete,
  });

  // Check for stale connection
  useEffect(() => {
    if (progress.status === UploadStatus.PROCESSING) {
      const staleTimer = setInterval(() => {
        const timeSinceUpdate = Date.now() - lastUpdateTime;
        if (timeSinceUpdate > 5000) {
          setIsStale(true);
        }
      }, 1000);

      return () => clearInterval(staleTimer);
    }
  }, [progress.status, lastUpdateTime]);

  // Reset errors when sessionId changes
  useEffect(() => {
    setErrors([]);
    setProgress({ ...initialProgress, sessionId });
  }, [sessionId]);

  const getStatusIcon = () => {
    switch (progress.status) {
      case UploadStatus.COMPLETED:
        return <i className="fas fa-check-circle"></i>;
      case UploadStatus.FAILED:
        return <i className="fas fa-times-circle"></i>;
      case UploadStatus.PROCESSING:
        return <i className="fas fa-cog fa-spin"></i>;
      default:
        return <i className="fas fa-hourglass-half"></i>;
    }
  };

  const getStatusText = () => {
    switch (progress.status) {
      case UploadStatus.COMPLETED:
        return 'Import completed successfully!';
      case UploadStatus.FAILED:
        return 'Import failed';
      case UploadStatus.PROCESSING:
        return 'Importing data...';
      default:
        return 'Preparing import...';
    }
  };

  const getStatusClass = () => {
    switch (progress.status) {
      case UploadStatus.COMPLETED:
        return 'status-completed';
      case UploadStatus.FAILED:
        return 'status-failed';
      case UploadStatus.PROCESSING:
        return 'status-processing';
      default:
        return 'status-pending';
    }
  };

  const isCompleted = progress.status === UploadStatus.COMPLETED;
  const isFailed = progress.status === UploadStatus.FAILED;
  const isProcessing = progress.status === UploadStatus.PROCESSING;

  return (
    <div className="import-progress-container">
      {/* Header */}
      <div className={`import-progress-header ${getStatusClass()}`}>
        <div className="header-content">
          <span className="status-icon">{getStatusIcon()}</span>
          <div className="header-info">
            <h3 className="import-title">
              {datasetName ? `Importing: ${datasetName}` : 'Data Import'}
            </h3>
            <p className="import-status">{getStatusText()}</p>
          </div>
        </div>

        {allowCancel && isProcessing && (
          <button className="cancel-button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className="progress-section">
        <ProgressBar progress={progress} isStale={isStale} />
      </div>

      {/* Batch Info */}
      {progress.currentBatch && progress.totalBatches && (
        <div className="batch-info">
          <span className="batch-icon"><i className="fas fa-box"></i></span>
          <span className="batch-text">
            Batch {progress.currentBatch} of {progress.totalBatches}
          </span>
        </div>
      )}

      {/* Summary on completion */}
      {isCompleted && (
        <div className="completion-summary">
          <div className="summary-item success">
            <span className="summary-icon"><i className="fas fa-check"></i></span>
            <span className="summary-label">Rows Imported</span>
            <span className="summary-value">
              {progress.processedRows.toLocaleString()}
            </span>
          </div>
          {errors.length > 0 && (
            <div className="summary-item warning">
              <span className="summary-icon"><i className="fas fa-exclamation-triangle"></i></span>
              <span className="summary-label">Errors</span>
              <span className="summary-value">{errors.length}</span>
            </div>
          )}
        </div>
      )}

      {/* Error Summary on failure */}
      {isFailed && (
        <div className="failure-summary">
          <div className="failure-icon"><i className="fas fa-times-circle"></i></div>
          <div className="failure-content">
            <h4>Import Failed</h4>
            <p>
              {errors.length > 0
                ? `${errors.length} error(s) occurred during import.`
                : 'An unexpected error occurred.'}
            </p>
          </div>
        </div>
      )}

      {/* Error Table */}
      {errors.length > 0 && (
        <div className="errors-section">
          <div className="errors-header">
            <h4 className="errors-title">
              <span className="errors-icon"><i className="fas fa-exclamation-triangle"></i></span>
              Import Errors ({errors.length})
            </h4>
          </div>
          <ErrorTable errors={errors} pageSize={10} />
        </div>
      )}
    </div>
  );
}

export default ImportProgress;
