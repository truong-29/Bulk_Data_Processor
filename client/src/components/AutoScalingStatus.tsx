import { useState, useEffect, useCallback } from 'react';
import { systemApi, AutoScalingInfo } from '../services/api';
import './AutoScalingStatus.css';

function AutoScalingStatus() {
  const [info, setInfo] = useState<AutoScalingInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInfo = useCallback(async () => {
    try {
      const data = await systemApi.getAutoScaling();
      setInfo(data);
      setError(null);
    } catch (err) {
      setError('Không thể tải thông tin auto-scaling');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInfo();
    const interval = setInterval(fetchInfo, 5000);
    return () => clearInterval(interval);
  }, [fetchInfo]);

  const toggleAutoScaling = async () => {
    if (!info) return;
    try {
      await systemApi.toggleAutoScaling(!info.enabled);
      fetchInfo();
    } catch (err) {
      setError('Không thể thay đổi trạng thái');
    }
  };

  const forceScale = async (action: 'up' | 'down') => {
    try {
      await systemApi.forceScale(action);
      fetchInfo();
    } catch (err) {
      setError('Không thể thực hiện scale');
    }
  };

  if (loading) {
    return <div className="auto-scaling-status loading">Đang tải...</div>;
  }

  if (error || !info) {
    return <div className="auto-scaling-status error">{error || 'Lỗi'}</div>;
  }

  const { currentState, config } = info;
  const workerPercent = ((currentState.workerConcurrency - config.minWorkerConcurrency) / 
    (config.maxWorkerConcurrency - config.minWorkerConcurrency)) * 100;

  return (
    <div className="auto-scaling-status">
      <div className="scaling-header">
        <h3>
          <i className="fas fa-sliders-h"></i> Auto-Scaling
        </h3>
        <button 
          className={`toggle-btn ${info.enabled ? 'enabled' : 'disabled'}`}
          onClick={toggleAutoScaling}
        >
          {info.enabled ? 'Bật' : 'Tắt'}
        </button>
      </div>

      <div className="scaling-metrics">
        <div className="scaling-metric">
          <span className="metric-label">Workers</span>
          <div className="metric-bar-container">
            <div 
              className="metric-bar-fill"
              style={{ width: `${Math.max(10, workerPercent)}%` }}
            />
            <span className="metric-value">
              {currentState.workerConcurrency} / {config.maxWorkerConcurrency}
            </span>
          </div>
        </div>

        <div className="scaling-metric">
          <span className="metric-label">Batch Size</span>
          <span className="metric-value">{currentState.batchSize}</span>
        </div>

        <div className="scaling-metric">
          <span className="metric-label">DB Pool</span>
          <span className="metric-value">{currentState.dbPoolSize}</span>
        </div>

        <div className="scaling-metric">
          <span className="metric-label">Throttle</span>
          <span className="metric-value">{currentState.throttleIntervalMs}ms</span>
        </div>
      </div>

      <div className="scaling-thresholds">
        <span className="threshold-info">
          <i className="fas fa-exclamation-triangle"></i>
          Giảm tải khi CPU &gt; {config.cpuHighThreshold}% hoặc RAM &gt; {config.memoryHighThreshold}%
        </span>
      </div>

      {info.enabled && (
        <div className="scaling-actions">
          <button 
            className="scale-btn scale-down"
            onClick={() => forceScale('down')}
            title="Giảm tải thủ công"
          >
            <i className="fas fa-minus"></i> Giảm
          </button>
          <button 
            className="scale-btn scale-up"
            onClick={() => forceScale('up')}
            title="Tăng tải thủ công"
          >
            <i className="fas fa-plus"></i> Tăng
          </button>
        </div>
      )}
    </div>
  );
}

export default AutoScalingStatus;
