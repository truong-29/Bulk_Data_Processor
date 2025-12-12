/**
 * Upload Service Unit Tests
 * @description Tests for upload service functionality
 * Requirements: 1.1, 1.5, 2.1, 2.2
 */

import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { UploadService } from './upload.service';
import { UploadSessionRepository } from '../repositories/upload-session.repository';
import { ImportErrorRepository } from '../repositories/import-error.repository';
import { StreamProcessorService } from '../stream/stream-processor.service';
import { QueueService } from '../queue/queue.service';
import { UploadStatus } from '../entities/upload-status.enum';

describe('UploadService', () => {
  let service: UploadService;
  let uploadSessionRepository: jest.Mocked<UploadSessionRepository>;
  let importErrorRepository: jest.Mocked<ImportErrorRepository>;
  let streamProcessorService: jest.Mocked<StreamProcessorService>;
  let queueService: jest.Mocked<QueueService>;

  const mockSessionId = '123e4567-e89b-12d3-a456-426614174000';

  const mockSession = {
    id: mockSessionId,
    filename: 'test.csv',
    totalRows: 1000,
    processedRows: 500,
    status: UploadStatus.PROCESSING,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockErrors = [
    {
      id: 'error-1',
      sessionId: mockSessionId,
      rowNumber: 5,
      errorMessage: 'Invalid email format',
      rawData: { name: 'Test', email: 'invalid' },
      createdAt: new Date(),
      session: null as any,
    },
  ];

  beforeEach(async () => {
    const mockUploadSessionRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      updateProgress: jest.fn(),
      updateStatus: jest.fn(),
      updateTotalRows: jest.fn(),
    };

    const mockImportErrorRepo = {
      findBySessionId: jest.fn(),
    };

    const mockStreamProcessor = {
      processFile: jest.fn(),
      on: jest.fn(),
      off: jest.fn(),
    };

    const mockQueueService = {
      addBatchJob: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UploadService,
        {
          provide: UploadSessionRepository,
          useValue: mockUploadSessionRepo,
        },
        {
          provide: ImportErrorRepository,
          useValue: mockImportErrorRepo,
        },
        {
          provide: StreamProcessorService,
          useValue: mockStreamProcessor,
        },
        {
          provide: QueueService,
          useValue: mockQueueService,
        },
      ],
    }).compile();

    service = module.get<UploadService>(UploadService);
    uploadSessionRepository = module.get(UploadSessionRepository);
    importErrorRepository = module.get(ImportErrorRepository);
    streamProcessorService = module.get(StreamProcessorService);
    queueService = module.get(QueueService);
  });

  describe('handleFileUpload', () => {
    it('should create upload session and start processing', async () => {
      const mockFile: Express.Multer.File = {
        fieldname: 'file',
        originalname: 'test.csv',
        encoding: '7bit',
        mimetype: 'text/csv',
        size: 1024,
        destination: './uploads',
        filename: 'test-uuid.csv',
        path: './uploads/test-uuid.csv',
        buffer: Buffer.from(''),
        stream: null as any,
      };

      const newSession = {
        ...mockSession,
        status: UploadStatus.PENDING,
        processedRows: 0,
        totalRows: 0,
      };

      uploadSessionRepository.create.mockResolvedValue(newSession);
      streamProcessorService.processFile.mockResolvedValue(undefined);

      const result = await service.handleFileUpload(mockFile);

      expect(uploadSessionRepository.create).toHaveBeenCalledWith({
        filename: 'test.csv',
      });
      expect(result.sessionId).toBe(mockSessionId);
      expect(result.filename).toBe('test.csv');
      expect(result.status).toBe(UploadStatus.PENDING);
    });
  });

  describe('getSessionStatus', () => {
    it('should return session status with percentage', async () => {
      uploadSessionRepository.findById.mockResolvedValue(mockSession);

      const result = await service.getSessionStatus(mockSessionId);

      expect(uploadSessionRepository.findById).toHaveBeenCalledWith(mockSessionId);
      expect(result.id).toBe(mockSessionId);
      expect(result.percentage).toBe(50);
      expect(result.processedRows).toBe(500);
      expect(result.totalRows).toBe(1000);
    });

    it('should return 0 percentage when totalRows is 0', async () => {
      const sessionWithZeroRows = { ...mockSession, totalRows: 0, processedRows: 0 };
      uploadSessionRepository.findById.mockResolvedValue(sessionWithZeroRows);

      const result = await service.getSessionStatus(mockSessionId);

      expect(result.percentage).toBe(0);
    });

    it('should throw NotFoundException when session not found', async () => {
      uploadSessionRepository.findById.mockResolvedValue(null);

      await expect(service.getSessionStatus('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getSessionErrors', () => {
    it('should return session errors', async () => {
      uploadSessionRepository.findById.mockResolvedValue(mockSession);
      importErrorRepository.findBySessionId.mockResolvedValue(mockErrors);

      const result = await service.getSessionErrors(mockSessionId);

      expect(uploadSessionRepository.findById).toHaveBeenCalledWith(mockSessionId);
      expect(importErrorRepository.findBySessionId).toHaveBeenCalledWith(mockSessionId);
      expect(result.sessionId).toBe(mockSessionId);
      expect(result.totalErrors).toBe(1);
      expect(result.errors[0].rowNumber).toBe(5);
    });

    it('should return empty errors when no errors exist', async () => {
      uploadSessionRepository.findById.mockResolvedValue(mockSession);
      importErrorRepository.findBySessionId.mockResolvedValue([]);

      const result = await service.getSessionErrors(mockSessionId);

      expect(result.errors).toHaveLength(0);
      expect(result.totalErrors).toBe(0);
    });

    it('should throw NotFoundException when session not found', async () => {
      uploadSessionRepository.findById.mockResolvedValue(null);

      await expect(service.getSessionErrors('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
