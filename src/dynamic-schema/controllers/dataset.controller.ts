import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Logger,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { v4 as uuidv4 } from 'uuid';
import { DatasetService } from '../services/dataset.service';
import { SchemaService } from '../services/schema.service';
import { TypeDetectionService } from '../services/type-detection.service';
import { WebSocketGateway } from '../../websocket/websocket.gateway';
import { Dataset } from '../entities/dataset.entity';
import {
  ImportOptions,
  QueryOptions,
  PaginatedResult,
  PreviewResponse,
} from '../dto';

/**
 * DatasetController
 * @description RESTful API endpoints cho dataset management
 * Requirements: 10.1, 10.2, 10.3
 */
@Controller('datasets')
export class DatasetController {
  private readonly logger = new Logger(DatasetController.name);

  constructor(
    private readonly datasetService: DatasetService,
    private readonly schemaService: SchemaService,
    private readonly typeDetectionService: TypeDetectionService,
    private readonly wsGateway: WebSocketGateway,
  ) {}

  /**
   * POST /datasets/preview - Preview file and get suggested schema
   * Requirements: 10.1
   */
  @Post('preview')
  @UseInterceptors(FileInterceptor('file'))
  async preview(
    @UploadedFile() file: Express.Multer.File,
  ): Promise<PreviewResponse> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    this.logger.log(`Previewing file: ${file.originalname}`);

    // Detect columns and get matching schemas
    const detectionResult = await this.schemaService.detectColumnsFromFile(
      file.buffer,
      file.originalname,
    );

