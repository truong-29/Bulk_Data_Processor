/**
 * WebSocket Types
 * @description Type definitions for WebSocket progress data
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */

import { UploadStatus } from '../entities/upload-status.enum';

export interface ProgressData {
  sessionId: string;
  percentage: number;
  processedRows: number;
  totalRows: number;
  status: UploadStatus | string;
  currentBatch?: number;
  totalBatches?: number;
  datasetId?: string;
  errorMessage?: string;
}

export interface SessionJoinPayload {
  sessionId: string;
}

export interface ClientInfo {
  clientId: string;
  sessionId: string;
  connectedAt: Date;
}
