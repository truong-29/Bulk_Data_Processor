import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { DatasetRepository } from '../repositories/dataset.repository';
import { SchemaRepository } from '../repositories/schema.repository';
import { DynamicTableService } from './dynamic-table.service';
import { DynamicDataService } from './dynamic-data.service';
import { DynamicValidationService, BatchValidationResult } from './dynamic-validation.service';
import { Dataset } from '../entities/dataset.entity';
import { DataSchema } from '../entities/data-schema.entity';
import { ColumnDefinition } from '../types/column-definition.types';
import { ImportOptions, QueryOptions, PaginatedResult } from '../dto';

/**
 * Import result interface
 */
export interface ImportResult {
  dataset: Dataset;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  errors: Array<{
    rowIndex: number;
    errors: Array<{ column: string; message: string; value: unknown }>;
  }>;
}

/**
 * DatasetService
 * @description Service để quản lý datasets và import data
 * Requirements: 5.2, 5.5, 5.6, 6.1, 6.2, 6.3, 6.5, 10.2, 10.3
 */
@Injectable()
export class DatasetService {
  constructor(
    private readonly datasetRepository: DatasetRepository,
    private readonly schemaRepository: SchemaRepository,
    private readonly dynamicTableService: DynamicTableService,
    private readonly dynamicDataService: DynamicDataService,
    private readonly validationService: DynamicValidationService,
  ) {}

  /**
   * Create a new dataset with table creation and data import
   * Requirements: 5.2, 5.5, 10.2
   * @param options - Import options
   * @param rows - Data rows to import
   * @param onProgress - Optional progress callback
   * @returns Import result
   */
  async create(
    options: ImportOptions,
    rows: Record<string, unknown>[],
    onProgress?: (progress: { current: number; total: number; percentage: number }) => void,
  ): Promise<ImportResult> {
    // Dataset name is just a display name, can be duplicated
    // Schema name should be unique (checked in schema creation)

    let schema: DataSchema;
    let tableName: string;

    // Determine schema based on import mode
    if (options.mode === 'new_schema') {
      // Create new schema
      if (!options.columns || options.columns.length === 0) {
        throw new BadRequestException('Columns are required for new schema mode');
      }
      
      const schemaNameToUse = options.schemaName || options.datasetName;
      
      // Check if schema name already exists
      const isSchemaNameUnique = await this.schemaRepository.isNameUnique(schemaNameToUse);
      if (!isSchemaNameUnique) {
        throw new ConflictException(`Schema with name "${schemaNameToUse}" already exists`);
      }
      
      schema = await this.schemaRepository.create({
        name: schemaNameToUse,
        columns: options.columns,
        isTemplate: false,
      });
    } else if (options.mode === 'new_dataset' && options.existingSchemaId) {
      // Use existing schema
      const existingSchema = await this.schemaRepository.findById(options.existingSchemaId);
      if (!existingSchema) {
        throw new NotFoundException(`Schema with id ${options.existingSchemaId} not found`);
      }
      schema = existingSchema;
    } else {
      throw new BadRequestException('Invalid import mode or missing schema information');
    }

    // Generate unique table name and create table
    tableName = this.dynamicTableService.generateTableName();
    await this.dynamicTableService.createTable(tableName, schema.columns);

    try {
      // Create dataset record
      const dataset = await this.datasetRepository.create({
        name: options.datasetName,
        schemaId: schema.id,
        tableName,
        rowCount: 0,
        status: 'importing',
      });

      // Import data with validation
      const importResult = await this.importData(
        dataset,
        schema.columns,
        rows,
        onProgress,
      );

      return importResult;
    } catch (error) {
      // Cleanup on failure - drop the created table
      await this.dynamicTableService.dropTable(tableName);
      throw error;
    }
  }


