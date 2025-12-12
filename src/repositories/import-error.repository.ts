import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ImportError } from '../entities';

/**
 * DTO for creating an import error
 */
export interface CreateImportErrorDto {
  sessionId: string;
  rowNumber: number;
  errorMessage: string;
  rawData?: Record<string, any>;
}

/**
 * ImportErrorRepository
 * @description Repository service for ImportError entity operations
 * Requirements: 2.4
 */
@Injectable()
export class ImportErrorRepository {
  constructor(
    @InjectRepository(ImportError)
    private readonly repository: Repository<ImportError>,
  ) {}

  /**
   * Create a single import error record
   */
  async create(dto: CreateImportErrorDto): Promise<ImportError> {
    const error = this.repository.create({
      sessionId: dto.sessionId,
      rowNumber: dto.rowNumber,
      errorMessage: dto.errorMessage,
      rawData: dto.rawData || null,
    });
    return this.repository.save(error);
  }

  /**
   * Bulk create import error records
   */
  async bulkCreate(errors: CreateImportErrorDto[]): Promise<void> {
    if (errors.length === 0) {
      return;
    }

    const entities = errors.map((dto) => {
      const error = new ImportError();
      error.sessionId = dto.sessionId;
      error.rowNumber = dto.rowNumber;
      error.errorMessage = dto.errorMessage;
      error.rawData = dto.rawData || null;
      return error;
    });

    await this.repository.save(entities);
  }

  /**
   * Find all import errors by session ID
   */
  async findBySessionId(sessionId: string): Promise<ImportError[]> {
    return this.repository.find({
      where: { sessionId },
      order: { rowNumber: 'ASC' },
    });
  }

  /**
   * Count errors by session ID
   */
  async countBySessionId(sessionId: string): Promise<number> {
    return this.repository.count({ where: { sessionId } });
  }
}
