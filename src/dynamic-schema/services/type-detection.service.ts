import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as csvParser from 'csv-parser';
import * as XLSX from 'xlsx';
import { ColumnDefinition, ColumnType } from '../types';

/**
 * File parsing result interface
 */
export interface FileParseResult {
  headers: string[];
  sampleData: unknown[][];
  suggestedSchema: ColumnDefinition[];
  totalRows?: number;
}

/**
 * TypeDetectionService
 * @description Service để auto-detect data types từ sample values
 * Requirements: 1.1, 1.2, 1.3, 1.5
 */
@Injectable()
export class TypeDetectionService {
  private readonly logger = new Logger(TypeDetectionService.name);
  private readonly MAX_SAMPLE_ROWS = 10;
  /**
   * Detect column types từ sample data
   * @param sampleData - Mảng 2D chứa sample rows
   * @param headers - Tên các columns
   * @returns Array of ColumnDefinition với detected types
   */
  detectColumnTypes(
    sampleData: unknown[][],
    headers: string[],
  ): ColumnDefinition[] {
    return headers.map((header, index) => {
      const columnValues = sampleData.map((row) => row[index]);
      const detectedType = this.inferType(columnValues);

      return {
        name: header,
        type: detectedType,
        required: false,
        indexed: false,
        validation: this.suggestValidation(detectedType, columnValues),
      };
    });
  }

  /**
   * Infer type từ array of values
   * @param values - Array các giá trị sample
   * @returns ColumnType được detect
   * Requirements: 1.2
   */
  inferType(values: unknown[]): ColumnType {
    // Filter out null/undefined/empty values
    const nonEmptyValues = values.filter(
      (v) => v !== null && v !== undefined && v !== '',
    );

    if (nonEmptyValues.length === 0) {
      return ColumnType.STRING; // Default to string if no values
    }

    // Check each type in order of specificity
    if (this.allMatchBoolean(nonEmptyValues)) {
      return ColumnType.BOOLEAN;
    }

    if (this.allMatchInteger(nonEmptyValues)) {
      return ColumnType.INTEGER;
    }

    if (this.allMatchNumber(nonEmptyValues)) {
      return ColumnType.NUMBER;
    }

    if (this.allMatchEmail(nonEmptyValues)) {
      return ColumnType.EMAIL;
    }

    if (this.allMatchDatetime(nonEmptyValues)) {
      return ColumnType.DATETIME;
    }

    if (this.allMatchDate(nonEmptyValues)) {
      return ColumnType.DATE;
    }

    // Check if values are long text (> 255 chars)
    if (this.hasLongText(nonEmptyValues)) {
      return ColumnType.TEXT;
    }

    return ColumnType.STRING;
  }

  /**
   * Calculate confidence score cho detected type
   * @param values - Array các giá trị
   * @param detectedType - Type đã detect
   * @returns Confidence score từ 0 đến 1
   */
  calculateConfidence(values: unknown[], detectedType: ColumnType): number {
    const nonEmptyValues = values.filter(
      (v) => v !== null && v !== undefined && v !== '',
    );

    if (nonEmptyValues.length === 0) {
      return 0;
    }

    let matchCount = 0;
    for (const value of nonEmptyValues) {
      if (this.valueMatchesType(value, detectedType)) {
        matchCount++;
      }
    }

    return matchCount / nonEmptyValues.length;
  }

  /**
   * Check if a single value matches a type
   */
  private valueMatchesType(value: unknown, type: ColumnType): boolean {
    switch (type) {
      case ColumnType.BOOLEAN:
        return this.isBoolean(value);
      case ColumnType.INTEGER:
        return this.isInteger(value);
      case ColumnType.NUMBER:
        return this.isNumber(value);
      case ColumnType.EMAIL:
        return this.isEmail(value);
      case ColumnType.DATETIME:
        return this.isDatetime(value);
      case ColumnType.DATE:
        return this.isDate(value);
      case ColumnType.TEXT:
        return typeof value === 'string' && value.length > 255;
      case ColumnType.STRING:
      default:
        return typeof value === 'string';
    }
  }

