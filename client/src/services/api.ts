/**
 * API Service Layer
 * @description Centralized API calls for schema, dataset, and data operations
 * Requirements: All API (9.1-9.6, 10.1-10.6)
 */

import {
  DataSchema,
  Dataset,
  ColumnDefinition,
  ImportOptions,
  PreviewResponse,
  PaginatedResult,
  QueryOptions,
  FilterValue,
} from '../types/schema.types';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * Custom error class for API errors
 */
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Generic fetch wrapper with error handling
 */
async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const defaultHeaders: HeadersInit = {
    'Content-Type': 'application/json',
  };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch {
      errorData = { message: response.statusText };
    }
    throw new ApiError(
      errorData.message || `HTTP error ${response.status}`,
      response.status,
      errorData
    );
  }

  // Handle empty responses
  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return response.json();
  }
  
  return {} as T;
}

/**
 * Build query string from QueryOptions
 */
function buildQueryString(options: QueryOptions): string {
  const params = new URLSearchParams();

  if (options.page) params.append('page', options.page.toString());
  if (options.limit) params.append('limit', options.limit.toString());
  if (options.sort) params.append('sort', options.sort);
  if (options.order) params.append('order', options.order);
  if (options.search) params.append('search', options.search);

  if (options.filters) {
    Object.entries(options.filters).forEach(([key, value]) => {
      if (typeof value === 'object' && value !== null) {
        Object.entries(value as Record<string, unknown>).forEach(([subKey, subValue]) => {
          if (subValue !== undefined && subValue !== '') {
            params.append(`filter[${key}][${subKey}]`, String(subValue));
          }
        });
      } else if (value !== undefined && value !== '') {
        params.append(`filter[${key}]`, String(value));
      }
    });
  }

  const queryString = params.toString();
  return queryString ? `?${queryString}` : '';
}

// ============================================================================
// Schema API
// Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
// ============================================================================

export interface CreateSchemaDto {
  name: string;
  description?: string;
  columns: ColumnDefinition[];
  isTemplate?: boolean;
}

export interface UpdateSchemaDto {
  name?: string;
  description?: string;
  columns?: ColumnDefinition[];
  isTemplate?: boolean;
}

