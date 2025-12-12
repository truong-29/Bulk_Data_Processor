import { Module, Global, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { QueueService } from './queue.service';
import { WorkerService } from './worker.service';
import { AdaptiveWorkerService } from './adaptive-worker.service';
import { RepositoriesModule } from '../repositories';
import { ValidationModule } from '../validation';
import { WebSocketModule } from '../websocket/websocket.module';

/**
 * QueueModule
 * @description Module for BullMQ queue system with Redis connection
 * Requirements: 6.1, 6.3, 7.1, 7.2, 7.3, 7.4
 */
@Global()
@Module({
  imports: [
    ConfigModule,
    RepositoriesModule,
    ValidationModule,
    forwardRef(() => WebSocketModule),
  ],
  providers: [QueueService, WorkerService, AdaptiveWorkerService],
  exports: [QueueService, WorkerService, AdaptiveWorkerService],
})
export class QueueModule {}
