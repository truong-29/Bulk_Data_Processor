import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Entities
import { DataSchema, Dataset } from './entities';

// Repositories
import { SchemaRepository, DatasetRepository } from './repositories';

// Services
import {
  TypeDetectionService,
  DynamicValidationService,
  DynamicTableService,
  SchemaMatchingService,
  SchemaService,
  DynamicDataService,
  DatasetService,
} from './services';

// Controllers
import {
  SchemaController,
  DatasetController,
  DataController,
  ExportController,
} from './controllers';

// WebSocket Module for progress tracking
import { WebSocketModule } from '../websocket/websocket.module';

/**
 * DynamicSchemaModule
 * @description Module chính cho Dynamic Schema Admin feature
 * Cung cấp khả năng:
 * - Upload file CSV/Excel và auto-detect schema
 * - Configure schema với validation rules
 * - Tạo dynamic PostgreSQL tables
 * - CRUD operations trên dynamic data
 * - Export data ra CSV/Excel
 * Requirements: All
 */
@Module({
  imports: [
    // Register entities với TypeORM
    TypeOrmModule.forFeature([DataSchema, Dataset]),
    // WebSocket for progress tracking
    WebSocketModule,
  ],
  controllers: [
    SchemaController,
    DatasetController,
    DataController,
    ExportController,
  ],
  providers: [
    // Repositories
    SchemaRepository,
    DatasetRepository,
    // Services
    TypeDetectionService,
    DynamicValidationService,
    DynamicTableService,
    SchemaMatchingService,
    SchemaService,
    DynamicDataService,
    DatasetService,
  ],
  exports: [
    // Export services để các module khác có thể sử dụng
    TypeDetectionService,
    DynamicValidationService,
    DynamicTableService,
    SchemaMatchingService,
    SchemaService,
    DynamicDataService,
    DatasetService,
    // Export repositories
    SchemaRepository,
    DatasetRepository,
  ],
})
export class DynamicSchemaModule {}
