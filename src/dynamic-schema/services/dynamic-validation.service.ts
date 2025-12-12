import { Injectable } from '@nestjs/common';
import { ColumnDefinition, ColumnType, ValidationRule } from '../types';

/**
 * Field validation result
 */
export interface FieldValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Row validation result
 */
export interface ValidationResult {
  isValid: boolean;
  errors: RowValidationError[];
}

/**
 * Row validation error detail
 */
export interface RowValidationError {
  column: string;
  message: string;
  value: unknown;
}

/**
 * Batch validation result
 */
export interface BatchValidationResult {
  validRows: unknown[][];
  invalidRows: { rowIndex: number; row: unknown[]; errors: RowValidationError[] }[];
  totalValid: number;
  totalInvalid: number;
}

/**
 * DynamicValidationService
 * @description Service để validate data theo dynamic schema definitions
 * Requirements: 2.3, 2.4, 5.1
 */
@Injectable()
export class DynamicValidationService {
  private readonly emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  private readonly urlRegex = /^https?:\/\/[^\s]+$/;
  private readonly phoneRegex = /^[\d\s\-+()]{7,20}$/;

  /**
   * Validate a single value against a column definition
   * @param value - Value to validate
   * @param column - Column definition with type and validation rules
   * @returns FieldValidationResult
   * Requirements: 2.3, 2.4
   */
  validateValue(value: unknown, column: ColumnDefinition): FieldValidationResult {
    // Check required constraint
    if (column.required) {
      if (value === null || value === undefined || value === '') {
        return {
          isValid: false,
          error: `${column.name} is required`,
        };
      }
    }

    // If value is empty and not required, it's valid
    if (value === null || value === undefined || value === '') {
      return { isValid: true };
    }

    // Validate type
    const typeValidation = this.validateType(value, column.type);
    if (!typeValidation.isValid) {
      return typeValidation;
    }

    // Validate custom validation rule if present
    if (column.validation) {
      const ruleValidation = this.validateRule(value, column.validation, column.name);
      if (!ruleValidation.isValid) {
        return ruleValidation;
      }
    }

    return { isValid: true };
  }

  /**
   * Validate value against column type
   */
  private validateType(value: unknown, type: ColumnType): FieldValidationResult {
    switch (type) {
      case ColumnType.STRING:
      case ColumnType.TEXT:
        if (typeof value !== 'string' && typeof value !== 'number') {
          return { isValid: false, error: `Value must be a string` };
        }
        return { isValid: true };

      case ColumnType.NUMBER:
        if (!this.isValidNumber(value)) {
          return { isValid: false, error: `Value must be a valid number` };
        }
        return { isValid: true };

      case ColumnType.INTEGER:
        if (!this.isValidInteger(value)) {
          return { isValid: false, error: `Value must be a valid integer` };
        }
        return { isValid: true };

      case ColumnType.EMAIL:
        if (typeof value !== 'string' || !this.emailRegex.test(value)) {
          return { isValid: false, error: `Value must be a valid email` };
        }
        return { isValid: true };

      case ColumnType.DATE:
        if (!this.isValidDate(value)) {
          return { isValid: false, error: `Value must be a valid date` };
        }
        return { isValid: true };

      case ColumnType.DATETIME:
        if (!this.isValidDatetime(value)) {
          return { isValid: false, error: `Value must be a valid datetime` };
        }
        return { isValid: true };

      case ColumnType.BOOLEAN:
        if (!this.isValidBoolean(value)) {
          return { isValid: false, error: `Value must be a valid boolean` };
        }
        return { isValid: true };

      default:
        return { isValid: true };
    }
  }

  /**
   * Validate value against validation rule
   * Requirements: 2.3
   */
  private validateRule(
    value: unknown,
    rule: ValidationRule,
    columnName: string,
  ): FieldValidationResult {
    if (rule === 'email') {
      if (typeof value !== 'string' || !this.emailRegex.test(value)) {
        return { isValid: false, error: `${columnName} must be a valid email format` };
      }
    }

    if (rule === 'positive') {
      const num = this.toNumber(value);
      if (num === null || num <= 0) {
        return { isValid: false, error: `${columnName} must be a positive number` };
      }
    }

    if (rule === 'url') {
      if (typeof value !== 'string' || !this.urlRegex.test(value)) {
        return { isValid: false, error: `${columnName} must be a valid URL` };
      }
    }

    if (rule === 'phone') {
      if (typeof value !== 'string' || !this.phoneRegex.test(value)) {
        return { isValid: false, error: `${columnName} must be a valid phone number` };
      }
    }

    // Handle min:N rule
    if (rule.startsWith('min:')) {
      const minValue = parseFloat(rule.substring(4));
      if (!isNaN(minValue)) {
        const validation = this.validateMin(value, minValue, columnName);
        if (!validation.isValid) return validation;
      }
    }

    // Handle max:N rule
    if (rule.startsWith('max:')) {
      const maxValue = parseFloat(rule.substring(4));
      if (!isNaN(maxValue)) {
        const validation = this.validateMax(value, maxValue, columnName);
        if (!validation.isValid) return validation;
      }
    }

    return { isValid: true };
  }

