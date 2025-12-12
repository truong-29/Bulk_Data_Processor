/**
 * Upload Types
 * @description Type definitions for upload module
 * Requirements: 1.1, 1.5
 */

import { UploadStatus } from '../entities/upload-status.enum';

export interface UploadSessionResponse {
  sessionId: string;
  filename: string;
  status: UploadStatus;
  message: string;
}

export interface SessionStatusResponse {
  id: string;
  filename: string;
  totalRows: number;
  processedRows: number;
  status: UploadStatus;
  percentage: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionErrorsResponse {
  sessionId: string;
  errors: Array<{
    id: string;
    rowNumber: number;
    errorMessage: string;
    rawData: Record<string, any> | null;
    createdAt: Date;
  }>;
  totalErrors: number;
}
