/**
 * Enum representing the status of an upload session
 * @description Tracks the lifecycle of a file upload processing
 */
export enum UploadStatus {
  /** Initial status when file upload begins */
  PENDING = 'PENDING',
  /** Status when batches are being processed */
  PROCESSING = 'PROCESSING',
  /** Status when all batches complete successfully */
  COMPLETED = 'COMPLETED',
  /** Status when all batches fail */
  FAILED = 'FAILED',
}