  /**
   * Validate min constraint (for numbers: min value, for strings: min length)
   */
  private validateMin(value: unknown, min: number, columnName: string): FieldValidationResult {
    if (typeof value === 'string') {
      if (value.length < min) {
        return { isValid: false, error: `${columnName} must have at least ${min} characters` };
      }
    } else {
      const num = this.toNumber(value);
      if (num !== null && num < min) {
        return { isValid: false, error: `${columnName} must be at least ${min}` };
      }
    }
    return { isValid: true };
  }

  /**
   * Validate max constraint (for numbers: max value, for strings: max length)
   */
  private validateMax(value: unknown, max: number, columnName: string): FieldValidationResult {
    if (typeof value === 'string') {
      if (value.length > max) {
        return { isValid: false, error: `${columnName} must have at most ${max} characters` };
      }
    } else {
      const num = this.toNumber(value);
      if (num !== null && num > max) {
        return { isValid: false, error: `${columnName} must be at most ${max}` };
      }
    }
    return { isValid: true };
  }

  // Type validation helpers
  private isValidNumber(value: unknown): boolean {
    if (typeof value === 'number') return !isNaN(value) && isFinite(value);
    if (typeof value === 'string') {
      const num = parseFloat(value);
      return !isNaN(num) && isFinite(num);
    }
    return false;
  }

  private isValidInteger(value: unknown): boolean {
    if (typeof value === 'number') return Number.isInteger(value);
    if (typeof value === 'string') {
      const num = parseInt(value, 10);
      return !isNaN(num) && String(num) === value.trim();
    }
    return false;
  }

  private isValidDate(value: unknown): boolean {
    if (value instanceof Date) return !isNaN(value.getTime());
    if (typeof value !== 'string') return false;
    const date = new Date(value);
    return !isNaN(date.getTime());
  }

  private isValidDatetime(value: unknown): boolean {
    return this.isValidDate(value);
  }

  private isValidBoolean(value: unknown): boolean {
    if (typeof value === 'boolean') return true;
    if (typeof value === 'string') {
      const lower = value.toLowerCase().trim();
      return ['true', 'false', '1', '0', 'yes', 'no'].includes(lower);
    }
    if (typeof value === 'number') return value === 0 || value === 1;
    return false;
  }

  private toNumber(value: unknown): number | null {
    if (typeof value === 'number') return isNaN(value) ? null : value;
    if (typeof value === 'string') {
      const num = parseFloat(value);
      return isNaN(num) ? null : num;
    }
    return null;
  }

  /**
   * Validate a row against schema definition
   * @param row - Row data as object with column names as keys
   * @param schema - Array of column definitions
   * @returns ValidationResult
   * Requirements: 5.1
   */
  validateRow(row: Record<string, unknown>, schema: ColumnDefinition[]): ValidationResult {
    const errors: RowValidationError[] = [];

    for (const column of schema) {
      const value = row[column.name];
      const result = this.validateValue(value, column);

      if (!result.isValid) {
        errors.push({
          column: column.name,
          message: result.error || 'Validation failed',
          value,
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validate a batch of rows
   * @param rows - Array of row arrays (values in column order)
   * @param schema - Array of column definitions
   * @returns BatchValidationResult
   * Requirements: 5.1, 5.2, 5.3
   */
  validateBatch(rows: unknown[][], schema: ColumnDefinition[]): BatchValidationResult {
    const validRows: unknown[][] = [];
    const invalidRows: { rowIndex: number; row: unknown[]; errors: RowValidationError[] }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      // Convert array row to object for validation
      const rowObj: Record<string, unknown> = {};
      schema.forEach((col, idx) => {
        rowObj[col.name] = row[idx];
      });

      const result = this.validateRow(rowObj, schema);

      if (result.isValid) {
        validRows.push(row);
      } else {
        invalidRows.push({
          rowIndex: i,
          row,
          errors: result.errors,
        });
      }
    }

    return {
      validRows,
      invalidRows,
      totalValid: validRows.length,
      totalInvalid: invalidRows.length,
    };
  }
}
