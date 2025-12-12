/**
 * Schema Types cho Frontend
 * @description Types và interfaces cho Dynamic Schema Admin frontend components
 * Requirements: 2.1, 3.4
 */

/**
 * ColumnType enum - Các kiểu dữ liệu được hỗ trợ
 * Requirements: 2.2
 */
export enum ColumnType {
  STRING = 'string',
  TEXT = 'text',
  NUMBER = 'number',
  INTEGER = 'integer',
  EMAIL = 'email',
  DATE = 'date',
  DATETIME = 'datetime',
  BOOLEAN = 'boolean',
}

/**
 * ValidationRule type - Các validation rules được hỗ trợ
 * Requirements: 2.3
 */
export type ValidationRule =
  | 'email'
  | 'positive'
  | 'url'
  | 'phone'
  | `min:${number}`
  | `max:${number}`;

/**
 * ColumnDefinition interface - Định nghĩa cấu trúc một column
 * Requirements: 2.1, 2.2, 2.3
 */
export interface ColumnDefinition {
  /** Tên column */
  name: string;
  /** Kiểu dữ liệu */
  type: ColumnType;
  /** Column có bắt buộc không (NOT NULL) */
  required: boolean;
  /** Validation rule (optional) */
  validation?: ValidationRule;
  /** Có tạo index cho column không */
  indexed: boolean;
  /** Giá trị mặc định (optional) */
  defaultValue?: unknown;
}

/**
 * Dataset info trong schema match
 * Requirements: 3.4
 */
export interface DatasetInfo {
  id: string;
  name: string;
  rowCount: number;
  createdAt: string;
}

/**
 * Schema match result
 * Requirements: 3.4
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
 * Import mode options
 */
export type ImportMode = 'append' | 'new_dataset' | 'new_schema';

/**
 * Import options khi tạo dataset
 * Requirements: 3.4, 3.5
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
 * Preview response khi upload file
 */
export interface PreviewResponse {
  headers: string[];
  sampleData: Record<string, unknown>[];
  suggestedSchema: ColumnDefinition[];
  matchingSchemas: SchemaMatch[];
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
 * DataSchema entity representation
 */
export interface DataSchema {
  id: string;
  name: string;
  description?: string;
  columns: ColumnDefinition[];
  isTemplate: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Dataset entity representation
 */
export interface Dataset {
  id: string;
  name: string;
  description?: string;
  schema: DataSchema;
  schemaId: string;
  tableName: string;
  rowCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Column type display labels
 */
export const COLUMN_TYPE_LABELS: Record<ColumnType, string> = {
  [ColumnType.STRING]: 'String (255)',
  [ColumnType.TEXT]: 'Text (Long)',
  [ColumnType.NUMBER]: 'Number (Decimal)',
  [ColumnType.INTEGER]: 'Integer',
  [ColumnType.EMAIL]: 'Email',
  [ColumnType.DATE]: 'Date',
  [ColumnType.DATETIME]: 'DateTime',
  [ColumnType.BOOLEAN]: 'Boolean',
};

/**
 * Validation rule display labels
 */
export const VALIDATION_RULE_LABELS: Record<string, string> = {
  email: 'Email Format',
  positive: 'Positive Number',
  url: 'URL Format',
  phone: 'Phone Format',
};

/**
 * Available validation rules per column type
 */
export const VALIDATION_RULES_BY_TYPE: Record<ColumnType, string[]> = {
  [ColumnType.STRING]: ['min', 'max', 'url', 'phone'],
  [ColumnType.TEXT]: ['min', 'max'],
  [ColumnType.NUMBER]: ['min', 'max', 'positive'],
  [ColumnType.INTEGER]: ['min', 'max', 'positive'],
  [ColumnType.EMAIL]: ['email'],
  [ColumnType.DATE]: [],
  [ColumnType.DATETIME]: [],
  [ColumnType.BOOLEAN]: [],
};
