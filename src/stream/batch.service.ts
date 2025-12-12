import { Injectable, Logger } from '@nestjs/common';
import { ProductRecord } from './stream-processor.service';

export interface BatchInfo {
  batchNumber: number;
  records: ProductRecord[];
  totalBatches: number;
}

export interface BatchResult {
  batches: BatchInfo[];
  totalRecords: number;
  totalBatches: number;
}

@Injectable()
export class BatchService {
  private readonly logger = new Logger(BatchService.name);
  private readonly defaultBatchSize = 500;

  /**
   * Groups records into batches of specified size
   * @param records Array of records to batch
   * @param batchSize Size of each batch (default: 500)
   * @returns BatchResult with all batches and metadata
   */
  createBatches(
    records: ProductRecord[],
    batchSize: number = this.defaultBatchSize,
  ): BatchResult {
    if (batchSize <= 0) {
      throw new Error('Batch size must be a positive number');
    }

    if (!records || records.length === 0) {
      return {
        batches: [],
        totalRecords: 0,
        totalBatches: 0,
      };
    }

    const batches: BatchInfo[] = [];
    const totalBatches = Math.ceil(records.length / batchSize);

    for (let i = 0; i < records.length; i += batchSize) {
      const batchRecords = records.slice(i, i + batchSize);
      const batchNumber = Math.floor(i / batchSize) + 1;

      batches.push({
        batchNumber,
        records: batchRecords,
        totalBatches,
      });
    }

    this.logger.debug(
      `Created ${totalBatches} batches from ${records.length} records`,
    );

    return {
      batches,
      totalRecords: records.length,
      totalBatches,
    };
  }

  /**
   * Calculate expected number of batches for a given record count
   */
  calculateBatchCount(recordCount: number, batchSize: number = this.defaultBatchSize): number {
    if (recordCount <= 0) return 0;
    if (batchSize <= 0) throw new Error('Batch size must be a positive number');
    return Math.ceil(recordCount / batchSize);
  }

  /**
   * Get the default batch size
   */
  getDefaultBatchSize(): number {
    return this.defaultBatchSize;
  }
}
