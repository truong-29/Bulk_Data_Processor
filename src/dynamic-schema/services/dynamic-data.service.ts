import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  ColumnDefinition,
  ColumnType,
} from '../types/column-definition.types';
import {
  QueryOptions,
  PaginatedResult,
  FilterValue,
} from '../dto';
import { DynamicValidationService } from './dynamic-validation.service';

/**
 * DynamicDataService
 * @description Service để quản lý data trong dynamic tables
 * Requirements: 5.2, 7.1, 7.2, 7.3, 7.4, 8.2, 8.5, 10.4, 10.5, 10.6
 */
@Injectable()
export class DynamicDataService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly validationService: DynamicValidationService,
  ) {}

  /**
   * Sanitize column name để tránh SQL injection
   */
  private sanitizeColumnName(name: string): string {
    return name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  }

  /**
   * Convert value to appropriate type for PostgreSQL
   */
  private convertValue(value: unknown, type: ColumnType): unknown {
    if (value === null || value === undefined || value === '') {
      return null;
    }

    switch (type) {
      case ColumnType.NUMBER:
        return typeof value === 'number' ? value : parseFloat(String(value));
      case ColumnType.INTEGER:
        return typeof value === 'number' ? Math.floor(value) : parseInt(String(value), 10);
      case ColumnType.BOOLEAN:
        if (typeof value === 'boolean') return value;
        if (typeof value === 'string') {
          const lower = value.toLowerCase().trim();
          return ['true', '1', 'yes'].includes(lower);
        }
        return Boolean(value);
      case ColumnType.DATE:
      case ColumnType.DATETIME:
        return value instanceof Date ? value : new Date(String(value));
      default:
        return String(value);
    }
  }


  /**
   * Insert batch of rows into dynamic table
   * Requirements: 5.2
   * @param tableName - Target table name
   * @param rows - Array of row objects
   * @param columns - Column definitions for type conversion
   * @returns Number of inserted rows
   */
  async insertBatch(
    tableName: string,
    rows: Record<string, unknown>[],
    columns: ColumnDefinition[],
  ): Promise<number> {
    if (rows.length === 0) {
      return 0;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const columnNames = columns.map((col) => this.sanitizeColumnName(col.name));
      const columnList = columnNames.map((name) => `"${name}"`).join(', ');

      let insertedCount = 0;
      const batchSize = 1000;

      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const values: unknown[] = [];
        const valuePlaceholders: string[] = [];

        batch.forEach((row, batchIndex) => {
          const rowPlaceholders: string[] = [];
          columns.forEach((col, colIndex) => {
            const paramIndex = batchIndex * columns.length + colIndex + 1;
            rowPlaceholders.push(`$${paramIndex}`);
            const value = row[col.name];
            values.push(this.convertValue(value, col.type));
          });
          valuePlaceholders.push(`(${rowPlaceholders.join(', ')})`);
        });

        const sql = `INSERT INTO "${tableName}" (${columnList}) VALUES ${valuePlaceholders.join(', ')}`;
        await queryRunner.query(sql, values);
        insertedCount += batch.length;
      }

      await queryRunner.commitTransaction();
      return insertedCount;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw new Error(
        `Failed to insert batch into "${tableName}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Build WHERE clause from filters
   */
  private buildWhereClause(
    filters: Record<string, FilterValue> | undefined,
    search: string | undefined,
    columns: ColumnDefinition[],
  ): { whereClause: string; params: unknown[]; paramIndex: number } {
    const conditions: string[] = [];
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters) {
      for (const [columnName, filterValue] of Object.entries(filters)) {
        const sanitizedName = this.sanitizeColumnName(columnName);
        const column = columns.find((c) => this.sanitizeColumnName(c.name) === sanitizedName);
        if (!column) continue;

        if (typeof filterValue === 'object' && filterValue !== null) {
          // Range filter
          if ('min' in filterValue && filterValue.min !== undefined) {
            conditions.push(`"${sanitizedName}" >= $${paramIndex}`);
            params.push(filterValue.min);
            paramIndex++;
          }
          if ('max' in filterValue && filterValue.max !== undefined) {
            conditions.push(`"${sanitizedName}" <= $${paramIndex}`);
            params.push(filterValue.max);
            paramIndex++;
          }
          if ('from' in filterValue && filterValue.from !== undefined) {
            conditions.push(`"${sanitizedName}" >= $${paramIndex}`);
            params.push(filterValue.from);
            paramIndex++;
          }
          if ('to' in filterValue && filterValue.to !== undefined) {
            conditions.push(`"${sanitizedName}" <= $${paramIndex}`);
            params.push(filterValue.to);
            paramIndex++;
          }
        } else if (typeof filterValue === 'string') {
          // Text search on specific column
          conditions.push(`"${sanitizedName}"::text ILIKE $${paramIndex}`);
          params.push(`%${filterValue}%`);
          paramIndex++;
        } else if (typeof filterValue === 'number' || typeof filterValue === 'boolean') {
          conditions.push(`"${sanitizedName}" = $${paramIndex}`);
          params.push(filterValue);
          paramIndex++;
        }
      }
    }

    // Global search across all text columns
    if (search && search.trim()) {
      const searchConditions = columns
        .filter((col) => [ColumnType.STRING, ColumnType.TEXT, ColumnType.EMAIL].includes(col.type))
        .map((col) => {
          const sanitizedName = this.sanitizeColumnName(col.name);
          const condition = `"${sanitizedName}"::text ILIKE $${paramIndex}`;
          return condition;
        });

      if (searchConditions.length > 0) {
        conditions.push(`(${searchConditions.join(' OR ')})`);
        params.push(`%${search.trim()}%`);
        paramIndex++;
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return { whereClause, params, paramIndex };
  }


  /**
   * Find all rows with pagination, sorting, and filtering
   * Requirements: 7.1, 7.2, 7.3, 7.4
   * @param tableName - Table name
   * @param columns - Column definitions
   * @param options - Query options (pagination, sort, filter)
   * @returns Paginated result
   */
  async findAll(
    tableName: string,
    columns: ColumnDefinition[],
    options: QueryOptions = {},
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const {
      page = 1,
      limit = 20,
      sort,
      order = 'ASC',
      filters,
      search,
    } = options;

    const offset = (page - 1) * limit;
    const { whereClause, params } = this.buildWhereClause(filters, search, columns);

    // Build ORDER BY clause
    let orderByClause = 'ORDER BY "id" ASC';
    if (sort) {
      const sanitizedSort = this.sanitizeColumnName(sort);
      const validColumn = columns.find(
        (col) => this.sanitizeColumnName(col.name) === sanitizedSort,
      );
      if (validColumn) {
        const direction = order.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
        orderByClause = `ORDER BY "${sanitizedSort}" ${direction}`;
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      // Get total count
      const countSql = `SELECT COUNT(*) as total FROM "${tableName}" ${whereClause}`;
      const countResult = await queryRunner.query(countSql, params);
      const total = parseInt(countResult[0]?.total || '0', 10);

      // Get paginated data
      const dataSql = `SELECT * FROM "${tableName}" ${whereClause} ${orderByClause} LIMIT ${limit} OFFSET ${offset}`;
      const data = await queryRunner.query(dataSql, params);

      return {
        data,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      };
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Find one row by ID
   * Requirements: 10.4
   * @param tableName - Table name
   * @param id - Row ID
   * @returns Row data or null
   */
  async findOne(
    tableName: string,
    id: number | string,
  ): Promise<Record<string, unknown> | null> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sql = `SELECT * FROM "${tableName}" WHERE "id" = $1`;
      const result = await queryRunner.query(sql, [id]);
      return result[0] || null;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Update a row by ID
   * Requirements: 8.2, 10.5
   * @param tableName - Table name
   * @param id - Row ID
   * @param data - Data to update
   * @param columns - Column definitions for validation
   * @returns Updated row
   */
  async update(
    tableName: string,
    id: number | string,
    data: Record<string, unknown>,
    columns: ColumnDefinition[],
  ): Promise<Record<string, unknown>> {
    // Validate data against schema
    const validationResult = this.validationService.validateRow(data, columns);
    if (!validationResult.isValid) {
      const errorMessages = validationResult.errors
        .map((e) => `${e.column}: ${e.message}`)
        .join('; ');
      throw new Error(`Validation failed: ${errorMessages}`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const setClauses: string[] = [];
      const params: unknown[] = [];
      let paramIndex = 1;

      for (const column of columns) {
        if (column.name in data) {
          const sanitizedName = this.sanitizeColumnName(column.name);
          setClauses.push(`"${sanitizedName}" = $${paramIndex}`);
          params.push(this.convertValue(data[column.name], column.type));
          paramIndex++;
        }
      }

      if (setClauses.length === 0) {
        throw new Error('No valid columns to update');
      }

      params.push(id);
      const sql = `UPDATE "${tableName}" SET ${setClauses.join(', ')} WHERE "id" = $${paramIndex} RETURNING *`;
      const result = await queryRunner.query(sql, params);

      if (result.length === 0) {
        throw new Error(`Row with id ${id} not found`);
      }

      return result[0];
    } finally {
      await queryRunner.release();
    }
  }


  /**
   * Delete a row by ID
   * Requirements: 10.6
   * @param tableName - Table name
   * @param id - Row ID
   * @returns True if deleted
   */
  async delete(tableName: string, id: number | string): Promise<boolean> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sql = `DELETE FROM "${tableName}" WHERE "id" = $1`;
      const result = await queryRunner.query(sql, [id]);
      return result.rowCount > 0;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Delete multiple rows by IDs
   * Requirements: 8.5
   * @param tableName - Table name
   * @param ids - Array of row IDs
   * @returns Number of deleted rows
   */
  async deleteMany(tableName: string, ids: (number | string)[]): Promise<number> {
    if (ids.length === 0) {
      return 0;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
      const sql = `DELETE FROM "${tableName}" WHERE "id" IN (${placeholders})`;
      const result = await queryRunner.query(sql, ids);
      return result.rowCount || 0;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Get row count for a table
   * @param tableName - Table name
   * @returns Row count
   */
  async getRowCount(tableName: string): Promise<number> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sql = `SELECT COUNT(*) as count FROM "${tableName}"`;
      const result = await queryRunner.query(sql);
      return parseInt(result[0]?.count || '0', 10);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Export data to CSV format
   * Requirements: 6.4, 8.6
   * @param tableName - Table name
   * @param columns - Column definitions
   * @param options - Query options for filtering
   * @returns CSV string
   */
  async exportToCsv(
    tableName: string,
    columns: ColumnDefinition[],
    options: QueryOptions = {},
  ): Promise<string> {
    const { filters, search, sort, order } = options;
    const { whereClause, params } = this.buildWhereClause(filters, search, columns);

    let orderByClause = 'ORDER BY "id" ASC';
    if (sort) {
      const sanitizedSort = this.sanitizeColumnName(sort);
      const validColumn = columns.find(
        (col) => this.sanitizeColumnName(col.name) === sanitizedSort,
      );
      if (validColumn) {
        const direction = order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
        orderByClause = `ORDER BY "${sanitizedSort}" ${direction}`;
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sql = `SELECT * FROM "${tableName}" ${whereClause} ${orderByClause}`;
      const data = await queryRunner.query(sql, params);

      if (data.length === 0) {
        return columns.map((col) => col.name).join(',');
      }

      // Build CSV header
      const headers = columns.map((col) => this.escapeCsvValue(col.name));
      const csvLines = [headers.join(',')];

      // Build CSV rows
      for (const row of data) {
        const values = columns.map((col) => {
          const sanitizedName = this.sanitizeColumnName(col.name);
          const value = row[sanitizedName];
          return this.escapeCsvValue(value);
        });
        csvLines.push(values.join(','));
      }

      return csvLines.join('\n');
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Escape value for CSV
   */
  private escapeCsvValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }


  /**
   * Export data to Excel format (XLSX)
   * Requirements: 6.4, 8.6
   * @param tableName - Table name
   * @param columns - Column definitions
   * @param options - Query options for filtering
   * @returns Buffer containing XLSX data
   */
  async exportToExcel(
    tableName: string,
    columns: ColumnDefinition[],
    options: QueryOptions = {},
  ): Promise<Buffer> {
    // Dynamic import xlsx to avoid loading it when not needed
    const XLSX = await import('xlsx');

    const { filters, search, sort, order } = options;
    const { whereClause, params } = this.buildWhereClause(filters, search, columns);

    let orderByClause = 'ORDER BY "id" ASC';
    if (sort) {
      const sanitizedSort = this.sanitizeColumnName(sort);
      const validColumn = columns.find(
        (col) => this.sanitizeColumnName(col.name) === sanitizedSort,
      );
      if (validColumn) {
        const direction = order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
        orderByClause = `ORDER BY "${sanitizedSort}" ${direction}`;
      }
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sql = `SELECT * FROM "${tableName}" ${whereClause} ${orderByClause}`;
      const data = await queryRunner.query(sql, params);

      // Transform data to use original column names
      const transformedData = data.map((row: Record<string, unknown>) => {
        const newRow: Record<string, unknown> = {};
        for (const col of columns) {
          const sanitizedName = this.sanitizeColumnName(col.name);
          newRow[col.name] = row[sanitizedName];
        }
        return newRow;
      });

      // Create workbook and worksheet
      const worksheet = XLSX.utils.json_to_sheet(transformedData, {
        header: columns.map((col) => col.name),
      });
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');

      // Write to buffer
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      return Buffer.from(buffer);
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Export data to specified format
   * Requirements: 6.4, 8.6
   * @param tableName - Table name
   * @param columns - Column definitions
   * @param format - Export format ('csv' or 'xlsx')
   * @param options - Query options for filtering
   * @returns Buffer containing exported data
   */
  async exportData(
    tableName: string,
    columns: ColumnDefinition[],
    format: 'csv' | 'xlsx',
    options: QueryOptions = {},
  ): Promise<Buffer> {
    if (format === 'csv') {
      const csvString = await this.exportToCsv(tableName, columns, options);
      return Buffer.from(csvString, 'utf-8');
    } else {
      return this.exportToExcel(tableName, columns, options);
    }
  }
}
