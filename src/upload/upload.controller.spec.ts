/**
 * Upload Controller Unit Tests
 * @description Tests for file upload, session status, and error retrieval endpoints
 * Requirements: 1.1, 1.5
 */

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { UploadStatus } from '../entities/upload-status.enum';
import {
  UploadSessionResponse,
  SessionStatusResponse,
  SessionErrorsResponse,
} from './upload.types';

describe('UploadController', () => {
  let controller: UploadController;
  let uploadService: jest.Mocked<UploadService>;

  const mockSessionId = '123e4567-e89b-12d3-a456-426614174000';

  const mockUploadResponse: UploadSessionResponse = {
    sessionId: mockSessionId,
    filename: 'test.csv',
    status: UploadStatus.PENDING,
    message: 'File upload started. Processing in background.',
  };

  const mockSessionStatus: SessionStatusResponse = {
    id: mockSessionId,
    filename: 'test.csv',
    totalRows: 1000,
    processedRows: 500,
    status: UploadStatus.PROCESSING,
    percentage: 50,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockSessionErrors: SessionErrorsResponse = {
    sessionId: mockSessionId,
    errors: [
      {
        id: 'error-1',
        rowNumber: 5,
        errorMessage: 'Invalid email format',
        rawData: { name: 'Test', email: 'invalid' },
        createdAt: new Date(),
      },
    ],
    totalErrors: 1,
  };

  beforeEach(async () => {
    const mockUploadService = {
      handleFileUpload: jest.fn(),
      getSessionStatus: jest.fn(),
      getSessionErrors: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UploadController],
      providers: [
        {
          provide: UploadService,
          useValue: mockUploadService,
        },
      ],
    }).compile();

    controller = module.get<UploadController>(UploadController);
    uploadService = module.get(UploadService);
  });

  describe('uploadFile', () => {
    it('should handle file upload and return session response', async () => {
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

      uploadService.handleFileUpload.mockResolvedValue(mockUploadResponse);

      const result = await controller.uploadFile(mockFile);

      expect(uploadService.handleFileUpload).toHaveBeenCalledWith(mockFile);
      expect(result).toEqual(mockUploadResponse);
      expect(result.sessionId).toBe(mockSessionId);
      expect(result.status).toBe(UploadStatus.PENDING);
    });

    it('should throw BadRequestException when no file is uploaded', async () => {
      await expect(controller.uploadFile(undefined as any)).rejects.toThrow(
        BadRequestException,
      );
      await expect(controller.uploadFile(null as any)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('getSessionStatus', () => {
    it('should return session status for valid session ID', async () => {
      uploadService.getSessionStatus.mockResolvedValue(mockSessionStatus);

      const result = await controller.getSessionStatus(mockSessionId);

      expect(uploadService.getSessionStatus).toHaveBeenCalledWith(mockSessionId);
      expect(result).toEqual(mockSessionStatus);
      expect(result.percentage).toBe(50);
    });

    it('should throw NotFoundException when session does not exist', async () => {
      uploadService.getSessionStatus.mockRejectedValue(
        new NotFoundException('Upload session not found'),
      );

      await expect(
        controller.getSessionStatus('non-existent-id'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getSessionErrors', () => {
    it('should return session errors for valid session ID', async () => {
      uploadService.getSessionErrors.mockResolvedValue(mockSessionErrors);

      const result = await controller.getSessionErrors(mockSessionId);

      expect(uploadService.getSessionErrors).toHaveBeenCalledWith(mockSessionId);
      expect(result).toEqual(mockSessionErrors);
      expect(result.totalErrors).toBe(1);
      expect(result.errors[0].rowNumber).toBe(5);
    });

    it('should return empty errors array when no errors exist', async () => {
      const emptyErrors: SessionErrorsResponse = {
        sessionId: mockSessionId,
        errors: [],
        totalErrors: 0,
      };
      uploadService.getSessionErrors.mockResolvedValue(emptyErrors);

      const result = await controller.getSessionErrors(mockSessionId);

      expect(result.errors).toHaveLength(0);
      expect(result.totalErrors).toBe(0);
    });

    it('should throw NotFoundException when session does not exist', async () => {
      uploadService.getSessionErrors.mockRejectedValue(
        new NotFoundException('Upload session not found'),
      );

      await expect(
        controller.getSessionErrors('non-existent-id'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
