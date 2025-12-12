import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import {
  ColumnDefinition,
  ColumnType,
  POSTGRES_TYPE_MAP,
} from '../types/column-definition.types';

/**
 * DynamicTableService
 * @description Service để tạo và quản lý dynamic PostgreSQL tables
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6
 */
@Injectable()
export class DynamicTableService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Generate unique table name với format "data_<uuid>"
   * Requirements: 4.1
   * @returns Unique table name
   */
  generateTableName(): string {
    const uuid = uuidv4().replace(/-/g, '');
    return `data_${uuid}`;
  }

  /**
   * Map ColumnType to PostgreSQL type
   * Requirements: 4.2
   * @param columnType - ColumnType enum value
   * @returns PostgreSQL type string
   */
  mapTypeToPostgres(columnType: ColumnType): string {
    return POSTGRES_TYPE_MAP[columnType];
  }


  /**
   * Sanitize column name để tránh SQL injection
   * @param name - Column name
   * @returns Sanitized column name
   */
  private sanitizeColumnName(name: string): string {
    // Chỉ cho phép alphanumeric và underscore
    return name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
  }

  /**
   * Generate CREATE TABLE SQL statement
   * Requirements: 4.3, 4.4
   * @param tableName - Table name
   * @param columns - Column definitions
   * @returns SQL CREATE TABLE statement
   */
  generateCreateTableSQL(
    tableName: string,
    columns: ColumnDefinition[],
  ): string {
    const columnDefs = columns.map((col) => {
      const sanitizedName = this.sanitizeColumnName(col.name);
      const pgType = this.mapTypeToPostgres(col.type);
      const notNull = col.required ? ' NOT NULL' : '';
      return `"${sanitizedName}" ${pgType}${notNull}`;
    });

    // Thêm id column làm primary key
    const allColumns = [
      '"id" SERIAL PRIMARY KEY',
      ...columnDefs,
      '"created_at" TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
    ];

    return `CREATE TABLE "${tableName}" (\n  ${allColumns.join(',\n  ')}\n)`;
  }

  /**
   * Generate CREATE INDEX statements cho indexed columns
   * Requirements: 4.4
   * @param tableName - Table name
   * @param columns - Column definitions
   * @returns Array of CREATE INDEX statements
   */
  generateIndexStatements(
    tableName: string,
    columns: ColumnDefinition[],
  ): string[] {
    return columns
      .filter((col) => col.indexed)
      .map((col) => {
        const sanitizedName = this.sanitizeColumnName(col.name);
        const indexName = `idx_${tableName}_${sanitizedName}`;
        return `CREATE INDEX "${indexName}" ON "${tableName}" ("${sanitizedName}")`;
      });
  }

  /**
   * Create dynamic table với schema definition
   * Requirements: 4.3, 4.4, 4.5
   * @param tableName - Table name
   * @param columns - Column definitions
   * @returns Table name nếu thành công
   */
  async createTable(
    tableName: string,
    columns: ColumnDefinition[],
  ): Promise<string> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Create table
      const createTableSQL = this.generateCreateTableSQL(tableName, columns);
      await queryRunner.query(createTableSQL);

      // Create indexes
      const indexStatements = this.generateIndexStatements(tableName, columns);
      for (const indexSQL of indexStatements) {
        await queryRunner.query(indexSQL);
      }

      await queryRunner.commitTransaction();
      return tableName;
    } catch (error) {
      // Rollback on failure - Requirements: 4.5
      await queryRunner.rollbackTransaction();
      throw new Error(
        `Failed to create table "${tableName}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Drop dynamic table
   * Requirements: 4.6
   * @param tableName - Table name to drop
   */
  async dropTable(tableName: string): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      await queryRunner.query(`DROP TABLE IF EXISTS "${tableName}" CASCADE`);
    } catch (error) {
      throw new Error(
        `Failed to drop table "${tableName}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Add index to existing table
   * @param tableName - Table name
   * @param columnName - Column name to index
   */
  async addIndex(tableName: string, columnName: string): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const sanitizedName = this.sanitizeColumnName(columnName);
      const indexName = `idx_${tableName}_${sanitizedName}`;
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "${indexName}" ON "${tableName}" ("${sanitizedName}")`,
      );
    } catch (error) {
      throw new Error(
        `Failed to add index on "${tableName}.${columnName}": ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Get table info
   * @param tableName - Table name
   * @returns Table information
   */
  async getTableInfo(
    tableName: string,
  ): Promise<{ exists: boolean; columns: string[] }> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();

    try {
      const result = await queryRunner.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = $1`,
        [tableName],
      );
      return {
        exists: result.length > 0,
        columns: result.map((row: { column_name: string }) => row.column_name),
      };
    } finally {
      await queryRunner.release();
    }
  }
}
