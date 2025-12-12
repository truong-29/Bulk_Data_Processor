export interface ProgressData {
  sessionId: string;
  percentage: number;
  processedRows: number;
  totalRows: number;
  status: UploadStatus;
  currentBatch?: number;
  totalBatches?: number;
  errors?: ImportError[];
  startTime?: number;
  speed?: number; // rows per second
  datasetId?: string;
  errorMessage?: string;
}

export enum UploadStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface ImportError {
  id: string;
  rowNumber: number;
  errorMessage: string;
  rawData: Record<string, unknown>;
}

export interface UploadResponse {
  sessionId: string;
  filename: string;
  status: UploadStatus;
  message: string;
}

export interface SystemMetrics {
  cpuUsage: number;
  memoryUsage: number;
  memoryTotal: number;
  memoryUsed: number;
}
