import { useState, useEffect, useCallback } from 'react';
import { SystemMetrics } from '../types';

const API_URL = 'http://localhost:3000';

export interface ScalingThresholds {
  cpuHighThreshold: number;
  cpuLowThreshold: number;
  memoryHighThreshold: number;
  memoryLowThreshold: number;
}

export function useSystemMetrics(enabled: boolean = true, interval: number = 2000) {
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [thresholds, setThresholds] = useState<ScalingThresholds | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/system/metrics`);
      if (!response.ok) {
        throw new Error('Failed to fetch metrics');
      }
      const data = await response.json();
      setMetrics(data);
      setError(null);
    } catch (err) {
      setError('Unable to fetch system metrics');
    }
  }, []);

  const fetchThresholds = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/system/auto-scaling`);
      if (!response.ok) {
        return; // Không báo lỗi nếu auto-scaling không available
      }
      const data = await response.json();
      if (data.config) {
        setThresholds({
          cpuHighThreshold: data.config.cpuHighThreshold,
          cpuLowThreshold: data.config.cpuLowThreshold,
          memoryHighThreshold: data.config.memoryHighThreshold,
          memoryLowThreshold: data.config.memoryLowThreshold,
        });
      }
    } catch {
      // Ignore - sử dụng default thresholds
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    fetchMetrics();
    fetchThresholds();
    const metricsTimer = setInterval(fetchMetrics, interval);
    const thresholdsTimer = setInterval(fetchThresholds, interval * 5); // Ít fetch hơn

    return () => {
      clearInterval(metricsTimer);
      clearInterval(thresholdsTimer);
    };
  }, [enabled, interval, fetchMetrics, fetchThresholds]);

  return { metrics, thresholds, error };
}
