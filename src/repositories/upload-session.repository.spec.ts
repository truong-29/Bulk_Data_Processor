import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UploadSessionRepository } from './upload-session.repository';
import { UploadSession, UploadStatus } from '../entities';

describe('UploadSessionRepository', () => {
  let repository: UploadSessionRepository;
  let mockTypeOrmRepo: Partial<Repository<UploadSession>>;

  const mockSession: UploadSession = {
    id: 'test-uuid-123',
    filename: 'test.csv',
    totalRows: 1000,
    processedRows: 0,
    status: UploadStatus.PENDING,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    mockTypeOrmRepo = {
      create: jest.fn().mockReturnValue(mockSession),
      save: jest.fn().mockResolvedValue(mockSession),
      findOne: jest.fn().mockResolvedValue(mockSession),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn().mockReturnValue({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadSessionRepository,
        {
          provide: getRepositoryToken(UploadSession),
          useValue: mockTypeOrmRepo,
        },
      ],
    }).compile();

    repository = module.get<UploadSessionRepository>(UploadSessionRepository);
  });

  describe('create', () => {
    it('should create a new session with PENDING status', async () => {
      const dto = { filename: 'test.csv', totalRows: 1000 };
      const result = await repository.create(dto);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith({
        filename: dto.filename,
        totalRows: dto.totalRows,
        processedRows: 0,
        status: UploadStatus.PENDING,
      });
      expect(mockTypeOrmRepo.save).toHaveBeenCalled();
      expect(result).toEqual(mockSession);
    });

    it('should default totalRows to 0 if not provided', async () => {
      const dto = { filename: 'test.csv' };
      await repository.create(dto);

      expect(mockTypeOrmRepo.create).toHaveBeenCalledWith({
        filename: dto.filename,
        totalRows: 0,
        processedRows: 0,
        status: UploadStatus.PENDING,
      });
    });
  });

  describe('findById', () => {
    it('should find a session by ID', async () => {
      const result = await repository.findById('test-uuid-123');

      expect(mockTypeOrmRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'test-uuid-123' },
      });
      expect(result).toEqual(mockSession);
    });

    it('should return null if session not found', async () => {
      mockTypeOrmRepo.findOne = jest.fn().mockResolvedValue(null);
      const result = await repository.findById('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('updateProgress', () => {
    it('should update processed rows and set status to PROCESSING', async () => {
      await repository.updateProgress('test-uuid-123', 500);

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith('test-uuid-123', {
        processedRows: 500,
        status: UploadStatus.PROCESSING,
      });
    });
  });

  describe('updateStatus', () => {
    it('should update session status', async () => {
      await repository.updateStatus('test-uuid-123', UploadStatus.COMPLETED);

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith('test-uuid-123', {
        status: UploadStatus.COMPLETED,
      });
    });
  });

  describe('updateTotalRows', () => {
    it('should update total rows count', async () => {
      await repository.updateTotalRows('test-uuid-123', 5000);

      expect(mockTypeOrmRepo.update).toHaveBeenCalledWith('test-uuid-123', {
        totalRows: 5000,
      });
    });
  });

  describe('incrementProcessedRows', () => {
    it('should increment processed rows by count', async () => {
      await repository.incrementProcessedRows('test-uuid-123', 100);

      expect(mockTypeOrmRepo.createQueryBuilder).toHaveBeenCalled();
    });
  });
});
