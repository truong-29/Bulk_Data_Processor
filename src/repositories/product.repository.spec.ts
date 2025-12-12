import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource, QueryRunner } from 'typeorm';
import { ProductRepository, CreateProductDto } from './product.repository';
import { Product } from '../entities';

describe('ProductRepository', () => {
  let repository: ProductRepository;
  let mockTypeOrmRepo: Partial<Repository<Product>>;
  let mockDataSource: Partial<DataSource>;
  let mockQueryRunner: Partial<QueryRunner>;

  const mockProduct: Product = {
    id: 'product-uuid-123',
    sessionId: 'session-uuid-123',
    name: 'Test Product',
    email: 'test@example.com',
    price: 99.99,
    category: 'Electronics',
    rawData: { original: 'data' },
    createdAt: new Date(),
    session: null as any,
  };

  beforeEach(async () => {
    mockQueryRunner = {
      connect: jest.fn().mockResolvedValue(undefined),
      startTransaction: jest.fn().mockResolvedValue(undefined),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn().mockResolvedValue(undefined),
      release: jest.fn().mockResolvedValue(undefined),
      manager: {
        save: jest.fn().mockResolvedValue([mockProduct]),
      } as any,
    };

    mockDataSource = {
      createQueryRunner: jest.fn().mockReturnValue(mockQueryRunner),
    };

    mockTypeOrmRepo = {
      find: jest.fn().mockResolvedValue([mockProduct]),
      count: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProductRepository,
        {
          provide: getRepositoryToken(Product),
          useValue: mockTypeOrmRepo,
        },
        {
          provide: DataSource,
          useValue: mockDataSource,
        },
      ],
    }).compile();

    repository = module.get<ProductRepository>(ProductRepository);
  });

  describe('bulkInsert', () => {
    it('should insert products using transaction', async () => {
      const products: CreateProductDto[] = [
        {
          sessionId: 'session-uuid-123',
          name: 'Product 1',
          email: 'test1@example.com',
          price: 10.99,
          category: 'Category A',
        },
        {
          sessionId: 'session-uuid-123',
          name: 'Product 2',
          email: 'test2@example.com',
          price: 20.99,
        },
      ];

      const result = await repository.bulkInsert(products);

      expect(mockDataSource.createQueryRunner).toHaveBeenCalled();
      expect(mockQueryRunner.connect).toHaveBeenCalled();
      expect(mockQueryRunner.startTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.manager?.save).toHaveBeenCalled();
      expect(mockQueryRunner.commitTransaction).toHaveBeenCalled();
      expect(mockQueryRunner.release).toHaveBeenCalled();
      expect(result).toEqual({ insertedCount: 2, success: true });
    });

    it('should return success with 0 count for empty array', async () => {
      const result = await repository.bulkInsert([]);

      expect(result).toEqual({ insertedCount: 0, success: true });
      expect(mockDataSource.createQueryRunner).not.toHaveBeenCalled();
    });

    it('should rollback transaction on error', async () => {
      // Create a new query runner with failing save
      const failingQueryRunner: Partial<QueryRunner> = {
        connect: jest.fn().mockResolvedValue(undefined),
        startTransaction: jest.fn().mockResolvedValue(undefined),
        commitTransaction: jest.fn().mockResolvedValue(undefined),
        rollbackTransaction: jest.fn().mockResolvedValue(undefined),
        release: jest.fn().mockResolvedValue(undefined),
        manager: {
          save: jest.fn().mockRejectedValue(new Error('DB Error')),
        } as any,
      };
      (mockDataSource.createQueryRunner as jest.Mock).mockReturnValue(failingQueryRunner);

      const products: CreateProductDto[] = [
        {
          sessionId: 'session-uuid-123',
          name: 'Product 1',
          email: 'test@example.com',
          price: 10.99,
        },
      ];

      await expect(repository.bulkInsert(products)).rejects.toThrow('DB Error');
      expect(failingQueryRunner.rollbackTransaction).toHaveBeenCalled();
      expect(failingQueryRunner.release).toHaveBeenCalled();
    });
  });

  describe('findBySessionId', () => {
    it('should find products by session ID', async () => {
      const result = await repository.findBySessionId('session-uuid-123');

      expect(mockTypeOrmRepo.find).toHaveBeenCalledWith({
        where: { sessionId: 'session-uuid-123' },
      });
      expect(result).toEqual([mockProduct]);
    });
  });

  describe('countBySessionId', () => {
    it('should count products by session ID', async () => {
      const result = await repository.countBySessionId('session-uuid-123');

      expect(mockTypeOrmRepo.count).toHaveBeenCalledWith({
        where: { sessionId: 'session-uuid-123' },
      });
      expect(result).toBe(1);
    });
  });
});
