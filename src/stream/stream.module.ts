import { Module } from '@nestjs/common';
import { StreamProcessorService } from './stream-processor.service';
import { BatchService } from './batch.service';

@Module({
  providers: [StreamProcessorService, BatchService],
  exports: [StreamProcessorService, BatchService],
})
export class StreamModule {}
