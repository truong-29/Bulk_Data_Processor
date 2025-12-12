/**
 * Column Definition Types
 * @description Types và enums cho dynamic schema column definitions
 * Requirements: 2.2, 2.3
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
 * Requirements: 2.2, 2.3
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
 * PostgreSQL type mapping cho mỗi ColumnType
 * Requirements: 4.2
 */
export const POSTGRES_TYPE_MAP: Record<ColumnType, string> = {
  [ColumnType.STRING]: 'VARCHAR(255)',
  [ColumnType.TEXT]: 'TEXT',
  [ColumnType.NUMBER]: 'DECIMAL(15,2)',
  [ColumnType.INTEGER]: 'INTEGER',
  [ColumnType.EMAIL]: 'VARCHAR(255)',
  [ColumnType.DATE]: 'DATE',
  [ColumnType.DATETIME]: 'TIMESTAMP',
  [ColumnType.BOOLEAN]: 'BOOLEAN',
};
