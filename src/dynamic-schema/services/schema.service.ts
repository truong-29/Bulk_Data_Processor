import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { DataSchema } from '../entities/data-schema.entity';
import { SchemaRepository } from '../repositories/schema.repository';
import { DatasetRepository } from '../repositories/dataset.repository';
import { TypeDetectionService, FileParseResult } from './type-detection.service';
import { SchemaMatchingService, SchemaMatch } from './schema-matching.service';
import {
  CreateSchemaDto,
  UpdateSchemaDto,
  PaginatedResult,
  PaginationOptions,
  SchemaDetectionResult,
} from '../dto';
import { ColumnDefinition } from '../types';

/**
 * SchemaService
 * @description Service xử lý CRUD operations cho DataSchema
 * Integrate với TypeDetectionService và SchemaMatchingService
 * Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
 */
@Injectable()
export class SchemaService {
  private readonly logger = new Logger(SchemaService.name);

  constructor(
    private readonly schemaRepository: SchemaRepository,
    private readonly datasetRepository: DatasetRepository,
    private readonly typeDetectionService: TypeDetectionService,
    private readonly schemaMatchingService: SchemaMatchingService,
  ) {}

  /**
   * Create a new schema
   * Requirements: 9.1
   */
  async create(dto: CreateSchemaDto): Promise<DataSchema> {
    // Validate schema name uniqueness
    const isUnique = await this.schemaRepository.isNameUnique(dto.name);
    if (!isUnique) {
      throw new ConflictException(`Schema with name "${dto.name}" already exists`);
    }

    // Validate columns
    this.validateColumns(dto.columns);

    const schema = await this.schemaRepository.create({
      name: dto.name,
      description: dto.description || null,
      columns: dto.columns,
      isTemplate: dto.isTemplate || false,
    });

    this.logger.log(`Created schema: ${schema.id} - ${schema.name}`);
    return schema;
  }

  /**
   * Find all schemas with pagination
   * Requirements: 9.2
   */
  async findAll(options?: PaginationOptions): Promise<PaginatedResult<DataSchema>> {
    return this.schemaRepository.findAll(options);
  }

  /**
   * Find schema by ID
   * Requirements: 9.3
   */
  async findOne(id: string): Promise<DataSchema> {
    const schema = await this.schemaRepository.findById(id);
    if (!schema) {
      throw new NotFoundException(`Schema with ID "${id}" not found`);
    }
    return schema;
  }

