import * as fc from 'fast-check';
import { TypeDetectionService } from './type-detection.service';
import { ColumnType } from '../types';

/**
 * Property-Based Tests for TypeDetectionService
 * **Feature: dynamic-schema-admin, Property 2: Type Detection Consistency**
 * **Validates: Requirements 1.2**
 */
describe('TypeDetectionService Property Tests', () => {
  let service: TypeDetectionService;

  beforeEach(() => {
    service = new TypeDetectionService();
  });

  /**
   * Property 2: Type Detection Consistency
   * *For any* column of sample data containing values of a single known type,
   * the type detection algorithm SHALL return the correct type with confidence above threshold.
   * **Validates: Requirements 1.2**
   */
  describe('Property 2: Type Detection Consistency', () => {
    // Arbitrary for generating boolean values
    const booleanValueArb = fc.oneof(
      fc.boolean(),
      fc.constantFrom('true', 'false', 'True', 'False', 'TRUE', 'FALSE'),
      fc.constantFrom('yes', 'no', 'Yes', 'No', 'YES', 'NO'),
      fc.constantFrom('1', '0'),
    );

    // Arbitrary for generating integer values
    const integerValueArb = fc.oneof(
      fc.integer({ min: -1000000, max: 1000000 }),
      fc.integer({ min: -1000000, max: 1000000 }).map((n) => String(n)),
    );

    // Arbitrary for generating number (decimal) values
    const numberValueArb = fc.oneof(
      fc
        .float({ min: -1000000, max: 1000000, noNaN: true })
        .filter((n) => !Number.isInteger(n)),
      fc
        .float({ min: -1000000, max: 1000000, noNaN: true })
        .filter((n) => !Number.isInteger(n))
        .map((n) => n.toFixed(2)),
    );

    // Arbitrary for generating email values
    const emailValueArb = fc
      .tuple(
        fc.stringMatching(/^[a-z][a-z0-9]{2,10}$/),
        fc.stringMatching(/^[a-z]{2,8}$/),
        fc.constantFrom('com', 'org', 'net', 'io', 'co'),
      )
      .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);

    // Arbitrary for generating date values (YYYY-MM-DD format)
    const dateValueArb = fc
      .tuple(
        fc.integer({ min: 1990, max: 2030 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 28 }),
      )
      .map(
        ([year, month, day]) =>
          `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      );

    // Arbitrary for generating datetime values
    const datetimeValueArb = fc
      .tuple(
        dateValueArb,
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 59 }),
        fc.integer({ min: 0, max: 59 }),
      )
      .map(
        ([date, hour, min, sec]) =>
          `${date}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`,
      );

    // Arbitrary for generating string values (not matching other types)
    const stringValueArb = fc
      .string({ minLength: 1, maxLength: 100 })
      .filter((s) => {
        // Filter out values that could be detected as other types
        const trimmed = s.trim();
        if (trimmed === '') return false;
        if (['true', 'false', 'yes', 'no', '1', '0'].includes(trimmed.toLowerCase())) return false;
        if (!isNaN(Number(trimmed))) return false;
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return false;
        return true;
      });

    // Arbitrary for generating text values (> 255 chars)
    const textValueArb = fc.string({ minLength: 256, maxLength: 500 });

    it('should detect BOOLEAN type for boolean values', () => {
      fc.assert(
        fc.property(
          fc.array(booleanValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.BOOLEAN);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect INTEGER type for integer values', () => {
      fc.assert(
        fc.property(
          fc.array(integerValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.INTEGER);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect NUMBER type for decimal values', () => {
      fc.assert(
        fc.property(
          fc.array(numberValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.NUMBER);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect EMAIL type for email values', () => {
      fc.assert(
        fc.property(
          fc.array(emailValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.EMAIL);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect DATE type for date values', () => {
      fc.assert(
        fc.property(
          fc.array(dateValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.DATE);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect DATETIME type for datetime values', () => {
      fc.assert(
        fc.property(
          fc.array(datetimeValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.DATETIME);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect STRING type for string values', () => {
      fc.assert(
        fc.property(
          fc.array(stringValueArb, { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.STRING);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should detect TEXT type for long text values', () => {
      fc.assert(
        fc.property(
          fc.array(textValueArb, { minLength: 1, maxLength: 5 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.TEXT);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should have high confidence for homogeneous type arrays', () => {
      fc.assert(
        fc.property(
          fc.array(integerValueArb, { minLength: 3, maxLength: 10 }),
          (values) => {
            const detectedType = service.inferType(values);
            const confidence = service.calculateConfidence(values, detectedType);
            expect(confidence).toBeGreaterThanOrEqual(0.8);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should return STRING for empty arrays', () => {
      const result = service.inferType([]);
      expect(result).toBe(ColumnType.STRING);
    });

    it('should return STRING for arrays with only null/undefined/empty values', () => {
      fc.assert(
        fc.property(
          fc.array(fc.constantFrom(null, undefined, ''), { minLength: 1, maxLength: 10 }),
          (values) => {
            const result = service.inferType(values);
            expect(result).toBe(ColumnType.STRING);
          },
        ),
        { numRuns: 50 },
      );
    });
  });

  describe('detectColumnTypes', () => {
    it('should return correct number of column definitions', () => {
      fc.assert(
        fc.property(
          fc.array(fc.string({ minLength: 1, maxLength: 20 }), {
            minLength: 1,
            maxLength: 10,
          }),
          (headers) => {
            const uniqueHeaders = [...new Set(headers)];
            if (uniqueHeaders.length === 0) return true;

            const sampleData = [uniqueHeaders.map(() => 'test')];
            const result = service.detectColumnTypes(sampleData, uniqueHeaders);

            expect(result.length).toBe(uniqueHeaders.length);
            result.forEach((col, i) => {
              expect(col.name).toBe(uniqueHeaders[i]);
              expect(col.required).toBe(false);
              expect(col.indexed).toBe(false);
            });
            return true;
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
