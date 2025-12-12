import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, FindOptionsWhere } from 'typeorm';
import { Dataset } from '../entities/dataset.entity';
import { PaginatedResult, PaginationOptions, QueryOptions, FilterValue } from '../dto';

/**
 * DatasetRepository
 * @description Repository service for Dataset entity operations
 * Requirements: 6.1, 6.5
 */
@Injectable()
export class DatasetRepository {
  constructor(
    @InjectRepository(Dataset)
    private readonly repository: Repository<Dataset>,
  ) {}

  /**
   * Create a new dataset
   */
  async create(dataset: Partial<Dataset>): Promise<Dataset> {
    const entity = this.repository.create(dataset);
    return this.repository.save(entity);
  }

  /**
   * Find all datasets with pagination, sorting, and filtering
   * Requirements: 6.1, 6.5
   */
  async findAll(options?: QueryOptions): Promise<PaginatedResult<Dataset>> {
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    const skip = (page - 1) * limit;

    const orderField = options?.sort || 'createdAt';
    const orderDirection = options?.order || 'DESC';

    const where = this.buildWhereClause(options);

    const [data, total] = await this.repository.findAndCount({
      where,
      skip,
      take: limit,
      order: { [orderField]: orderDirection },
      relations: ['schema'],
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
   * Build where clause from query options
   */
  private buildWhereClause(
    options?: QueryOptions,
  ): FindOptionsWhere<Dataset> | FindOptionsWhere<Dataset>[] {
    const conditions: FindOptionsWhere<Dataset>[] = [];

    if (options?.search) {
      conditions.push({ name: ILike(`%${options.search}%`) });
    }

    if (options?.filters) {
      const filterConditions: FindOptionsWhere<Dataset> = {};

      for (const [key, value] of Object.entries(options.filters)) {
        if (key === 'name' && typeof value === 'string') {
          filterConditions.name = ILike(`%${value}%`);
        } else if (key === 'status' && typeof value === 'string') {
          filterConditions.status = value;
        } else if (key === 'schemaId' && typeof value === 'string') {
          filterConditions.schemaId = value;
        }
      }

      if (Object.keys(filterConditions).length > 0) {
        conditions.push(filterConditions);
      }
    }

    return conditions.length > 0 ? conditions : {};
  }

  /**
   * Find dataset by ID
   */
  async findById(id: string): Promise<Dataset | null> {
    return this.repository.findOne({
      where: { id },
      relations: ['schema'],
    });
  }

  /**
   * Find datasets by schema ID
   * Requirements: 6.1
   */
  async findBySchemaId(schemaId: string): Promise<Dataset[]> {
    return this.repository.find({
      where: { schemaId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Find dataset by table name
   * Requirements: 6.5
   */
  async findByTableName(tableName: string): Promise<Dataset | null> {
    return this.repository.findOne({
      where: { tableName },
      relations: ['schema'],
    });
  }

  /**
   * Update dataset by ID
   */
  async update(id: string, updates: Partial<Omit<Dataset, 'schema'>>): Promise<Dataset | null> {
    await this.repository.update(id, updates);
    return this.findById(id);
  }

  /**
   * Update row count for dataset
   */
  async updateRowCount(id: string, rowCount: number): Promise<void> {
    await this.repository.update(id, { rowCount });
  }

  /**
   * Increment row count for dataset
   */
  async incrementRowCount(id: string, increment: number): Promise<void> {
    await this.repository
      .createQueryBuilder()
      .update(Dataset)
      .set({ rowCount: () => `row_count + ${increment}` })
      .where('id = :id', { id })
      .execute();
  }

  /**
   * Delete dataset by ID
   */
  async delete(id: string): Promise<boolean> {
    const result = await this.repository.delete(id);
    return (result.affected ?? 0) > 0;
  }

  /**
   * Check if dataset exists by ID
   */
  async exists(id: string): Promise<boolean> {
    const count = await this.repository.count({ where: { id } });
    return count > 0;
  }

  /**
   * Check if table name is unique
   */
  async isTableNameUnique(tableName: string): Promise<boolean> {
    const count = await this.repository.count({ where: { tableName } });
    return count === 0;
  }

  /**
   * Find dataset by name
   */
  async findByName(name: string): Promise<Dataset | null> {
    return this.repository.findOne({
      where: { name },
      relations: ['schema'],
    });
  }

  /**
   * Check if dataset name is unique
   */
  async isNameUnique(name: string): Promise<boolean> {
    const count = await this.repository.count({ where: { name } });
    return count === 0;
  }

  /**
   * Count datasets by schema ID
   */
  async countBySchemaId(schemaId: string): Promise<number> {
    return this.repository.count({ where: { schemaId } });
  }

  /**
   * Get raw repository for advanced queries
   */
  getRepository(): Repository<Dataset> {
    return this.repository;
  }
}
