import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as csvParser from 'csv-parser';
import * as XLSX from 'xlsx';
import { EventEmitter } from 'events';

export interface ProductRecord {
  rowNumber: number;
  name: string;
  email: string;
  price: string | number;
  category: string;
  [key: string]: any;
}

export interface StreamConfig {
  batchSize: number;
  highWaterMark: number;
}

export interface StreamProcessorEvents {
  batch: (records: ProductRecord[], batchNumber: number) => void;
  complete: (totalRows: number, totalBatches: number) => void;
  error: (error: Error) => void;
}

@Injectable()
export class StreamProcessorService extends EventEmitter {
  private readonly logger = new Logger(StreamProcessorService.name);
  private readStream: fs.ReadStream | null = null;
  private isPaused = false;
  private config: StreamConfig = {
    batchSize: 100,
    highWaterMark: 64 * 1024,
  };

  constructor() {
    super();
  }

  setConfig(config: Partial<StreamConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): StreamConfig {
    return { ...this.config };
  }

  async processFile(filePath: string, sessionId: string): Promise<void> {
    const ext = path.extname(filePath).toLowerCase();
    
    if (ext === '.csv') {
      return this.processCsvFile(filePath, sessionId);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.processExcelFile(filePath, sessionId);
    } else {
      throw new Error(`Unsupported file type: ${ext}`);
    }
  }

  private async processCsvFile(filePath: string, sessionId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const records: ProductRecord[] = [];
      let rowNumber = 0;
      let batchNumber = 0;
      let totalRows = 0;

      this.readStream = fs.createReadStream(filePath, {
        highWaterMark: this.config.highWaterMark,
      });

      const csvStream = this.readStream.pipe(csvParser());

      csvStream.on('data', (data: Record<string, any>) => {
        rowNumber++;
        totalRows++;

        const record: ProductRecord = {
          rowNumber,
          name: data.name || '',
          email: data.email || '',
          price: data.price || '',
          category: data.category || '',
          ...data,
        };

        records.push(record);

        if (records.length >= this.config.batchSize) {
          batchNumber++;
          const batch = records.splice(0, this.config.batchSize);
          this.emit('batch', batch, batchNumber, sessionId);
        }
      });

      csvStream.on('end', () => {
        if (records.length > 0) {
          batchNumber++;
          this.emit('batch', [...records], batchNumber, sessionId);
        }

        this.emit('complete', totalRows, batchNumber, sessionId);
        this.logger.log(
          `CSV file processing complete: ${totalRows} rows, ${batchNumber} batches`,
        );
        resolve();
      });

      csvStream.on('error', (error: Error) => {
        this.logger.error(`CSV stream error: ${error.message}`);
        this.emit('error', error);
        reject(error);
      });

      this.readStream.on('error', (error: Error) => {
        this.logger.error(`Read stream error: ${error.message}`);
        this.emit('error', error);
        reject(error);
      });
    });
  }

  private async processExcelFile(filePath: string, sessionId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.logger.log(`Processing Excel file: ${filePath}`);
        
        // Read Excel file
        const workbook = XLSX.readFile(filePath, {
          type: 'file',
          cellDates: true,
        });

        // Get first sheet
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) {
          throw new Error('Excel file has no sheets');
        }

        const worksheet = workbook.Sheets[sheetName];
        
        // Convert to JSON with header row
        const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
          defval: '',
          raw: false,
        });

        const totalRows = jsonData.length;
        let batchNumber = 0;
        const records: ProductRecord[] = [];

        this.logger.log(`Excel file has ${totalRows} rows`);

        // Process rows in batches
        for (let i = 0; i < jsonData.length; i++) {
          const data = jsonData[i];
          const rowNumber = i + 1;

          const record: ProductRecord = {
            rowNumber,
            name: String(data.name || data.Name || ''),
            email: String(data.email || data.Email || ''),
            price: data.price || data.Price || '',
            category: String(data.category || data.Category || ''),
            ...data,
          };

          records.push(record);

          if (records.length >= this.config.batchSize) {
            batchNumber++;
            const batch = records.splice(0, this.config.batchSize);
            this.emit('batch', batch, batchNumber, sessionId);
          }
        }

        // Emit remaining records
        if (records.length > 0) {
          batchNumber++;
          this.emit('batch', [...records], batchNumber, sessionId);
        }

        this.emit('complete', totalRows, batchNumber, sessionId);
        this.logger.log(
          `Excel file processing complete: ${totalRows} rows, ${batchNumber} batches`,
        );
        resolve();
      } catch (error) {
        this.logger.error(`Excel processing error: ${(error as Error).message}`);
        this.emit('error', error as Error);
        reject(error);
      }
    });
  }

  pauseStream(): void {
    if (this.readStream && !this.isPaused) {
      this.readStream.pause();
      this.isPaused = true;
      this.logger.debug('Stream paused');
    }
  }

  resumeStream(): void {
    if (this.readStream && this.isPaused) {
      this.readStream.resume();
      this.isPaused = false;
      this.logger.debug('Stream resumed');
    }
  }

  isStreamPaused(): boolean {
    return this.isPaused;
  }

  destroy(): void {
    if (this.readStream) {
      this.readStream.destroy();
      this.readStream = null;
      this.isPaused = false;
    }
  }
}

/**
 * Utility function to convert a record to CSV line
 */
export function recordToCsvLine(record: Omit<ProductRecord, 'rowNumber'>): string {
  const escapeCsvField = (value: any): string => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [
    escapeCsvField(record.name),
    escapeCsvField(record.email),
    escapeCsvField(record.price),
    escapeCsvField(record.category),
  ].join(',');
}

/**
 * Utility function to create CSV content from records
 */
export function recordsToCsv(records: Omit<ProductRecord, 'rowNumber'>[]): string {
  const header = 'name,email,price,category';
  const lines = records.map(recordToCsvLine);
  return [header, ...lines].join('\n');
}

/**
 * Parse a single CSV line to record (for round-trip testing)
 */
export function parseCsvLine(
  line: string,
  rowNumber: number,
): ProductRecord | null {
  if (!line.trim()) return null;

  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        fields.push(current);
        current = '';
      } else {
        current += char;
      }
    }
  }
  fields.push(current);

  return {
    rowNumber,
    name: fields[0] || '',
    email: fields[1] || '',
    price: fields[2] || '',
    category: fields[3] || '',
  };
}