export const schemaApi = {
  /**
   * Create a new schema
   * POST /schemas
   * Requirements: 9.1
   */
  create: (data: CreateSchemaDto): Promise<DataSchema> => {
    return fetchApi<DataSchema>('/schemas', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /**
   * Get all schemas with pagination
   * GET /schemas
   * Requirements: 9.2
   */
  findAll: (options: QueryOptions = {}): Promise<PaginatedResult<DataSchema>> => {
    return fetchApi<PaginatedResult<DataSchema>>(`/schemas${buildQueryString(options)}`);
  },

  /**
   * Get schema by ID
   * GET /schemas/:id
   * Requirements: 9.3
   */
  findOne: (id: string): Promise<DataSchema> => {
    return fetchApi<DataSchema>(`/schemas/${id}`);
  },

  /**
   * Update schema
   * PUT /schemas/:id
   * Requirements: 9.4
   */
  update: (id: string, data: UpdateSchemaDto): Promise<DataSchema> => {
    return fetchApi<DataSchema>(`/schemas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  /**
   * Delete schema
   * DELETE /schemas/:id
   * Requirements: 9.5, 9.6
   */
  delete: (id: string): Promise<void> => {
    return fetchApi<void>(`/schemas/${id}`, {
      method: 'DELETE',
    });
  },

  /**
   * Check if schema name already exists
   * GET /schemas/check-name?name=xxx
   */
  checkNameExists: (name: string): Promise<{ exists: boolean }> => {
    return fetchApi<{ exists: boolean }>(`/schemas/check-name?name=${encodeURIComponent(name)}`);
  },
};

// ============================================================================
// Dataset API
// Requirements: 10.1, 10.2, 10.3
// ============================================================================

export const datasetApi = {
  /**
   * Preview file and get schema suggestions
   * POST /datasets/preview
   * Requirements: 10.1
   */
  preview: async (file: File): Promise<PreviewResponse> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/datasets/preview`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new ApiError(
        errorData.message || `HTTP error ${response.status}`,
        response.status,
        errorData
      );
    }

    return response.json();
  },

  /**
   * Create dataset with import (async with WebSocket progress)
   * POST /datasets
   * Requirements: 10.2
   * Returns sessionId for WebSocket progress tracking
   */
  create: async (file: File, options: ImportOptions): Promise<{ sessionId: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('options', JSON.stringify(options));

    const response = await fetch(`${API_BASE_URL}/datasets`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new ApiError(
        errorData.message || `HTTP error ${response.status}`,
        response.status,
        errorData
      );
    }

    // Backend returns { sessionId, message }
    const result = await response.json();
    return { sessionId: result.sessionId };
  },

  /**
   * Append data to existing dataset (async with WebSocket progress)
   * POST /datasets/:id/append
   * Requirements: 10.3
   * Returns sessionId for WebSocket progress tracking
   */
  append: async (datasetId: string, file: File): Promise<{ sessionId: string }> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_BASE_URL}/datasets/${datasetId}/append`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new ApiError(
        errorData.message || `HTTP error ${response.status}`,
        response.status,
        errorData
      );
    }

    // Backend returns { sessionId, message }
    const result = await response.json();
    return { sessionId: result.sessionId };
  },

  /**
   * Get all datasets with pagination
   * GET /datasets
   */
  findAll: (options: QueryOptions = {}): Promise<PaginatedResult<Dataset>> => {
    return fetchApi<PaginatedResult<Dataset>>(`/datasets${buildQueryString(options)}`);
  },

  /**
   * Get dataset by ID
   * GET /datasets/:id
   */
  findOne: (id: string): Promise<Dataset> => {
    return fetchApi<Dataset>(`/datasets/${id}`);
  },

  /**
   * Delete dataset
   * DELETE /datasets/:id
   */
  delete: (id: string): Promise<void> => {
    return fetchApi<void>(`/datasets/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Data API (Dataset Data Operations)
// Requirements: 10.4, 10.5, 10.6
// ============================================================================

export interface DataRow {
  id: string;
  [key: string]: unknown;
}

export const dataApi = {
  /**
   * Get data from dataset with pagination, sorting, filtering
   * GET /datasets/:id/data
   * Requirements: 10.4
   */
  findAll: (
    datasetId: string,
    options: QueryOptions = {}
  ): Promise<PaginatedResult<DataRow>> => {
    return fetchApi<PaginatedResult<DataRow>>(
      `/datasets/${datasetId}/data${buildQueryString(options)}`
    );
  },

  /**
   * Get single row by ID
   * GET /datasets/:id/data/:rowId
   */
  findOne: (datasetId: string, rowId: string): Promise<DataRow> => {
    return fetchApi<DataRow>(`/datasets/${datasetId}/data/${rowId}`);
  },

  /**
   * Update row
   * PUT /datasets/:id/data/:rowId
   * Requirements: 10.5
   */
  update: (
    datasetId: string,
    rowId: string,
    data: Record<string, unknown>
  ): Promise<DataRow> => {
    return fetchApi<DataRow>(`/datasets/${datasetId}/data/${rowId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  /**
   * Delete rows (bulk delete)
   * DELETE /datasets/:id/data
   * Requirements: 10.6
   */
  deleteMany: (datasetId: string, ids: string[]): Promise<{ deleted: number }> => {
    return fetchApi<{ deleted: number }>(`/datasets/${datasetId}/data`, {
      method: 'DELETE',
      body: JSON.stringify({ ids }),
    });
  },

  /**
   * Delete single row
   * DELETE /datasets/:id/data/:rowId
   */
  delete: (datasetId: string, rowId: string): Promise<void> => {
    return fetchApi<void>(`/datasets/${datasetId}/data/${rowId}`, {
      method: 'DELETE',
    });
  },
};

// ============================================================================
// Export API
// Requirements: 6.4, 8.6
// ============================================================================

export interface ExportOptions {
  format: 'csv' | 'xlsx';
  filters?: Record<string, FilterValue>;
  search?: string;
}

export const exportApi = {
  /**
   * Export dataset data
   * GET /datasets/:id/export
   * Requirements: 6.4, 8.6
   */
  exportData: async (
    datasetId: string,
    options: ExportOptions
  ): Promise<Blob> => {
    const params = new URLSearchParams();
    params.append('format', options.format);

    if (options.search) {
      params.append('search', options.search);
    }

    if (options.filters) {
      Object.entries(options.filters).forEach(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          Object.entries(value as Record<string, unknown>).forEach(([subKey, subValue]) => {
            if (subValue !== undefined && subValue !== '') {
              params.append(`filter[${key}][${subKey}]`, String(subValue));
            }
          });
        } else if (value !== undefined && value !== '') {
          params.append(`filter[${key}]`, String(value));
        }
      });
    }

    const response = await fetch(
      `${API_BASE_URL}/datasets/${datasetId}/export?${params}`
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      throw new ApiError(
        errorData.message || `HTTP error ${response.status}`,
        response.status,
        errorData
      );
    }

    return response.blob();
  },

  /**
   * Download exported file
   */
  downloadFile: (blob: Blob, filename: string): void => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },
};

// ============================================================================
// System API (Auto-Scaling)
// ============================================================================

export interface ScalingState {
  workerConcurrency: number;
  batchSize: number;
  dbPoolSize: number;
  throttleIntervalMs: number;
}

export interface AutoScalingConfig {
  cpuHighThreshold: number;
  cpuLowThreshold: number;
  memoryHighThreshold: number;
  memoryLowThreshold: number;
  minWorkerConcurrency: number;
  maxWorkerConcurrency: number;
  minBatchSize: number;
  maxBatchSize: number;
}

export interface SystemMetricsData {
  cpuUsage: number;
  memoryUsage: number;
  memoryTotal: number;
  memoryUsed: number;
}

export interface AutoScalingInfo {
  enabled: boolean;
  currentState: ScalingState;
  config: AutoScalingConfig;
  metricsHistory: SystemMetricsData[];
}

export const systemApi = {
  /**
   * Get system metrics
   * GET /system/metrics
   */
  getMetrics: (): Promise<SystemMetricsData> => {
    return fetchApi<SystemMetricsData>('/system/metrics');
  },

  /**
   * Get auto-scaling info
   * GET /system/auto-scaling
   */
  getAutoScaling: (): Promise<AutoScalingInfo> => {
    return fetchApi<AutoScalingInfo>('/system/auto-scaling');
  },

  /**
   * Get current scaling state
   * GET /system/auto-scaling/state
   */
  getScalingState: (): Promise<ScalingState> => {
    return fetchApi<ScalingState>('/system/auto-scaling/state');
  },

  /**
   * Toggle auto-scaling
   * POST /system/auto-scaling/toggle
   */
  toggleAutoScaling: (enabled: boolean): Promise<{ success: boolean; enabled: boolean }> => {
    return fetchApi<{ success: boolean; enabled: boolean }>('/system/auto-scaling/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    });
  },

  /**
   * Update auto-scaling config
   * PATCH /system/auto-scaling/config
   */
  updateConfig: (config: Partial<AutoScalingConfig>): Promise<{ success: boolean; config: AutoScalingConfig }> => {
    return fetchApi<{ success: boolean; config: AutoScalingConfig }>('/system/auto-scaling/config', {
      method: 'PATCH',
      body: JSON.stringify(config),
    });
  },

  /**
   * Force scale up/down
   * POST /system/auto-scaling/force
   */
  forceScale: (action: 'up' | 'down'): Promise<{ success: boolean; action: string; newState: ScalingState }> => {
    return fetchApi<{ success: boolean; action: string; newState: ScalingState }>('/system/auto-scaling/force', {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  /**
   * Check if can accept new job
   * GET /system/auto-scaling/can-accept
   */
  canAcceptNewJob: (): Promise<{ accept: boolean; reason?: string }> => {
    return fetchApi<{ accept: boolean; reason?: string }>('/system/auto-scaling/can-accept');
  },

  /**
   * Trigger scaling check
   * POST /system/auto-scaling/check
   */
  triggerCheck: (): Promise<{ success: boolean; decision: unknown }> => {
    return fetchApi<{ success: boolean; decision: unknown }>('/system/auto-scaling/check', {
      method: 'POST',
    });
  },
};

// ============================================================================
// Combined API export
// ============================================================================

export const api = {
  schema: schemaApi,
  dataset: datasetApi,
  data: dataApi,
  export: exportApi,
  system: systemApi,
};

export default api;
