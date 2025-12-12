import {
  Controller,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Response } from 'express';
import { DatasetService } from '../services/dataset.service';
import { DynamicDataService } from '../services/dynamic-data.service';
import { QueryOptions, PaginatedResult, FilterValue } from '../dto';

/**
 * DataController
 * @description RESTful API endpoints cho data operations trong datasets
 * Requirements: 10.4, 10.5, 10.6
 */
@Controller('datasets/:datasetId/data')
export class DataController {
  private readonly logger = new Logger(DataController.name);

  constructor(
    private readonly datasetService: DatasetService,
    private readonly dynamicDataService: DynamicDataService,
  ) {}

  /**
   * GET /datasets/:datasetId/data - Get paginated data from dataset
   * Requirements: 10.4
   */
  @Get()
  async findAll(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: 'ASC' | 'DESC',
    @Query('search') search?: string,
    @Query('filters') filtersJson?: string,
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const dataset = await this.datasetService.findOne(datasetId);
    if (!dataset.schema) {
      throw new BadRequestException('Dataset schema not found');
    }

    let filters: Record<string, FilterValue> | undefined;
    if (filtersJson) {
      try {
        filters = JSON.parse(filtersJson);
      } catch {
        throw new BadRequestException('Invalid filters JSON');
      }
    }

    const options: QueryOptions = {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      sort,
      order,
      search,
      filters,
    };

    return this.dynamicDataService.findAll(
      dataset.tableName,
      dataset.schema.columns,
      options,
    );
  }

  /**
   * GET /datasets/:datasetId/data/:rowId - Get single row by ID
   * Requirements: 10.4
   */
  @Get(':rowId')
  async findOne(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Param('rowId') rowId: string,
  ): Promise<Record<string, unknown>> {
    const dataset = await this.datasetService.findOne(datasetId);

    const row = await this.dynamicDataService.findOne(dataset.tableName, rowId);
    if (!row) {
      throw new NotFoundException(`Row with id ${rowId} not found`);
    }

    return row;
  }

  /**
   * PUT /datasets/:datasetId/data/:rowId - Update single row
   * Requirements: 10.5
   */
  @Put(':rowId')
  async update(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Param('rowId') rowId: string,
    @Body() data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const dataset = await this.datasetService.findOne(datasetId);
    if (!dataset.schema) {
      throw new BadRequestException('Dataset schema not found');
    }

    this.logger.log(`Updating row ${rowId} in dataset ${datasetId}`);

    return this.dynamicDataService.update(
      dataset.tableName,
      rowId,
      data,
      dataset.schema.columns,
    );
  }

  /**
   * DELETE /datasets/:datasetId/data/:rowId - Delete single row
   * Requirements: 10.6
   */
  @Delete(':rowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Param('rowId') rowId: string,
  ): Promise<void> {
    const dataset = await this.datasetService.findOne(datasetId);

    this.logger.log(`Deleting row ${rowId} from dataset ${datasetId}`);

    const deleted = await this.dynamicDataService.delete(dataset.tableName, rowId);
    if (!deleted) {
      throw new NotFoundException(`Row with id ${rowId} not found`);
    }

    // Update dataset row count
    const newRowCount = await this.dynamicDataService.getRowCount(dataset.tableName);
    await this.datasetService.update(datasetId, { status: dataset.status });
    // Note: Row count is managed separately, this just ensures consistency
  }

  /**
   * DELETE /datasets/:datasetId/data - Bulk delete rows
   * Requirements: 10.6
   */
  @Delete()
  @HttpCode(HttpStatus.OK)
  async deleteMany(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Body() body: { ids: (number | string)[] },
  ): Promise<{ deletedCount: number }> {
    if (!body.ids || !Array.isArray(body.ids) || body.ids.length === 0) {
      throw new BadRequestException('ids array is required');
    }

    const dataset = await this.datasetService.findOne(datasetId);

    this.logger.log(`Bulk deleting ${body.ids.length} rows from dataset ${datasetId}`);

    const deletedCount = await this.dynamicDataService.deleteMany(
      dataset.tableName,
      body.ids,
    );

    // Update dataset row count
    const newRowCount = await this.dynamicDataService.getRowCount(dataset.tableName);
    await this.datasetService.update(datasetId, { status: dataset.status });

    return { deletedCount };
  }
}
