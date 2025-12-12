import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, ILike } from 'typeorm';
import { DataSchema } from '../entities/data-schema.entity';
import { PaginatedResult, PaginationOptions } from '../dto';

/**
 * SchemaRepository
 * @description Repository service for DataSchema entity operations
 * Requirements: 9.1, 9.2, 9.3
 */
@Injectable()
export class SchemaRepository {
  constructor(
    @InjectRepository(DataSchema)
    private readonly repository: Repository<DataSchema>,
  ) {}

  /**
   * Create a new schema
   * Requirements: 9.1
   */
  async create(schema: Partial<DataSchema>): Promise<DataSchema> {
    const entity = this.repository.create(schema);
    return this.repository.save(entity);
  }

  /**
   * Find all schemas with pagination
   * Requirements: 9.2
   */
  async findAll(
    options?: PaginationOptions,
  ): Promise<PaginatedResult<DataSchema>> {
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    const skip = (page - 1) * limit;

    const orderField = options?.sort || 'createdAt';
    const orderDirection = options?.order || 'DESC';

    const [data, total] = await this.repository.findAndCount({
      skip,
      take: limit,
      order: { [orderField]: orderDirection },
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Find schema by ID
   * Requirements: 9.3
   */
  async findById(id: string): Promise<DataSchema | null> {
    return this.repository.findOne({ where: { id } });
  }

  /**
   * Find schema by name
   */
  async findByName(name: string): Promise<DataSchema | null> {
    return this.repository.findOne({ where: { name } });
  }

  /**
   * Find schemas by name pattern (case-insensitive)
   */
  async findByNameLike(pattern: string): Promise<DataSchema[]> {
    return this.repository.find({
      where: { name: ILike(`%${pattern}%`) },
    });
  }

  /**
   * Find all template schemas
   */
  async findTemplates(): Promise<DataSchema[]> {
    return this.repository.find({
      where: { isTemplate: true },
      order: { name: 'ASC' },
    });
  }

  /**
   * Update schema by ID
   * Requirements: 9.4
   */
  async update(
    id: string,
    updates: Partial<DataSchema>,
  ): Promise<DataSchema | null> {
    const existing = await this.findById(id);
    if (!existing) {
      return null;
    }
    // Merge updates with existing entity and save
    const merged = this.repository.merge(existing, updates);
    return this.repository.save(merged);
  }

  /**
   * Delete schema by ID
   * Requirements: 9.5
   */
  async delete(id: string): Promise<boolean> {
    const result = await this.repository.delete(id);
    return (result.affected ?? 0) > 0;
  }

  /**
   * Check if schema exists by ID
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.repository.count({ where: { id } });
    return count > 0;
  }

  /**
   * Check if schema name is unique
   */
  async isNameUnique(name: string, excludeId?: string): Promise<boolean> {
    const where: FindOptionsWhere<DataSchema> = { name };
    const existing = await this.repository.findOne({ where });
    
    if (!existing) return true;
    if (excludeId && existing.id === excludeId) return true;
    return false;
  }

  /**
   * Get raw repository for advanced queries
   */
  getRepository(): Repository<DataSchema> {
    return this.repository;
  }
}
