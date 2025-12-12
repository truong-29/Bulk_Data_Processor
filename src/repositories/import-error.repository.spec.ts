import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ImportErrorRepository,
  CreateImportErrorDto,
} from './import-error.repository';
import { ImportError } from '../entities';

describe('ImportErrorRepository', () => {
  let repository: ImportErrorRepository;
  let mockTypeOrmRepo: Partial<Repository<ImportError>>;

  const mockError: ImportError = {
    id: 'error-uuid-123',
    sessionId: 'session-uuid-123',
    rowNumber: 5,
    errorMessage: 'Invalid email format',
    rawData: { email: 'invalid-email' },
    createdAt: new Date(),
    session: null as any,
  };

  beforeEach(async () => {
    mockTypeOrmRepo = {
      create: jest.fn().mockReturnValue(mockError),
      save: jest.fn().mockResolvedValue(mockError),
      find: jest.fn().mockResolvedValue([mockError]),
      count: jest.fn().mockResolvedValue(1),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImportErrorRepository,
        {
          provide: getRepositoryToken(ImportError),
          useValue: mockTypeOrmRepo,
        },
      ],
    }).compile();

    repository = module.get<ImportErrorRepository>(ImportErrorRepository);
  });

  describe('create', () => {
    it('should create a single import error', async () => {
      const dto: CreateImportErrorDto = {
        sessionId: 'session-uuid-123',
        rowNumber: 5,
        errorMessage: 'Invalid email format',
        rawData: { email: 'invalid-email' },
      };

      const result = await repository.create(dto);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith({
        sessionId: dto.sessionId,
        rowNumber: dto.rowNumber,
        errorMessage: dto.errorMessage,
        rawData: dto.rawData,
      });
      expect(mockTypeOrmRepo.save).toHaveBeenCalled();
      expect(result).toEqual(mockError);
    });

    it('should handle null rawData', async () => {
      const dto: CreateImportErrorDto = {
        sessionId: 'session-uuid-123',
        rowNumber: 5,
        errorMessage: 'Required field empty',
      };

      await repository.create(dto);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith({
        sessionId: dto.sessionId,
        rowNumber: dto.rowNumber,
        errorMessage: dto.errorMessage,
        rawData: null,
      });
    });
  });

  describe('bulkCreate', () => {
    it('should bulk create import errors', async () => {
      const errors: CreateImportErrorDto[] = [
        {
          sessionId: 'session-uuid-123',
          rowNumber: 1,
          errorMessage: 'Error 1',
          rawData: { field: 'value1' },
        },
        {
          sessionId: 'session-uuid-123',
          rowNumber: 2,
          errorMessage: 'Error 2',
          rawData: { field: 'value2' },
        },
      ];

      await repository.bulkCreate(errors);

      expect(mockTypeOrmRepo.save).toHaveBeenCalled();
    });

    it('should not call save for empty array', async () => {
      await repository.bulkCreate([]);

      expect(mockTypeOrmRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('findBySessionId', () => {
    it('should find errors by session ID ordered by row number', async () => {
      const result = await repository.findBySessionId('session-uuid-123');

      expect(mockTypeOrmRepo.find).toHaveBeenCalledWith({
        where: { sessionId: 'session-uuid-123' },
        order: { rowNumber: 'ASC' },
      });
      expect(result).toEqual([mockError]);
    });
  });

  describe('countBySessionId', () => {
    it('should count errors by session ID', async () => {
      const result = await repository.countBySessionId('session-uuid-123');

      expect(mockTypeOrmRepo.count).toHaveBeenCalledWith({
        where: { sessionId: 'session-uuid-123' },
      });
      expect(result).toBe(1);
    });
  });
});
