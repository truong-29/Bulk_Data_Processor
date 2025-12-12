import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Logger,
} from '@nestjs/common';
import { SchemaService } from '../services/schema.service';
import {
  CreateSchemaDto,
  UpdateSchemaDto,
  PaginationOptions,
  PaginatedResult,
} from '../dto';
import { DataSchema } from '../entities/data-schema.entity';

/**
 * SchemaController
 * @description RESTful API endpoints cho schema management
 * Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6
 */
@Controller('schemas')
export class SchemaController {
  private readonly logger = new Logger(SchemaController.name);

  constructor(private readonly schemaService: SchemaService) {}

  /**
   * POST /schemas - Create a new schema
   * Requirements: 9.1
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createSchemaDto: CreateSchemaDto): Promise<DataSchema> {
    this.logger.log(`Creating schema: ${createSchemaDto.name}`);
    return this.schemaService.create(createSchemaDto);
  }

  /**
   * GET /schemas - Get paginated list of all schemas
   * Requirements: 9.2
   */
  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: 'ASC' | 'DESC',
  ): Promise<PaginatedResult<DataSchema>> {
    const options: PaginationOptions = {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      sort,
      order,
    };
    return this.schemaService.findAll(options);
  }

  /**
   * GET /schemas/templates - Get all template schemas
   */
  @Get('templates')
  async findTemplates(): Promise<DataSchema[]> {
    return this.schemaService.findTemplates();
  }

  /**
   * GET /schemas/search - Search schemas by name pattern
   */
  @Get('search')
  async searchByName(@Query('name') name: string): Promise<DataSchema[]> {
    if (!name) {
      return [];
    }
    return this.schemaService.findByNameLike(name);
  }

  /**
   * GET /schemas/check-name - Check if schema name already exists
   */
  @Get('check-name')
  async checkNameExists(
    @Query('name') name: string,
  ): Promise<{ exists: boolean }> {
    if (!name) {
      return { exists: false };
    }
    const exists = await this.schemaService.nameExists(name);
    return { exists };
  }

  /**
   * GET /schemas/:id - Get schema by ID
   * Requirements: 9.3
   */
  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<DataSchema> {
    return this.schemaService.findOne(id);
  }

  /**
   * GET /schemas/:id/datasets - Get datasets using this schema
   */
  @Get(':id/datasets')
  async getDatasets(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ id: string; name: string; rowCount: number }[]> {
    // Verify schema exists
    await this.schemaService.findOne(id);
    return this.schemaService.getDatasets(id);
  }

  /**
   * GET /schemas/:id/can-delete - Check if schema can be deleted
   */
  @Get(':id/can-delete')
  async canDelete(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<{ canDelete: boolean; datasetCount?: number }> {
    // Verify schema exists
    await this.schemaService.findOne(id);
    const canDelete = await this.schemaService.canDelete(id);
    if (!canDelete) {
      const datasets = await this.schemaService.getDatasets(id);
      return { canDelete: false, datasetCount: datasets.length };
    }
    return { canDelete: true };
  }

  /**
   * PUT /schemas/:id - Update schema by ID
   * Requirements: 9.4
   */
  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateSchemaDto: UpdateSchemaDto,
  ): Promise<DataSchema> {
    this.logger.log(`Updating schema: ${id}`);
    return this.schemaService.update(id, updateSchemaDto);
  }

  /**
   * DELETE /schemas/:id - Delete schema by ID
   * Requirements: 9.5, 9.6
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    this.logger.log(`Deleting schema: ${id}`);
    await this.schemaService.delete(id);
  }
}