    return {
      headers: detectionResult.headers,
      sampleData: detectionResult.sampleData,
      suggestedSchema: detectionResult.suggestedColumns,
      matchingSchemas: detectionResult.matchingSchemas,
    };
  }

  /**
   * POST /datasets - Create dataset with import (async with WebSocket progress)
   * Requirements: 10.2
   */
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body('options') optionsJson: string,
  ): Promise<{ sessionId: string; message: string }> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    if (!optionsJson) {
      throw new BadRequestException('Import options are required');
    }

    let options: ImportOptions;
    try {
      options = JSON.parse(optionsJson);
    } catch {
      throw new BadRequestException('Invalid import options JSON');
    }

    // Generate sessionId for WebSocket tracking
    const sessionId = uuidv4();

    this.logger.log(`Creating dataset: ${options.datasetName} with mode: ${options.mode}, sessionId: ${sessionId}`);

    // Parse file synchronously (fast operation)
    const fullParseResult = await this.typeDetectionService.parseBufferFull(
      file.buffer,
      file.originalname,
    );

    // Convert array data to objects
    const rows = fullParseResult.data.map((row) => {
      const obj: Record<string, unknown> = {};
      fullParseResult.headers.forEach((header, index) => {
        obj[header] = row[index];
      });
      return obj;
    });

    const totalRows = rows.length;

    // Emit initial progress
    this.wsGateway.emitProgress(sessionId, {
      sessionId,
      percentage: 0,
      processedRows: 0,
      totalRows,
      status: 'processing',
    });

    // Process import asynchronously with small delay to allow WebSocket connection
    setTimeout(async () => {
      try {
        const result = await this.datasetService.create(options, rows, (progress) => {
          // Emit progress updates via WebSocket
          this.wsGateway.emitProgress(sessionId, {
            sessionId,
            percentage: progress.percentage,
            processedRows: progress.current,
            totalRows: progress.total,
            status: 'processing',
          });
        });

        // Emit completion via statusChange event
        this.wsGateway.emitStatusChange(sessionId, {
          sessionId,
          percentage: 100,
          processedRows: result.totalRows,
          totalRows: result.totalRows,
          status: 'completed',
          datasetId: result.dataset.id,
        });

        this.logger.log(`Dataset created successfully: ${result.dataset.id}`);
      } catch (error) {
        // Emit failure via statusChange event
        this.wsGateway.emitStatusChange(sessionId, {
          sessionId,
          percentage: 0,
          processedRows: 0,
          totalRows,
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Import failed',
        });

        this.logger.error(`Dataset creation failed: ${error}`);
      }
    }, 500); // 500ms delay to allow WebSocket connection

    // Return sessionId immediately for WebSocket tracking
    return {
      sessionId,
      message: 'Import started. Track progress via WebSocket.',
    };
  }

  /**
   * POST /datasets/:id/append - Append data to existing dataset (async with WebSocket progress)
   * Requirements: 10.3
   */
  @Post(':id/append')
  @UseInterceptors(FileInterceptor('file'))
  async append(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<{ sessionId: string; message: string }> {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    // Generate sessionId for WebSocket tracking
    const sessionId = uuidv4();

    this.logger.log(`Appending data to dataset: ${id}, sessionId: ${sessionId}`);

    // Parse file synchronously (fast operation)
    const fullParseResult = await this.typeDetectionService.parseBufferFull(
      file.buffer,
      file.originalname,
    );

    // Convert array data to objects
    const rows = fullParseResult.data.map((row) => {
      const obj: Record<string, unknown> = {};
      fullParseResult.headers.forEach((header, index) => {
        obj[header] = row[index];
      });
      return obj;
    });

    const totalRows = rows.length;

    // Emit initial progress
    this.wsGateway.emitProgress(sessionId, {
      sessionId,
      percentage: 0,
      processedRows: 0,
      totalRows,
      status: 'processing',
    });

    // Process append asynchronously with small delay to allow WebSocket connection
    setTimeout(async () => {
      try {
        const result = await this.datasetService.append(id, rows, (progress) => {
          // Emit progress updates via WebSocket
          this.wsGateway.emitProgress(sessionId, {
            sessionId,
            percentage: progress.percentage,
            processedRows: progress.current,
            totalRows: progress.total,
            status: 'processing',
          });
        });

        // Emit completion via statusChange event
        this.wsGateway.emitStatusChange(sessionId, {
          sessionId,
          percentage: 100,
          processedRows: result.totalRows,
          totalRows: result.totalRows,
          status: 'completed',
          datasetId: result.dataset.id,
        });

        this.logger.log(`Data appended successfully to dataset: ${id}`);
      } catch (error) {
        // Emit failure via statusChange event
        this.wsGateway.emitStatusChange(sessionId, {
          sessionId,
          percentage: 0,
          processedRows: 0,
          totalRows,
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'Append failed',
        });

        this.logger.error(`Append failed: ${error}`);
      }
    }, 500); // 500ms delay to allow WebSocket connection

    // Return sessionId immediately for WebSocket tracking
    return {
      sessionId,
      message: 'Append started. Track progress via WebSocket.',
    };
  }

  /**
   * GET /datasets - Get paginated list of all datasets
   * Requirements: 6.1, 6.5
   */
  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: 'ASC' | 'DESC',
    @Query('search') search?: string,
    @Query('status') status?: string,
  ): Promise<PaginatedResult<Dataset>> {
    const options: QueryOptions = {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      sort,
      order,
      search,
      filters: status ? { status } : undefined,
    };
    return this.datasetService.findAll(options);
  }

  /**
   * GET /datasets/:id - Get dataset by ID
   * Requirements: 6.2
   */
  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<Dataset> {
    return this.datasetService.findOne(id);
  }

  /**
   * GET /datasets/:id/statistics - Get dataset statistics
   */
  @Get(':id/statistics')
  async getStatistics(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{
    rowCount: number;
    columnCount: number;
    tableName: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }> {
    return this.datasetService.getStatistics(id);
  }

  /**
   * GET /datasets/:id/can-append - Check if dataset can accept appended data
   */
  @Get(':id/can-append')
  async canAppend(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('columns') columnsJson?: string,
  ): Promise<{ canAppend: boolean }> {
    if (!columnsJson) {
      throw new BadRequestException('Columns query parameter is required');
    }

    let columns: string[];
    try {
      columns = JSON.parse(columnsJson);
    } catch {
      throw new BadRequestException('Invalid columns JSON');
    }

    const canAppend = await this.datasetService.canAppend(id, columns);
    return { canAppend };
  }

  /**
   * DELETE /datasets/:id - Delete dataset
   * Requirements: 6.3
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    this.logger.log(`Deleting dataset: ${id}`);
    await this.datasetService.delete(id);
  }
}