  /**
   * Append data to an existing dataset
   * Requirements: 5.6, 10.3
   * @param datasetId - Target dataset ID
   * @param rows - Data rows to append
   * @param onProgress - Optional progress callback
   * @returns Import result
   */
  async append(
    datasetId: string,
    rows: Record<string, unknown>[],
    onProgress?: (progress: { current: number; total: number; percentage: number }) => void,
  ): Promise<ImportResult> {
    const dataset = await this.datasetRepository.findById(datasetId);
    if (!dataset) {
      throw new NotFoundException(`Dataset with id ${datasetId} not found`);
    }

    if (!dataset.schema) {
      throw new BadRequestException('Dataset schema not found');
    }

    const previousRowCount = dataset.rowCount;

    // Import data with validation
    const importResult = await this.importData(
      dataset,
      dataset.schema.columns,
      rows,
      onProgress,
    );

    // Verify append operation integrity (Property 12)
    // New row_count = previous count + newly inserted valid rows
    const expectedRowCount = previousRowCount + importResult.validRows;
    if (importResult.dataset.rowCount !== expectedRowCount) {
      throw new Error(
        `Append operation integrity violation: expected ${expectedRowCount} rows, got ${importResult.dataset.rowCount}`,
      );
    }

    return importResult;
  }

  /**
   * Import data into dataset with validation
   * @param dataset - Target dataset
   * @param columns - Column definitions
   * @param rows - Data rows
   * @param onProgress - Progress callback
   * @returns Import result
   */
  private async importData(
    dataset: Dataset,
    columns: ColumnDefinition[],
    rows: Record<string, unknown>[],
    onProgress?: (progress: { current: number; total: number; percentage: number }) => void,
  ): Promise<ImportResult> {
    const totalRows = rows.length;
    const errors: ImportResult['errors'] = [];
    let validRowCount = 0;
    let invalidRowCount = 0;

    // Process in batches for better performance
    const batchSize = 1000;

    for (let i = 0; i < totalRows; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      
      // Convert rows to array format for batch validation
      const batchArrays = batch.map(row => 
        columns.map(col => row[col.name])
      );

      // Validate batch
      const validationResult = this.validationService.validateBatch(batchArrays, columns);

      // Collect valid rows for this batch
      const batchValidRows: Record<string, unknown>[] = [];
      for (const validRow of validationResult.validRows) {
        const rowObj: Record<string, unknown> = {};
        columns.forEach((col, idx) => {
          rowObj[col.name] = validRow[idx];
        });
        batchValidRows.push(rowObj);
      }

      // Insert this batch into database immediately
      if (batchValidRows.length > 0) {
        await this.dynamicDataService.insertBatch(
          dataset.tableName,
          batchValidRows,
          columns,
        );
      }

      // Collect errors
      for (const invalid of validationResult.invalidRows) {
        errors.push({
          rowIndex: i + invalid.rowIndex,
          errors: invalid.errors,
        });
      }

      validRowCount += validationResult.totalValid;
      invalidRowCount += validationResult.totalInvalid;

      // Report progress AFTER inserting batch
      if (onProgress) {
        const processed = Math.min(i + batchSize, totalRows);
        onProgress({
          current: processed,
          total: totalRows,
          percentage: Math.round((processed / totalRows) * 100),
        });
      }
    }

    // Update dataset row count
    const newRowCount = dataset.rowCount + validRowCount;
    await this.datasetRepository.update(dataset.id, {
      rowCount: newRowCount,
      status: 'active',
    });

    // Fetch updated dataset
    const updatedDataset = await this.datasetRepository.findById(dataset.id);
    if (!updatedDataset) {
      throw new Error('Failed to fetch updated dataset');
    }

    // Verify import count consistency (Property 11)
    // Final row_count should equal number of successfully inserted rows
    const actualRowCount = await this.dynamicDataService.getRowCount(dataset.tableName);
    if (updatedDataset.rowCount !== actualRowCount) {
      throw new Error(
        `Import count inconsistency: dataset.rowCount=${updatedDataset.rowCount}, actual=${actualRowCount}`,
      );
    }

    return {
      dataset: updatedDataset,
      totalRows,
      validRows: validRowCount,
      invalidRows: invalidRowCount,
      errors,
    };
  }


