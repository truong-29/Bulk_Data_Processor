import { SystemMetrics as SystemMetricsType } from '../types';
import './SystemMetrics.css';

interface ScalingThresholds {
  cpuHighThreshold: number;
  cpuLowThreshold: number;
  memoryHighThreshold: number;
  memoryLowThreshold: number;
}

interface SystemMetricsProps {
  metrics: SystemMetricsType | null;
  error?: string | null;
  thresholds?: ScalingThresholds | null;
}

// Default thresholds nếu không có từ API
const DEFAULT_THRESHOLDS: ScalingThresholds = {
  cpuHighThreshold: 80,
  cpuLowThreshold: 40,
  memoryHighThreshold: 80,
  memoryLowThreshold: 50,
};

function SystemMetrics({ metrics, error, thresholds }: SystemMetricsProps) {
  const config = thresholds || DEFAULT_THRESHOLDS;

  if (error) {
    return (
      <div className="system-metrics system-metrics-error">
        <span className="metrics-icon"><i className="fas fa-exclamation-triangle"></i></span>
        <span>{error}</span>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="system-metrics system-metrics-loading">
        <span className="metrics-icon"><i className="fas fa-chart-bar"></i></span>
        <span>Loading metrics...</span>
      </div>
    );
  }

  const getCpuStatusClass = (usage: number) => {
    if (usage >= config.cpuHighThreshold) return 'critical';
    if (usage >= config.cpuLowThreshold) return 'warning';
    return 'normal';
  };

  const getMemoryStatusClass = (usage: number) => {
    if (usage >= config.memoryHighThreshold) return 'critical';
    if (usage >= config.memoryLowThreshold) return 'warning';
    return 'normal';
  };

  const formatMemory = (bytes: number) => {
    const gb = bytes / (1024 * 1024 * 1024);
    return gb.toFixed(1);
  };

  return (
    <div className="system-metrics">
      <div className="metric-card">
        <div className="metric-header">
          <span className="metric-icon"><i className="fas fa-microchip"></i></span>
          <span className="metric-label">CPU Usage</span>
        </div>
        <div className="metric-value-container">
          <span className={`metric-value ${getCpuStatusClass(metrics.cpuUsage)}`}>
            {metrics.cpuUsage.toFixed(1)}%
          </span>
          <div className="metric-bar">
            <div
              className={`metric-bar-fill ${getCpuStatusClass(metrics.cpuUsage)}`}
              style={{ width: `${Math.min(metrics.cpuUsage, 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="metric-card">
        <div className="metric-header">
          <span className="metric-icon"><i className="fas fa-memory"></i></span>
          <span className="metric-label">Memory Usage</span>
        </div>
        <div className="metric-value-container">
          <span className={`metric-value ${getMemoryStatusClass(metrics.memoryUsage)}`}>
            {metrics.memoryUsage.toFixed(1)}%
          </span>
          <div className="metric-bar">
            <div
              className={`metric-bar-fill ${getMemoryStatusClass(metrics.memoryUsage)}`}
              style={{ width: `${Math.min(metrics.memoryUsage, 100)}%` }}
            />
          </div>
          <span className="metric-detail">
            {formatMemory(metrics.memoryUsed)}GB / {formatMemory(metrics.memoryTotal)}GB
          </span>
        </div>
      </div>
    </div>
  );
}

export default SystemMetrics;
