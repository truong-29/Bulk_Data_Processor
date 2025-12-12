import * as fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as XLSX from 'xlsx';
import { TypeDetectionService, FileParseResult } from './type-detection.service';

/**
 * Property-Based Tests for File Parsing
 * **Feature: dynamic-schema-admin, Property 1: File Parsing Completeness**
 * **Validates: Requirements 1.1, 1.3**
 */
describe('File Parsing Property Tests', () => {
  let service: TypeDetectionService;
  let tempDir: string;

  beforeAll(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'file-parsing-test-'));
  });

  afterAll(() => {
    // Cleanup temp directory
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    service = new TypeDetectionService();
  });

  // Helper to create temp CSV file
  const createTempCsvFile = (headers: string[], rows: string[][]): string => {
    const escapeCsvField = (value: string): string => {
      if (value.includes(',') || value.includes('"') || value.includes('\n')) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value;
    };

    const headerLine = headers.map(escapeCsvField).join(',');
    const dataLines = rows.map((row) => row.map(escapeCsvField).join(','));
    const content = [headerLine, ...dataLines].join('\n');

    const filePath = path.join(tempDir, `test-${Date.now()}-${Math.random().toString(36).slice(2)}.csv`);
    fs.writeFileSync(filePath, content, 'utf8');
    return filePath;
  };

  // Helper to create temp Excel file
  const createTempExcelFile = (headers: string[], rows: unknown[][]): string => {
    const workbook = XLSX.utils.book_new();
    const data = [headers, ...rows];
    const worksheet = XLSX.utils.aoa_to_sheet(data);
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

    const filePath = path.join(tempDir, `test-${Date.now()}-${Math.random().toString(36).slice(2)}.xlsx`);
    XLSX.writeFile(workbook, filePath);
    return filePath;
  };

  // Arbitrary for generating valid header names
  const headerArb = fc
    .stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,19}$/)
    .filter((s) => s.length > 0);

  // Arbitrary for generating simple cell values (avoiding special chars that break CSV)
  const simpleCellValueArb = fc.oneof(
    fc.stringMatching(/^[a-zA-Z0-9 ]{0,50}$/),
    fc.integer({ min: -10000, max: 10000 }).map(String),
    fc.constantFrom('true', 'false'),
  );

  /**
   * Property 1: File Parsing Completeness
   * *For any* valid CSV or Excel file, parsing SHALL extract all headers correctly
   * and return at most 10 sample rows with the complete suggested schema structure.
   * **Validates: Requirements 1.1, 1.3**
   */
  describe('Property 1: File Parsing Completeness', () => {
    it('should extract all headers correctly from CSV files', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 1, maxLength: 10 }),
          fc.array(
            fc.array(simpleCellValueArb, { minLength: 1, maxLength: 10 }),
            { minLength: 1, maxLength: 15 },
          ),
          async (headers, rows) => {
            // Ensure unique headers
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            // Ensure rows have same length as headers
            const normalizedRows = rows.map((row) =>
              uniqueHeaders.map((_, i) => row[i] || ''),
            );

            const filePath = createTempCsvFile(uniqueHeaders, normalizedRows);

            try {
              const result = await service.parseFile(filePath);

              // Verify all headers are extracted
              expect(result.headers).toEqual(uniqueHeaders);

              // Verify sample data has at most 10 rows
              expect(result.sampleData.length).toBeLessThanOrEqual(10);

              // Verify suggested schema has same number of columns as headers
              expect(result.suggestedSchema.length).toBe(uniqueHeaders.length);

              // Verify each schema column has correct name
              result.suggestedSchema.forEach((col, i) => {
                expect(col.name).toBe(uniqueHeaders[i]);
              });

              return true;
            } finally {
              fs.unlinkSync(filePath);
            }
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should extract all headers correctly from Excel files', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 1, maxLength: 10 }),
          fc.array(
            fc.array(simpleCellValueArb, { minLength: 1, maxLength: 10 }),
            { minLength: 1, maxLength: 15 },
          ),
          async (headers, rows) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            const normalizedRows = rows.map((row) =>
              uniqueHeaders.map((_, i) => row[i] || ''),
            );

            const filePath = createTempExcelFile(uniqueHeaders, normalizedRows);

            try {
              const result = await service.parseFile(filePath);

              // Verify all headers are extracted
              expect(result.headers).toEqual(uniqueHeaders);

              // Verify sample data has at most 10 rows
              expect(result.sampleData.length).toBeLessThanOrEqual(10);

              // Verify suggested schema has same number of columns as headers
              expect(result.suggestedSchema.length).toBe(uniqueHeaders.length);

              return true;
            } finally {
              fs.unlinkSync(filePath);
            }
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should return at most 10 sample rows regardless of file size', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 2, maxLength: 5 }),
          fc.integer({ min: 1, max: 25 }),
          async (headers, rowCount) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            // Generate rows
            const rows = Array.from({ length: rowCount }, (_, i) =>
              uniqueHeaders.map((h) => `${h}_value_${i}`),
            );

            const filePath = createTempCsvFile(uniqueHeaders, rows);

            try {
              const result = await service.parseFile(filePath);

              // Sample data should be at most 10 rows
              expect(result.sampleData.length).toBeLessThanOrEqual(10);

              // If file has more than 10 rows, sample should be exactly 10
              if (rowCount > 10) {
                expect(result.sampleData.length).toBe(10);
              } else {
                expect(result.sampleData.length).toBe(rowCount);
              }

              return true;
            } finally {
              fs.unlinkSync(filePath);
            }
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should return complete suggested schema structure', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 1, maxLength: 8 }),
          async (headers) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            // Create simple data rows
            const rows = [
              uniqueHeaders.map(() => 'test_value'),
              uniqueHeaders.map(() => '123'),
            ];

            const filePath = createTempCsvFile(uniqueHeaders, rows);

            try {
              const result = await service.parseFile(filePath);

              // Verify schema structure completeness
              result.suggestedSchema.forEach((col) => {
                expect(col).toHaveProperty('name');
                expect(col).toHaveProperty('type');
                expect(col).toHaveProperty('required');
                expect(col).toHaveProperty('indexed');
                expect(typeof col.name).toBe('string');
                expect(typeof col.required).toBe('boolean');
                expect(typeof col.indexed).toBe('boolean');
              });

              return true;
            } finally {
              fs.unlinkSync(filePath);
            }
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('parseBuffer', () => {
    it('should parse CSV buffer correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 1, maxLength: 5 }),
          fc.array(
            fc.array(simpleCellValueArb, { minLength: 1, maxLength: 5 }),
            { minLength: 1, maxLength: 5 },
          ),
          async (headers, rows) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            const normalizedRows = rows.map((row) =>
              uniqueHeaders.map((_, i) => row[i] || ''),
            );

            // Create CSV content
            const escapeCsvField = (value: string): string => {
              if (value.includes(',') || value.includes('"') || value.includes('\n')) {
                return `"${value.replace(/"/g, '""')}"`;
              }
              return value;
            };

            const headerLine = uniqueHeaders.map(escapeCsvField).join(',');
            const dataLines = normalizedRows.map((row) =>
              row.map(escapeCsvField).join(','),
            );
            const content = [headerLine, ...dataLines].join('\n');
            const buffer = Buffer.from(content, 'utf8');

            const result = await service.parseBuffer(buffer, 'test.csv');

            expect(result.headers).toEqual(uniqueHeaders);
            expect(result.sampleData.length).toBeLessThanOrEqual(10);
            expect(result.suggestedSchema.length).toBe(uniqueHeaders.length);

            return true;
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should parse Excel buffer correctly', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(headerArb, { minLength: 1, maxLength: 5 }),
          fc.array(
            fc.array(simpleCellValueArb, { minLength: 1, maxLength: 5 }),
            { minLength: 1, maxLength: 5 },
          ),
          async (headers, rows) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            const normalizedRows = rows.map((row) =>
              uniqueHeaders.map((_, i) => row[i] || ''),
            );

            // Create Excel buffer
            const workbook = XLSX.utils.book_new();
            const data = [uniqueHeaders, ...normalizedRows];
            const worksheet = XLSX.utils.aoa_to_sheet(data);
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
            const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

            const result = await service.parseBuffer(buffer, 'test.xlsx');

            expect(result.headers).toEqual(uniqueHeaders);
            expect(result.sampleData.length).toBeLessThanOrEqual(10);
            expect(result.suggestedSchema.length).toBe(uniqueHeaders.length);

            return true;
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  /**
   * Property 3: UTF-8 Round Trip
   * *For any* string containing valid UTF-8 characters including special characters,
   * parsing and re-exporting SHALL preserve the original content exactly.
   * **Validates: Requirements 1.5**
   */
  describe('Property 3: UTF-8 Round Trip', () => {
    // Arbitrary for generating UTF-8 strings with special characters
    const utf8StringArb = fc.oneof(
      // Basic ASCII
      fc.stringMatching(/^[a-zA-Z0-9 ]{1,30}$/),
      // Vietnamese characters
      fc.constantFrom(
        'Xin chào',
        'Việt Nam',
        'Đà Nẵng',
        'Hồ Chí Minh',
        'Nguyễn Văn A',
        'Trần Thị B',
        'Phạm Đức C',
      ),
      // Chinese characters
      fc.constantFrom('你好', '中文', '北京', '上海', '深圳'),
      // Japanese characters
      fc.constantFrom('こんにちは', '東京', '大阪', 'ありがとう'),
      // Korean characters
      fc.constantFrom('안녕하세요', '서울', '부산', '감사합니다'),
      // Emojis
      fc.constantFrom('Hello 👋', 'Test 🎉', 'Data 📊', 'File 📁'),
      // Special characters
      fc.constantFrom(
        'Test & Data',
        'Price: $100',
        'Email: test@example.com',
        '50% off',
        'A/B Test',
        'C++ Code',
      ),
      // Accented characters
      fc.constantFrom(
        'Café',
        'Résumé',
        'Naïve',
        'Über',
        'Señor',
        'Façade',
      ),
    );

    // Arbitrary for generating valid header names (ASCII only for simplicity)
    const asciiHeaderArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,15}$/);

    it('should preserve UTF-8 characters in CSV round trip', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(asciiHeaderArb, { minLength: 1, maxLength: 3 }),
          fc.array(utf8StringArb, { minLength: 1, maxLength: 3 }),
          async (headers, values) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            // Filter out whitespace-only values as they would create empty CSV lines
            const nonWhitespaceValues = values.filter((v) => v.trim().length > 0);
            if (nonWhitespaceValues.length === 0) return true;

            // Create a single row with UTF-8 values
            const row = uniqueHeaders.map((_, i) => nonWhitespaceValues[i % nonWhitespaceValues.length]);

            // Create CSV content
            const escapeCsvField = (value: string): string => {
              if (
                value.includes(',') ||
                value.includes('"') ||
                value.includes('\n')
              ) {
                return `"${value.replace(/"/g, '""')}"`;
              }
              return value;
            };

            const headerLine = uniqueHeaders.map(escapeCsvField).join(',');
            const dataLine = row.map(escapeCsvField).join(',');
            const content = [headerLine, dataLine].join('\n');
            const buffer = Buffer.from(content, 'utf8');

            const result = await service.parseBuffer(buffer, 'test.csv');

            // Verify headers are preserved
            expect(result.headers).toEqual(uniqueHeaders);

            // Verify UTF-8 values are preserved in sample data
            expect(result.sampleData.length).toBe(1);
            const parsedRow = result.sampleData[0];
            row.forEach((originalValue, i) => {
              expect(parsedRow[i]).toBe(originalValue);
            });

            return true;
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should preserve UTF-8 characters in Excel round trip', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(asciiHeaderArb, { minLength: 1, maxLength: 3 }),
          fc.array(utf8StringArb, { minLength: 1, maxLength: 3 }),
          async (headers, values) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            // Create a single row with UTF-8 values
            const row = uniqueHeaders.map((_, i) => values[i % values.length]);

            // Create Excel buffer
            const workbook = XLSX.utils.book_new();
            const data = [uniqueHeaders, row];
            const worksheet = XLSX.utils.aoa_to_sheet(data);
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');
            const buffer = XLSX.write(workbook, {
              type: 'buffer',
              bookType: 'xlsx',
            });

            const result = await service.parseBuffer(buffer, 'test.xlsx');

            // Verify headers are preserved
            expect(result.headers).toEqual(uniqueHeaders);

            // Verify UTF-8 values are preserved in sample data
            expect(result.sampleData.length).toBe(1);
            const parsedRow = result.sampleData[0];
            row.forEach((originalValue, i) => {
              expect(parsedRow[i]).toBe(originalValue);
            });

            return true;
          },
        ),
        { numRuns: 50 },
      );
    });

    it('should handle mixed UTF-8 and ASCII content', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(asciiHeaderArb, { minLength: 2, maxLength: 4 }),
          async (headers) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length < 2) return true;

            // Create rows with mixed content
            const mixedValues = [
              'Hello World',
              'Xin chào Việt Nam',
              '你好世界',
              'Test 🎉 Data',
            ];

            const rows = [
              uniqueHeaders.map((_, i) => mixedValues[i % mixedValues.length]),
              uniqueHeaders.map(
                (_, i) => mixedValues[(i + 1) % mixedValues.length],
              ),
            ];

            // Create CSV content
            const escapeCsvField = (value: string): string => {
              if (
                value.includes(',') ||
                value.includes('"') ||
                value.includes('\n')
              ) {
                return `"${value.replace(/"/g, '""')}"`;
              }
              return value;
            };

            const headerLine = uniqueHeaders.map(escapeCsvField).join(',');
            const dataLines = rows.map((row) =>
              row.map(escapeCsvField).join(','),
            );
            const content = [headerLine, ...dataLines].join('\n');
            const buffer = Buffer.from(content, 'utf8');

            const result = await service.parseBuffer(buffer, 'test.csv');

            // Verify all rows are parsed correctly
            expect(result.sampleData.length).toBe(2);

            // Verify each value is preserved
            rows.forEach((originalRow, rowIndex) => {
              const parsedRow = result.sampleData[rowIndex];
              originalRow.forEach((originalValue, colIndex) => {
                expect(parsedRow[colIndex]).toBe(originalValue);
              });
            });

            return true;
          },
        ),
        { numRuns: 50 },
      );
    });
  });
});
