/**
 * Upload Controller
 * @description REST API controller for file upload operations
 * Requirements: 1.1, 1.5
 */

import {
  Controller,
  Post,
  Get,
  Param,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { UploadService } from './upload.service';
import {
  UploadSessionResponse,
  SessionStatusResponse,
  SessionErrorsResponse,
} from './upload.types';

// Allowed file extensions
const ALLOWED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

// Multer configuration
const multerConfig = {
  storage: diskStorage({
    destination: './uploads',
    filename: (req, file, callback) => {
      const uniqueSuffix = randomUUID();
      const ext = extname(file.originalname);
      callback(null, `${uniqueSuffix}${ext}`);
    },
  }),
  fileFilter: (
    req: any,
    file: Express.Multer.File,
    callback: (error: Error | null, acceptFile: boolean) => void,
  ) => {
    const ext = extname(file.originalname).toLowerCase();
    if (ALLOWED_EXTENSIONS.includes(ext)) {
      callback(null, true);
    } else {
      callback(
        new BadRequestException(
          `Invalid file type. Only ${ALLOWED_EXTENSIONS.join(', ')} files are accepted.`,
        ),
        false,
      );
    }
  },
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit
  },
};

@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  /**
   * POST /upload - Handle file upload
   * Requirements: 1.1
   */
  @Post()
  @UseInterceptors(FileInterceptor('file', multerConfig))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<UploadSessionResponse> {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    return this.uploadService.handleFileUpload(file);
  }

  /**
   * GET /upload/:sessionId - Get session status
   * Requirements: 1.5
   */
  @Get(':sessionId')
  async getSessionStatus(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<SessionStatusResponse> {
    return this.uploadService.getSessionStatus(sessionId);
  }

  /**
   * GET /upload/:sessionId/errors - Get session errors
   * Requirements: 2.4
   */
  @Get(':sessionId/errors')
  async getSessionErrors(
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<SessionErrorsResponse> {
    return this.uploadService.getSessionErrors(sessionId);
  }
}
