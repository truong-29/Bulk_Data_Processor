import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DataSchema } from '../entities/data-schema.entity';
import { Dataset } from '../entities/dataset.entity';

/**
 * SchemaMatch interface - Kết quả matching schema
 * Requirements: 3.4
 */
export interface SchemaMatch {
  schemaId: string;
  schemaName: string;
  matchType: 'exact' | 'partial';
  matchPercentage: number;
  matchedColumns: string[];
  missingColumns: string[];
  extraColumns: string[];
  datasets: DatasetInfo[];
}

/**
 * DatasetInfo interface - Thông tin dataset ngắn gọn
 */
export interface DatasetInfo {
  id: string;
  name: string;
  rowCount: number;
  createdAt: Date;
}

/**
 * SchemaMatchingService
 * @description Service xử lý matching schema với file columns
 * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
 */
@Injectable()
export class SchemaMatchingService {
  constructor(
    @InjectRepository(DataSchema)
    private readonly schemaRepository: Repository<DataSchema>,
    @InjectRepository(Dataset)
    private readonly datasetRepository: Repository<Dataset>,
  ) {}

  /**
   * Tính phần trăm match giữa file columns và schema columns
   * Case-insensitive comparison
   * Requirements: 3.1, 3.2, 3.3
   */
  calculateMatchPercentage(
    fileColumns: string[],
    schemaColumns: string[],
  ): number {
    if (fileColumns.length === 0 || schemaColumns.length === 0) {
      return 0;
    }

    const normalizedFileColumns = fileColumns.map((col) => col.toLowerCase());
    const normalizedSchemaColumns = schemaColumns.map((col) =>
      col.toLowerCase(),
    );

    const matchedCount = normalizedFileColumns.filter((col) =>
      normalizedSchemaColumns.includes(col),
    ).length;

    // Match percentage based on schema columns (how many schema columns are in file)
    return Math.round((matchedCount / normalizedSchemaColumns.length) * 100);
  }

  /**
   * Tìm các columns matched, missing và extra
   * Requirements: 3.4
   */
  analyzeColumnDifferences(
    fileColumns: string[],
    schemaColumns: string[],
  ): {
    matchedColumns: string[];
    missingColumns: string[];
    extraColumns: string[];
  } {
    const normalizedFileColumns = fileColumns.map((col) => col.toLowerCase());
    const normalizedSchemaColumns = schemaColumns.map((col) =>
      col.toLowerCase(),
    );

    // Matched: columns có trong cả file và schema
    const matchedColumns = schemaColumns.filter((col) =>
      normalizedFileColumns.includes(col.toLowerCase()),
    );

    // Missing: columns có trong schema nhưng không có trong file
    const missingColumns = schemaColumns.filter(
      (col) => !normalizedFileColumns.includes(col.toLowerCase()),
    );

    // Extra: columns có trong file nhưng không có trong schema
    const extraColumns = fileColumns.filter(
      (col) => !normalizedSchemaColumns.includes(col.toLowerCase()),
    );

    return { matchedColumns, missingColumns, extraColumns };
  }

  /**
   * Tìm tất cả schemas matching với file columns
   * Requirements: 3.1, 3.2, 3.3, 3.4
   */
  async findMatchingSchemas(fileColumns: string[]): Promise<SchemaMatch[]> {
    if (fileColumns.length === 0) {
      return [];
    }

    const schemas = await this.schemaRepository.find();
    const matches: SchemaMatch[] = [];

    for (const schema of schemas) {
      const schemaColumnNames = schema.columns.map((col) => col.name);
      const matchPercentage = this.calculateMatchPercentage(
        fileColumns,
        schemaColumnNames,
      );

      // Chỉ include schemas có match >= 80%
      if (matchPercentage >= 80) {
        const { matchedColumns, missingColumns, extraColumns } =
          this.analyzeColumnDifferences(fileColumns, schemaColumnNames);

        const datasets = await this.getDatasetsForSchema(schema.id);

        matches.push({
          schemaId: schema.id,
          schemaName: schema.name,
          matchType: matchPercentage === 100 ? 'exact' : 'partial',
          matchPercentage,
          matchedColumns,
          missingColumns,
          extraColumns,
          datasets: datasets.map((d) => ({
            id: d.id,
            name: d.name,
            rowCount: d.rowCount,
            createdAt: d.createdAt,
          })),
        });
      }
    }

    // Sort by match percentage descending
    return matches.sort((a, b) => b.matchPercentage - a.matchPercentage);
  }

  /**
   * Lấy exact matches (100% match)
   * Requirements: 3.2
   */
  async getExactMatches(fileColumns: string[]): Promise<SchemaMatch[]> {
    const allMatches = await this.findMatchingSchemas(fileColumns);
    return allMatches.filter((match) => match.matchType === 'exact');
  }

  /**
   * Lấy partial matches (>= threshold% nhưng < 100%)
   * Requirements: 3.3
   */
  async getPartialMatches(
    fileColumns: string[],
    threshold: number = 80,
  ): Promise<SchemaMatch[]> {
    const allMatches = await this.findMatchingSchemas(fileColumns);
    return allMatches.filter(
      (match) =>
        match.matchType === 'partial' && match.matchPercentage >= threshold,
    );
  }

  /**
   * Lấy danh sách datasets cho một schema
   * Requirements: 3.5
   */
  async getDatasetsForSchema(schemaId: string): Promise<Dataset[]> {
    return this.datasetRepository.find({
      where: { schemaId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Kiểm tra xem có thể append data vào dataset không
   * File columns phải match 100% với schema columns
   * Requirements: 3.5
   */
  async canAppendToDataset(
    datasetId: string,
    fileColumns: string[],
  ): Promise<boolean> {
    const dataset = await this.datasetRepository.findOne({
      where: { id: datasetId },
      relations: ['schema'],
    });

    if (!dataset || !dataset.schema) {
      return false;
    }

    const schemaColumnNames = dataset.schema.columns.map((col) => col.name);
    const matchPercentage = this.calculateMatchPercentage(
      fileColumns,
      schemaColumnNames,
    );

    // Chỉ cho phép append khi match 100%
    return matchPercentage === 100;
  }
}
