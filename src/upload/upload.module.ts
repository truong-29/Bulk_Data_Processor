/**
 * Upload Module
 * @description Module for file upload and processing
 * Requirements: 1.1, 1.5, 2.1, 2.2
 */

import { Module } from '@nestjs/common';
import { UploadController } from './upload.controller';
import { UploadService } from './upload.service';
import { RepositoriesModule } from '../repositories';
import { StreamModule } from '../stream';
import { QueueModule } from '../queue';

@Module({
  imports: [RepositoriesModule, StreamModule, QueueModule],
  controllers: [UploadController],
  providers: [UploadService],
  exports: [UploadService],
})
export class UploadModule {}
