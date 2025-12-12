/**
 * Queue Types
 * @description Type definitions for queue job data
 * Requirements: 2.2
 */

export interface ProductRecord {
  rowNumber: number;
  name: string;
  email: string;
  price: string | number;
  category?: string;
  [key: string]: any;
}

export interface BatchJobData {
  sessionId: string;
  batchNumber: number;
  totalBatches: number;
  records: ProductRecord[];
  totalRows?: number; // Total rows in the file for optimized progress tracking
}

export interface BatchResult {
  sessionId: string;
  batchNumber: number;
  processedCount: number;
  successCount: number;
  errorCount: number;
}

export interface JobStatus {
  id: string;
  state: string;
  progress: number;
  attemptsMade: number;
  failedReason?: string;
}
