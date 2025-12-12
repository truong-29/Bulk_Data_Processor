import { useState, useEffect, useRef } from 'react';
import { ProgressData, UploadStatus } from '../types';
import './ProgressBar.css';

interface ProgressBarProps {
  progress: ProgressData;
  isStale?: boolean;
  animationDuration?: number;
}

const DEFAULT_ANIMATION_DURATION = 300;

function formatTime(seconds: number): string {
  if (seconds < 0 || !isFinite(seconds)) return '--:--';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

function formatSpeed(rowsPerSecond: number): string {
  if (rowsPerSecond >= 1000) {
    return `${(rowsPerSecond / 1000).toFixed(1)}k rows/s`;
  }
  return `${Math.round(rowsPerSecond)} rows/s`;
}

function ProgressBar({
  progress,
  isStale = false,
  animationDuration = DEFAULT_ANIMATION_DURATION,
}: ProgressBarProps) {
  const { percentage, processedRows, totalRows, status, startTime } = progress;
  const [elapsedTime, setElapsedTime] = useState(0);
  const [finalElapsedTime, setFinalElapsedTime] = useState<number | null>(null);
  const speedHistoryRef = useRef<number[]>([]);
  const lastUpdateRef = useRef<{ time: number; rows: number }>({
    time: Date.now(),
    rows: 0,
  });

  const displayStatus =
    status === UploadStatus.COMPLETED && percentage < 100
      ? UploadStatus.PROCESSING
      : status;

  const isCompleted = displayStatus === UploadStatus.COMPLETED && percentage >= 100;
  const isFailed = displayStatus === UploadStatus.FAILED;
  const isProcessing = displayStatus === UploadStatus.PROCESSING;
  const isPending = displayStatus === UploadStatus.PENDING;
  const hasStarted = startTime && startTime > 0;

  // Calculate elapsed time
  useEffect(() => {
    if (!startTime) {
      setElapsedTime(0);
      setFinalElapsedTime(null);
      return;
    }

    // When completed or failed, freeze the elapsed time
    if (status === UploadStatus.COMPLETED || status === UploadStatus.FAILED) {
      if (finalElapsedTime === null) {
        const finalTime = Math.floor((Date.now() - startTime) / 1000);
        setFinalElapsedTime(finalTime);
        setElapsedTime(finalTime);
      }
      return;
    }

    // Reset final time when starting new import
    setFinalElapsedTime(null);
    setElapsedTime(Math.floor((Date.now() - startTime) / 1000));

    const timer = setInterval(() => {
      setElapsedTime(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    return () => clearInterval(timer);
  }, [status, startTime, finalElapsedTime]);

  // Calculate speed
  useEffect(() => {
    // Don't calculate speed when completed
    if (status === UploadStatus.COMPLETED || status === UploadStatus.FAILED) {
      return;
    }

    const now = Date.now();
    const timeDiff = (now - lastUpdateRef.current.time) / 1000;
    const rowsDiff = processedRows - lastUpdateRef.current.rows;

    if (timeDiff > 0 && rowsDiff > 0) {
      const currentSpeed = rowsDiff / timeDiff;
      speedHistoryRef.current.push(currentSpeed);
      if (speedHistoryRef.current.length > 5) {
        speedHistoryRef.current.shift();
      }
    }

    lastUpdateRef.current = { time: now, rows: processedRows };
  }, [processedRows, status]);

  // Reset speed history when starting new import
  useEffect(() => {
    if (status === UploadStatus.PENDING) {
      speedHistoryRef.current = [];
      lastUpdateRef.current = { time: Date.now(), rows: 0 };
    }
  }, [status]);

  // Calculate display values
  const displayElapsed = finalElapsedTime !== null ? finalElapsedTime : elapsedTime;
  
  // Calculate average speed - use total rows / total time when completed
  let displaySpeed: number;
  if (isCompleted && displayElapsed > 0 && totalRows > 0) {
    // When completed, show actual average speed
    displaySpeed = totalRows / displayElapsed;
  } else if (speedHistoryRef.current.length > 0) {
    displaySpeed = speedHistoryRef.current.reduce((a, b) => a + b, 0) / speedHistoryRef.current.length;
  } else {
    displaySpeed = 0;
  }

  const remainingRows = totalRows - processedRows;
  const eta = displaySpeed > 0 ? remainingRows / displaySpeed : 0;

  const getStatusClass = () => {
    switch (displayStatus) {
      case UploadStatus.COMPLETED:
        return 'completed';
      case UploadStatus.FAILED:
        return 'failed';
      case UploadStatus.PROCESSING:
        return 'processing';
      default:
        return 'pending';
    }
  };

  const getProgressBarClasses = () => {
    const classes = ['progress-bar-fill', getStatusClass()];
    if (isCompleted) {
      classes.push('completion-animation');
    }
    return classes.join(' ');
  };

  return (
    <div className="progress-container">
      <div className="progress-bar-section">
        <div className="progress-bar-wrapper">
          <div
            className={getProgressBarClasses()}
            style={{
              width: `${percentage}%`,
              transitionDuration: `${animationDuration}ms`,
            }}
          />
        </div>
        <span className="progress-percentage-label">
          {hasStarted ? `${percentage.toFixed(1)}%` : '0%'}
        </span>
      </div>

      <div className="progress-stats">
        <div className="pb-stat">
          <div className="pb-stat-header">
            <i className="fas fa-tasks pb-stat-icon"></i>
            <span className="pb-stat-label">PROCESSED</span>
          </div>
          <span className="pb-stat-value">
            {totalRows > 0
              ? `${processedRows.toLocaleString()} / ${totalRows.toLocaleString()}`
              : hasStarted
                ? 'Calculating...'
                : '-- / --'}
          </span>
        </div>

        <div className="pb-stat">
          <div className="pb-stat-header">
            <i className="fas fa-stopwatch pb-stat-icon"></i>
            <span className="pb-stat-label">{isCompleted ? 'TOTAL TIME' : 'ELAPSED'}</span>
          </div>
          <span className="pb-stat-value">
            {hasStarted ? formatTime(displayElapsed) : '--:--'}
          </span>
        </div>

        <div className="pb-stat">
          <div className="pb-stat-header">
            <i className="fas fa-hourglass-half pb-stat-icon"></i>
            <span className="pb-stat-label">ETA</span>
          </div>
          <span className="pb-stat-value">
            {isCompleted ? 'Done!' : isFailed || isPending || !hasStarted ? '--:--' : formatTime(eta)}
          </span>
        </div>

        <div className="pb-stat">
          <div className="pb-stat-header">
            <i className="fas fa-bolt pb-stat-icon"></i>
            <span className="pb-stat-label">{isCompleted ? 'AVG SPEED' : 'SPEED'}</span>
          </div>
          <span className="pb-stat-value">
            {displaySpeed > 0 && hasStarted && !isPending ? formatSpeed(displaySpeed) : '--'}
          </span>
        </div>
      </div>

      {isStale && isProcessing && (
        <div className="stale-indicator">
          <span className="stale-dot"></span>
          <span>Syncing...</span>
        </div>
      )}
    </div>
  );
}

export default ProgressBar;
