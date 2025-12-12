import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  ParseUUIDPipe,
  Logger,
  BadRequestException,
} from '@nestjs/common';
import { Response } from 'express';
import { DatasetService } from '../services/dataset.service';
import { DynamicDataService } from '../services/dynamic-data.service';
import { QueryOptions, FilterValue } from '../dto';

/**
 * ExportController
 * @description API endpoint cho export data từ datasets
 * Requirements: 6.4, 8.6
 */
@Controller('datasets/:datasetId/export')
export class ExportController {
  private readonly logger = new Logger(ExportController.name);

  constructor(
    private readonly datasetService: DatasetService,
    private readonly dynamicDataService: DynamicDataService,
  ) {}

  /**
   * GET /datasets/:datasetId/export - Export dataset data
   * Requirements: 6.4, 8.6
   */
  @Get()
  async exportData(
    @Param('datasetId', ParseUUIDPipe) datasetId: string,
    @Res() res: Response,
    @Query('format') format: 'csv' | 'xlsx' = 'csv',
    @Query('sort') sort?: string,
    @Query('order') order?: 'ASC' | 'DESC',
    @Query('search') search?: string,
    @Query('filters') filtersJson?: string,
  ): Promise<void> {
    const dataset = await this.datasetService.findOne(datasetId);
    if (!dataset.schema) {
      throw new BadRequestException('Dataset schema not found');
    }

    // Validate format
    if (!['csv', 'xlsx'].includes(format)) {
      throw new BadRequestException('Format must be "csv" or "xlsx"');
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
      sort,
      order,
      search,
      filters,
    };

    this.logger.log(`Exporting dataset ${datasetId} as ${format}`);

    const buffer = await this.dynamicDataService.exportData(
      dataset.tableName,
      dataset.schema.columns,
      format,
      options,
    );

    // Set response headers
    const filename = `${dataset.name.replace(/[^a-zA-Z0-9]/g, '_')}_export.${format}`;
    const contentType =
      format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  }
}
