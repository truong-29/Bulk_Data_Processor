import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UploadSession, UploadStatus } from '../entities';

/**
 * DTO for creating a new upload session
 */
export interface CreateSessionDto {
  filename: string;
  filePath?: string;
  totalRows?: number;
}

/**
 * UploadSessionRepository
 * @description Repository service for UploadSession entity operations
 * Requirements: 1.5, 3.3, 3.4, 3.5
 */
@Injectable()
export class UploadSessionRepository {
  constructor(
    @InjectRepository(UploadSession)
    private readonly repository: Repository<UploadSession>,
  ) {}

  /**
   * Create a new upload session with PENDING status
   */
  async create(dto: CreateSessionDto): Promise<UploadSession> {
    const session = this.repository.create({
      filename: dto.filename,
      filePath: dto.filePath,
      totalRows: dto.totalRows || 0,
      processedRows: 0,
      status: UploadStatus.PENDING,
    });
    return this.repository.save(session);
  }

  /**
   * Find an upload session by ID
   */
  async findById(id: string): Promise<UploadSession | null> {
    return this.repository.findOne({ where: { id } });
  }

  /**
   * Update the processed rows count for a session
   */
  async updateProgress(id: string, processedRows: number): Promise<void> {
    await this.repository.update(id, {
      processedRows,
      status: UploadStatus.PROCESSING,
    });
  }

  /**
   * Update the status of an upload session
   */
  async updateStatus(id: string, status: UploadStatus): Promise<void> {
    await this.repository.update(id, { status });
  }

  /**
   * Update total rows count for a session
   */
  async updateTotalRows(id: string, totalRows: number): Promise<void> {
    await this.repository.update(id, { totalRows });
  }

  /**
   * Increment processed rows by a given count
   */
  async incrementProcessedRows(id: string, count: number): Promise<void> {
    await this.repository
      .createQueryBuilder()
      .update(UploadSession)
      .set({
        processedRows: () => `processed_rows + ${count}`,
      })
      .where('id = :id', { id })
      .execute();
  }
}