  /**
   * Find all datasets with pagination, sorting, and filtering
   * Requirements: 6.1, 6.5
   * @param options - Query options
   * @returns Paginated result of datasets
   */
  async findAll(options?: QueryOptions): Promise<PaginatedResult<Dataset>> {
    return this.datasetRepository.findAll(options);
  }

  /**
   * Find dataset by ID
   * Requirements: 6.2
   * @param id - Dataset ID
   * @returns Dataset with schema information
   */
  async findOne(id: string): Promise<Dataset> {
    const dataset = await this.datasetRepository.findById(id);
    if (!dataset) {
      throw new NotFoundException(`Dataset with id ${id} not found`);
    }
    return dataset;
  }

  /**
   * Find datasets by schema ID
   * Requirements: 6.1
   * @param schemaId - Schema ID
   * @returns Array of datasets using the schema
   */
  async findBySchemaId(schemaId: string): Promise<Dataset[]> {
    return this.datasetRepository.findBySchemaId(schemaId);
  }

  /**
   * Delete dataset and its associated dynamic table
   * Requirements: 6.3
   * @param id - Dataset ID
   * @returns True if deleted successfully
   */
  async delete(id: string): Promise<boolean> {
    const dataset = await this.datasetRepository.findById(id);
    if (!dataset) {
      throw new NotFoundException(`Dataset with id ${id} not found`);
    }

    // Drop the dynamic table first
    await this.dynamicTableService.dropTable(dataset.tableName);

    // Delete the dataset record
    return this.datasetRepository.delete(id);
  }

  /**
   * Update dataset metadata
   * @param id - Dataset ID
   * @param updates - Fields to update
   * @returns Updated dataset
   */
  async update(
    id: string,
    updates: { name?: string; description?: string; status?: string },
  ): Promise<Dataset> {
    const dataset = await this.datasetRepository.findById(id);
    if (!dataset) {
      throw new NotFoundException(`Dataset with id ${id} not found`);
    }

    const updated = await this.datasetRepository.update(id, updates);
    if (!updated) {
      throw new Error('Failed to update dataset');
    }

    return updated;
  }

  /**
   * Check if a dataset can accept appended data with given columns
   * @param datasetId - Dataset ID
   * @param fileColumns - Column names from the file
   * @returns True if columns match
   */
  async canAppend(datasetId: string, fileColumns: string[]): Promise<boolean> {
    const dataset = await this.datasetRepository.findById(datasetId);
    if (!dataset || !dataset.schema) {
      return false;
    }

    const schemaColumns = dataset.schema.columns.map(col => col.name.toLowerCase());
    const normalizedFileColumns = fileColumns.map(col => col.toLowerCase());

    // All schema columns must be present in file columns
    return schemaColumns.every(col => normalizedFileColumns.includes(col));
  }

  /**
   * Get dataset statistics
   * @param id - Dataset ID
   * @returns Dataset statistics
   */
  async getStatistics(id: string): Promise<{
    rowCount: number;
    columnCount: number;
    tableName: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }> {
    const dataset = await this.findOne(id);
    
    return {
      rowCount: dataset.rowCount,
      columnCount: dataset.schema?.columns?.length || 0,
      tableName: dataset.tableName,
      status: dataset.status,
      createdAt: dataset.createdAt,
      updatedAt: dataset.updatedAt,
    };
  }

  /**
   * Count datasets by schema ID
   * @param schemaId - Schema ID
   * @returns Number of datasets using the schema
   */
  async countBySchemaId(schemaId: string): Promise<number> {
    return this.datasetRepository.countBySchemaId(schemaId);
  }
}