  /**
   * Update schema by ID
   * Requirements: 9.4
   */
  async update(id: string, dto: UpdateSchemaDto): Promise<DataSchema> {
    // Check if schema exists
    const existing = await this.schemaRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Schema with ID "${id}" not found`);
    }

    // Check name uniqueness if name is being updated
    if (dto.name && dto.name !== existing.name) {
      const isUnique = await this.schemaRepository.isNameUnique(dto.name, id);
      if (!isUnique) {
        throw new ConflictException(`Schema with name "${dto.name}" already exists`);
      }
    }

    // Validate columns if being updated
    if (dto.columns) {
      this.validateColumns(dto.columns);
    }

    const updates: Partial<DataSchema> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.description !== undefined) updates.description = dto.description;
    if (dto.columns !== undefined) updates.columns = dto.columns;
    if (dto.isTemplate !== undefined) updates.isTemplate = dto.isTemplate;

    const updated = await this.schemaRepository.update(id, updates);
    if (!updated) {
      throw new NotFoundException(`Schema with ID "${id}" not found`);
    }

    this.logger.log(`Updated schema: ${id}`);
    return updated;
  }


  /**
   * Delete schema by ID
   * Requirements: 9.5, 9.6
   */
  async delete(id: string): Promise<void> {
    // Check if schema exists
    const existing = await this.schemaRepository.findById(id);
    if (!existing) {
      throw new NotFoundException(`Schema with ID "${id}" not found`);
    }

    // Check if schema is referenced by any datasets
    const datasetCount = await this.datasetRepository.countBySchemaId(id);
    if (datasetCount > 0) {
      throw new ConflictException(
        `Cannot delete schema "${existing.name}": it is referenced by ${datasetCount} dataset(s)`,
      );
    }

    const deleted = await this.schemaRepository.delete(id);
    if (!deleted) {
      throw new NotFoundException(`Schema with ID "${id}" not found`);
    }

    this.logger.log(`Deleted schema: ${id}`);
  }

  /**
   * Detect columns from uploaded file
   * Returns suggested schema and matching schemas
   * Requirements: 1.1, 1.2, 1.3, 3.1
   */
  async detectColumnsFromFile(
    buffer: Buffer,
    filename: string,
  ): Promise<SchemaDetectionResult & { matchingSchemas: SchemaMatch[] }> {
    // Parse file to get headers and sample data
    const parseResult = await this.typeDetectionService.parseBuffer(buffer, filename);

    // Calculate confidence for each column
    const confidence: Record<string, number> = {};
    for (const column of parseResult.suggestedSchema) {
      const columnIndex = parseResult.headers.indexOf(column.name);
      const columnValues = parseResult.sampleData.map((row) => row[columnIndex]);
      confidence[column.name] = this.typeDetectionService.calculateConfidence(
        columnValues,
        column.type,
      );
    }

    // Convert sample data to array of objects
    const sampleDataObjects = parseResult.sampleData.map((row) => {
      const obj: Record<string, unknown> = {};
      parseResult.headers.forEach((header, index) => {
        obj[header] = row[index];
      });
      return obj;
    });

    // Find matching schemas
    const matchingSchemas = await this.schemaMatchingService.findMatchingSchemas(
      parseResult.headers,
    );

    return {
      headers: parseResult.headers,
      sampleData: sampleDataObjects,
      suggestedColumns: parseResult.suggestedSchema,
      confidence,
      matchingSchemas,
    };
  }

  /**
   * Find matching schemas for given columns
   * Requirements: 3.1, 3.2, 3.3
   */
  async findMatchingSchemas(columns: string[]): Promise<SchemaMatch[]> {
    return this.schemaMatchingService.findMatchingSchemas(columns);
  }

  /**
   * Get exact matches for columns
   * Requirements: 3.2
   */
  async getExactMatches(columns: string[]): Promise<SchemaMatch[]> {
    return this.schemaMatchingService.getExactMatches(columns);
  }

  /**
   * Get partial matches for columns
   * Requirements: 3.3
   */
  async getPartialMatches(columns: string[], threshold?: number): Promise<SchemaMatch[]> {
    return this.schemaMatchingService.getPartialMatches(columns, threshold);
  }

  /**
   * Find schemas by name pattern
   */
  async findByNameLike(pattern: string): Promise<DataSchema[]> {
    return this.schemaRepository.findByNameLike(pattern);
  }

  /**
   * Find all template schemas
   */
  async findTemplates(): Promise<DataSchema[]> {
    return this.schemaRepository.findTemplates();
  }

  /**
   * Check if schema can be deleted (not referenced by datasets)
   */
  async canDelete(id: string): Promise<boolean> {
    const datasetCount = await this.datasetRepository.countBySchemaId(id);
    return datasetCount === 0;
  }

  /**
   * Check if schema name already exists
   */
  async nameExists(name: string): Promise<boolean> {
    const isUnique = await this.schemaRepository.isNameUnique(name);
    return !isUnique;
  }

  /**
   * Get datasets using this schema
   */
  async getDatasets(schemaId: string): Promise<{ id: string; name: string; rowCount: number }[]> {
    const datasets = await this.datasetRepository.findBySchemaId(schemaId);
    return datasets.map((d) => ({
      id: d.id,
      name: d.name,
      rowCount: d.rowCount,
    }));
  }

  /**
   * Validate column definitions
   */
  private validateColumns(columns: ColumnDefinition[]): void {
    if (!columns || columns.length === 0) {
      throw new BadRequestException('Schema must have at least one column');
    }

    const columnNames = new Set<string>();
    for (const column of columns) {
      // Check for duplicate column names
      const normalizedName = column.name.toLowerCase();
      if (columnNames.has(normalizedName)) {
        throw new BadRequestException(`Duplicate column name: "${column.name}"`);
      }
      columnNames.add(normalizedName);

      // Validate column name format
      if (!column.name || column.name.trim() === '') {
        throw new BadRequestException('Column name cannot be empty');
      }

      // Validate column type
      const validTypes = [
        'string',
        'text',
        'number',
        'integer',
        'email',
        'date',
        'datetime',
        'boolean',
      ];
      if (!validTypes.includes(column.type)) {
        throw new BadRequestException(
          `Invalid column type "${column.type}" for column "${column.name}"`,
        );
      }
    }
  }
}