  /**
   * Suggest validation rule based on type and values
   */
  private suggestValidation(
    type: ColumnType,
    _values: unknown[],
  ): ColumnDefinition['validation'] {
    switch (type) {
      case ColumnType.EMAIL:
        return 'email';
      default:
        return undefined;
    }
  }

  // Type checking helpers
  private allMatchBoolean(values: unknown[]): boolean {
    return values.every((v) => this.isBoolean(v));
  }

  private allMatchInteger(values: unknown[]): boolean {
    return values.every((v) => this.isInteger(v));
  }

  private allMatchNumber(values: unknown[]): boolean {
    return values.every((v) => this.isNumber(v));
  }

  private allMatchEmail(values: unknown[]): boolean {
    return values.every((v) => this.isEmail(v));
  }

  private allMatchDate(values: unknown[]): boolean {
    return values.every((v) => this.isDate(v));
  }

  private allMatchDatetime(values: unknown[]): boolean {
    return values.every((v) => this.isDatetime(v));
  }

  private hasLongText(values: unknown[]): boolean {
    return values.some((v) => typeof v === 'string' && v.length > 255);
  }

  // Individual type checkers
  private isBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return true;
    if (typeof value === 'string') {
      const lower = value.toLowerCase().trim();
      return ['true', 'false', '1', '0', 'yes', 'no'].includes(lower);
    }
    if (typeof value === 'number') {
      return value === 0 || value === 1;
    }
    return false;
  }

  private isInteger(value: unknown): boolean {
    if (typeof value === 'number') {
      return Number.isInteger(value);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return false;
      const num = Number(trimmed);
      return !isNaN(num) && Number.isInteger(num) && trimmed === String(num);
    }
    return false;
  }

  private isNumber(value: unknown): boolean {
    if (typeof value === 'number') {
      return !isNaN(value) && isFinite(value);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return false;
      const num = Number(trimmed);
      return !isNaN(num) && isFinite(num);
    }
    return false;
  }

  private isEmail(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    // Simple email regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value.trim());
  }

  private isDate(value: unknown): boolean {
    if (value instanceof Date) {
      return !isNaN(value.getTime());
    }
    if (typeof value !== 'string') return false;

    const trimmed = value.trim();
    // Check common date formats: YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY
    const datePatterns = [
      /^\d{4}-\d{2}-\d{2}$/, // YYYY-MM-DD
      /^\d{2}\/\d{2}\/\d{4}$/, // DD/MM/YYYY or MM/DD/YYYY
      /^\d{2}-\d{2}-\d{4}$/, // DD-MM-YYYY or MM-DD-YYYY
    ];

    if (!datePatterns.some((p) => p.test(trimmed))) {
      return false;
    }

    const date = new Date(trimmed);
    return !isNaN(date.getTime());
  }

  private isDatetime(value: unknown): boolean {
    if (value instanceof Date) {
      return !isNaN(value.getTime());
    }
    if (typeof value !== 'string') return false;

    const trimmed = value.trim();
    // Check if it has time component
    const hasTime = /\d{2}:\d{2}/.test(trimmed);
    if (!hasTime) return false;

    const date = new Date(trimmed);
    return !isNaN(date.getTime());
  }

  /**
   * Parse file and extract headers, sample data, and suggested schema
   * @param filePath - Path to the file
   * @returns FileParseResult with headers, sample data, and suggested schema
   * Requirements: 1.1, 1.3
   */
  async parseFile(filePath: string): Promise<FileParseResult> {
    const ext = path.extname(filePath).toLowerCase();

    if (ext === '.csv') {
      return this.parseCsvFile(filePath);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.parseExcelFile(filePath);
    } else {
      throw new Error(`Unsupported file type: ${ext}`);
    }
  }

  /**
   * Parse CSV file
   * Requirements: 1.1, 1.3, 1.5
   */
  private async parseCsvFile(filePath: string): Promise<FileParseResult> {
    return new Promise((resolve, reject) => {
      const sampleData: unknown[][] = [];
      let headers: string[] = [];
      let rowCount = 0;
      let totalRows = 0;

      const readStream = fs.createReadStream(filePath, { encoding: 'utf8' });
      const csvStream = readStream.pipe(csvParser());

      csvStream.on('headers', (parsedHeaders: string[]) => {
        headers = parsedHeaders;
        this.logger.debug(`CSV headers: ${headers.join(', ')}`);
      });

      csvStream.on('data', (data: Record<string, unknown>) => {
        totalRows++;
        if (rowCount < this.MAX_SAMPLE_ROWS) {
          // Convert object to array in header order
          const row = headers.map((h) => data[h]);
          sampleData.push(row);
          rowCount++;
        }
      });

      csvStream.on('end', () => {
        const suggestedSchema = this.detectColumnTypes(sampleData, headers);
        this.logger.log(
          `CSV parsed: ${headers.length} columns, ${totalRows} total rows`,
        );
        resolve({
          headers,
          sampleData,
          suggestedSchema,
          totalRows,
        });
      });

      csvStream.on('error', (error: Error) => {
        this.logger.error(`CSV parsing error: ${error.message}`);
        reject(new Error(`Invalid or corrupted CSV file: ${error.message}`));
      });

      readStream.on('error', (error: Error) => {
        this.logger.error(`File read error: ${error.message}`);
        reject(new Error(`Cannot read file: ${error.message}`));
      });
    });
  }

  /**
   * Parse Excel file
   * Requirements: 1.1, 1.3, 1.5
   */
  private parseExcelFile(filePath: string): FileParseResult {
    try {
      this.logger.debug(`Parsing Excel file: ${filePath}`);

      // Read Excel file with UTF-8 support
      const workbook = XLSX.readFile(filePath, {
        type: 'file',
        cellDates: true,
        codepage: 65001, // UTF-8
      });

      // Get first sheet
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new Error('Excel file has no sheets');
      }

      const worksheet = workbook.Sheets[sheetName];

      // Get range to determine headers and data
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
      const totalRows = range.e.r; // Total data rows (excluding header)

      // Extract headers from first row
      const headers: string[] = [];
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: range.s.r, c: col });
        const cell = worksheet[cellAddress];
        headers.push(cell ? String(cell.v) : `Column${col + 1}`);
      }

      // Extract sample data (max 10 rows)
      const sampleData: unknown[][] = [];
      const maxRows = Math.min(range.e.r, this.MAX_SAMPLE_ROWS);

      for (let row = range.s.r + 1; row <= range.s.r + maxRows; row++) {
        const rowData: unknown[] = [];
        for (let col = range.s.c; col <= range.e.c; col++) {
          const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
          const cell = worksheet[cellAddress];
          rowData.push(cell ? cell.v : null);
        }
        sampleData.push(rowData);
      }

      const suggestedSchema = this.detectColumnTypes(sampleData, headers);

      this.logger.log(
        `Excel parsed: ${headers.length} columns, ${totalRows} total rows`,
      );

      return {
        headers,
        sampleData,
        suggestedSchema,
        totalRows,
      };
    } catch (error) {
      this.logger.error(`Excel parsing error: ${(error as Error).message}`);
      throw new Error(
        `Invalid or corrupted Excel file: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Parse file from buffer (for uploaded files)
   * @param buffer - File buffer
   * @param filename - Original filename (to determine type)
   * @returns FileParseResult
   * Requirements: 1.1, 1.3, 1.5
   */
  async parseBuffer(buffer: Buffer, filename: string): Promise<FileParseResult> {
    const ext = path.extname(filename).toLowerCase();

    if (ext === '.csv') {
      return this.parseCsvBuffer(buffer);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.parseExcelBuffer(buffer);
    } else {
      throw new Error(`Unsupported file type: ${ext}`);
    }
  }

  /**
   * Parse CSV from buffer
   */
  private async parseCsvBuffer(buffer: Buffer): Promise<FileParseResult> {
    const content = buffer.toString('utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim());

    if (lines.length === 0) {
      throw new Error('CSV file is empty');
    }

    // Parse headers
    const headers = this.parseCsvLine(lines[0]);

    // Parse sample data (max 10 rows)
    const sampleData: unknown[][] = [];
    const maxRows = Math.min(lines.length - 1, this.MAX_SAMPLE_ROWS);

    for (let i = 1; i <= maxRows; i++) {
      const row = this.parseCsvLine(lines[i]);
      sampleData.push(row);
    }

    const suggestedSchema = this.detectColumnTypes(sampleData, headers);

    return {
      headers,
      sampleData,
      suggestedSchema,
      totalRows: lines.length - 1,
    };
  }

  /**
   * Parse Excel from buffer
   */
  private parseExcelBuffer(buffer: Buffer): FileParseResult {
    const workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      codepage: 65001,
    });

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('Excel file has no sheets');
    }

    const worksheet = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
    const totalRows = range.e.r;

    // Extract headers
    const headers: string[] = [];
    for (let col = range.s.c; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: range.s.r, c: col });
      const cell = worksheet[cellAddress];
      headers.push(cell ? String(cell.v) : `Column${col + 1}`);
    }

    // Extract sample data
    const sampleData: unknown[][] = [];
    const maxRows = Math.min(range.e.r, this.MAX_SAMPLE_ROWS);

    for (let row = range.s.r + 1; row <= range.s.r + maxRows; row++) {
      const rowData: unknown[] = [];
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
        const cell = worksheet[cellAddress];
        rowData.push(cell ? cell.v : null);
      }
      sampleData.push(rowData);
    }

    const suggestedSchema = this.detectColumnTypes(sampleData, headers);

    return {
      headers,
      sampleData,
      suggestedSchema,
      totalRows,
    };
  }

  /**
   * Parse a single CSV line handling quoted fields
   */
  private parseCsvLine(line: string): string[] {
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

    return fields;
  }

  /**
   * Parse entire file from buffer (all rows, not just sample)
   * @param buffer - File buffer
   * @param filename - Original filename (to determine type)
   * @returns Full parse result with all data rows
   * Requirements: 1.1, 1.3
   */
  async parseBufferFull(
    buffer: Buffer,
    filename: string,
  ): Promise<{ headers: string[]; data: unknown[][] }> {
    const ext = path.extname(filename).toLowerCase();

    if (ext === '.csv') {
      return this.parseCsvBufferFull(buffer);
    } else if (ext === '.xlsx' || ext === '.xls') {
      return this.parseExcelBufferFull(buffer);
    } else {
      throw new Error(`Unsupported file type: ${ext}`);
    }
  }

  /**
   * Parse entire CSV from buffer
   */
  private async parseCsvBufferFull(
    buffer: Buffer,
  ): Promise<{ headers: string[]; data: unknown[][] }> {
    const content = buffer.toString('utf8');
    const lines = content.split(/\r?\n/).filter((line) => line.trim());

    if (lines.length === 0) {
      throw new Error('CSV file is empty');
    }

    // Parse headers
    const headers = this.parseCsvLine(lines[0]);

    // Parse all data rows
    const data: unknown[][] = [];
    for (let i = 1; i < lines.length; i++) {
      const row = this.parseCsvLine(lines[i]);
      data.push(row);
    }

    return { headers, data };
  }

  /**
   * Parse entire Excel from buffer
   */
  private parseExcelBufferFull(
    buffer: Buffer,
  ): { headers: string[]; data: unknown[][] } {
    const workbook = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      codepage: 65001,
    });

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error('Excel file has no sheets');
    }

    const worksheet = workbook.Sheets[sheetName];
    const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');

    // Extract headers
    const headers: string[] = [];
    for (let col = range.s.c; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: range.s.r, c: col });
      const cell = worksheet[cellAddress];
      headers.push(cell ? String(cell.v) : `Column${col + 1}`);
    }

    // Extract all data rows
    const data: unknown[][] = [];
    for (let row = range.s.r + 1; row <= range.e.r; row++) {
      const rowData: unknown[] = [];
      for (let col = range.s.c; col <= range.e.c; col++) {
        const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
        const cell = worksheet[cellAddress];
        rowData.push(cell ? cell.v : null);
      }
      data.push(rowData);
    }

    return { headers, data };
  }
}
