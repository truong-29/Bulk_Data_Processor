import { ColumnDefinition } from '../types/column-definition.types';

/**
 * DTOs cho Dynamic Schema Admin API
 * Requirements: 9.1, 10.1, 10.2
 */

/**
 * DTO để tạo schema mới
 * Requirements: 9.1
 */
export interface CreateSchemaDto {
  name: string;
  description?: string;
  columns: ColumnDefinition[];
  isTemplate?: boolean;
}

/**
 * DTO để update schema
 * Requirements: 9.4
 */
export interface UpdateSchemaDto {
  name?: string;
  description?: string;
  columns?: ColumnDefinition[];
  isTemplate?: boolean;
}

/**
 * Filter value types cho query
 */
export type FilterValue =
  | string
  | number
  | boolean
  | { min?: number | string; max?: number | string }
  | { from?: string; to?: string };

/**
 * Query options cho pagination, sorting, filtering
 * Requirements: 7.1, 7.2, 7.3, 7.4
 */
export interface QueryOptions {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'ASC' | 'DESC';
  filters?: Record<string, FilterValue>;
  search?: string;
}

/**
 * Paginated result wrapper
 */
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Dataset info trong schema match
 */
export interface DatasetInfo {
  id: string;
  name: string;
  rowCount: number;
  createdAt: Date;
}

/**
 * Schema match result
 * Requirements: 3.1, 3.2, 3.3, 3.4
 */
export interface SchemaMatch {
  schemaId: string;
  schemaName: string;
  matchType: 'exact' | 'partial';
  matchPercentage: number;
  matchedColumns: string[];
  missingColumns: string[];
  extraColumns: string[];
  datasets: DatasetInfo[];
}

/**
 * Preview response khi upload file
 * Requirements: 10.1
 */
export interface PreviewResponse {
  headers: string[];
  sampleData: Record<string, unknown>[];
  suggestedSchema: ColumnDefinition[];
  matchingSchemas: SchemaMatch[];
}

/**
 * Import mode options
 */
export type ImportMode = 'append' | 'new_dataset' | 'new_schema';

/**
 * Import options khi tạo dataset
 * Requirements: 10.2
 */
export interface ImportOptions {
  mode: ImportMode;
  targetDatasetId?: string;
  existingSchemaId?: string;
  datasetName: string;
  schemaName?: string;
  columns?: ColumnDefinition[];
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'ASC' | 'DESC';
}

/**
 * Schema detection result
 */
export interface SchemaDetectionResult {
  headers: string[];
  sampleData: Record<string, unknown>[];
  suggestedColumns: ColumnDefinition[];
  confidence: Record<string, number>;
}

/**
 * Validation result cho single field
 */
export interface FieldValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validation result cho single row
 */
export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

/**
 * Batch validation result
 */
export interface BatchValidationResult {
  validRows: Record<string, unknown>[];
  invalidRows: Array<{
    rowIndex: number;
    row: Record<string, unknown>;
    errors: Record<string, string>;
  }>;
  totalValid: number;
  totalInvalid: number;
}

/**
 * Table info
 */
export interface TableInfo {
  tableName: string;
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
    hasIndex: boolean;
  }>;
  rowCount: number;
}
