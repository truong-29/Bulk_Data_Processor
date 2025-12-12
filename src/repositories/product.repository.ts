import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Product } from '../entities';

/**
 * DTO for creating a product
 */
export interface CreateProductDto {
  sessionId: string;
  name: string;
  email: string;
  price: number;
  category?: string;
  rawData?: Record<string, any>;
}

/**
 * Result of bulk insert operation
 */
export interface BulkInsertResult {
  insertedCount: number;
  success: boolean;
}

/**
 * ProductRepository
 * @description Repository service for Product entity operations
 * Requirements: 2.5, 3.1
 */
@Injectable()
export class ProductRepository {
  constructor(
    @InjectRepository(Product)
    private readonly repository: Repository<Product>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Bulk insert products using a transaction for atomicity
   * Requirements: 3.1 - Use database transactions to ensure atomicity
   */
  async bulkInsert(products: CreateProductDto[]): Promise<BulkInsertResult> {
    if (products.length === 0) {
      return { insertedCount: 0, success: true };
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const entities = products.map((dto) => {
        const product = new Product();
        product.sessionId = dto.sessionId;
        product.name = dto.name;
        product.email = dto.email;
        product.price = dto.price;
        product.category = dto.category || null;
        product.rawData = dto.rawData || null;
        return product;
      });

      await queryRunner.manager.save(Product, entities);
      await queryRunner.commitTransaction();

      return { insertedCount: products.length, success: true };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Find all products by session ID
   */
  async findBySessionId(sessionId: string): Promise<Product[]> {
    return this.repository.find({ where: { sessionId } });
  }

  /**
   * Count products by session ID
   */
  async countBySessionId(sessionId: string): Promise<number> {
    return this.repository.count({ where: { sessionId } });
  }
}
