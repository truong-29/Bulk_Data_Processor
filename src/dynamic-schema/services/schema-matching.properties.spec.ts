import * as fc from 'fast-check';
import { SchemaMatchingService } from './schema-matching.service';

/**
 * Property-Based Tests for SchemaMatchingService
 * **Feature: dynamic-schema-admin, Property 6: Schema Matching Accuracy**
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
 */
describe('SchemaMatchingService Property Tests', () => {
  /**
   * Property 6: Schema Matching Accuracy
   * *For any* set of file columns and existing schemas, the matching algorithm
   * SHALL correctly calculate match percentages and classify matches as exact (100%) or partial (≥80%).
   * **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
   */
  describe('Property 6: Schema Matching Accuracy', () => {
    // Arbitrary for generating valid column names
    const columnNameArb = fc.stringMatching(/^[a-z][a-z0-9_]{2,20}$/);

    // Arbitrary for generating array of unique column names
    const uniqueColumnsArb = fc
      .array(columnNameArb, { minLength: 1, maxLength: 10 })
      .map((cols) => [...new Set(cols)])
      .filter((cols) => cols.length >= 1);

    describe('calculateMatchPercentage', () => {
      // Create a mock service instance for testing pure functions
      let service: SchemaMatchingService;

      beforeEach(() => {
        // Create service with null repositories since we're testing pure functions
        service = new SchemaMatchingService(null as any, null as any);
      });

      it('should return 100% when file columns exactly match schema columns', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const result = service.calculateMatchPercentage(columns, columns);
            expect(result).toBe(100);
          }),
          { numRuns: 100 },
        );
      });

      it('should return 100% when file columns match schema columns case-insensitively', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const upperCaseColumns = columns.map((c) => c.toUpperCase());
            const result = service.calculateMatchPercentage(
              upperCaseColumns,
              columns,
            );
            expect(result).toBe(100);
          }),
          { numRuns: 100 },
        );
      });

      it('should return 0% when no columns match', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, uniqueColumnsArb, (cols1, cols2) => {
            // Ensure no overlap by prefixing
            const fileColumns = cols1.map((c) => `file_${c}`);
            const schemaColumns = cols2.map((c) => `schema_${c}`);
            const result = service.calculateMatchPercentage(
              fileColumns,
              schemaColumns,
            );
            expect(result).toBe(0);
          }),
          { numRuns: 100 },
        );
      });

      it('should return 0% when either array is empty', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            expect(service.calculateMatchPercentage([], columns)).toBe(0);
            expect(service.calculateMatchPercentage(columns, [])).toBe(0);
            expect(service.calculateMatchPercentage([], [])).toBe(0);
          }),
          { numRuns: 50 },
        );
      });

      it('should calculate correct percentage for partial matches', () => {
        fc.assert(
          fc.property(
            uniqueColumnsArb.filter((cols) => cols.length >= 2),
            fc.integer({ min: 1, max: 10 }),
            (schemaColumns, extraCount) => {
              // Take subset of schema columns for file
              const matchCount = Math.max(
                1,
                Math.floor(schemaColumns.length / 2),
              );
              const fileColumns = schemaColumns.slice(0, matchCount);

              const result = service.calculateMatchPercentage(
                fileColumns,
                schemaColumns,
              );
              const expectedPercentage = Math.round(
                (matchCount / schemaColumns.length) * 100,
              );

              expect(result).toBe(expectedPercentage);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should return percentage between 0 and 100 inclusive', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, uniqueColumnsArb, (cols1, cols2) => {
            const result = service.calculateMatchPercentage(cols1, cols2);
            expect(result).toBeGreaterThanOrEqual(0);
            expect(result).toBeLessThanOrEqual(100);
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('analyzeColumnDifferences', () => {
      let service: SchemaMatchingService;

      beforeEach(() => {
        service = new SchemaMatchingService(null as any, null as any);
      });

      it('should correctly identify matched columns', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const result = service.analyzeColumnDifferences(columns, columns);
            expect(result.matchedColumns.length).toBe(columns.length);
            expect(result.missingColumns.length).toBe(0);
            expect(result.extraColumns.length).toBe(0);
          }),
          { numRuns: 100 },
        );
      });

      it('should correctly identify missing columns', () => {
        fc.assert(
          fc.property(
            uniqueColumnsArb.filter((cols) => cols.length >= 2),
            (schemaColumns) => {
              const fileColumns = schemaColumns.slice(
                0,
                Math.floor(schemaColumns.length / 2),
              );
              const result = service.analyzeColumnDifferences(
                fileColumns,
                schemaColumns,
              );

              // Missing columns should be those in schema but not in file
              const expectedMissing = schemaColumns.filter(
                (col) =>
                  !fileColumns
                    .map((c) => c.toLowerCase())
                    .includes(col.toLowerCase()),
              );
              expect(result.missingColumns.length).toBe(expectedMissing.length);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should correctly identify extra columns', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, uniqueColumnsArb, (cols1, cols2) => {
            // Ensure extra columns by prefixing
            const fileColumns = [...cols1, ...cols2.map((c) => `extra_${c}`)];
            const schemaColumns = cols1;

            const result = service.analyzeColumnDifferences(
              fileColumns,
              schemaColumns,
            );

            // Extra columns should be those in file but not in schema
            expect(result.extraColumns.length).toBe(cols2.length);
          }),
          { numRuns: 100 },
        );
      });

      it('should handle case-insensitive matching for differences', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const upperCaseColumns = columns.map((c) => c.toUpperCase());
            const result = service.analyzeColumnDifferences(
              upperCaseColumns,
              columns,
            );

            // All should match despite case difference
            expect(result.matchedColumns.length).toBe(columns.length);
            expect(result.missingColumns.length).toBe(0);
            expect(result.extraColumns.length).toBe(0);
          }),
          { numRuns: 100 },
        );
      });

      it('should preserve original column names in results', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const result = service.analyzeColumnDifferences(columns, columns);

            // Matched columns should preserve schema column names
            result.matchedColumns.forEach((col) => {
              expect(columns).toContain(col);
            });
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('Match Classification', () => {
      let service: SchemaMatchingService;

      beforeEach(() => {
        service = new SchemaMatchingService(null as any, null as any);
      });

      it('should classify 100% match as exact', () => {
        fc.assert(
          fc.property(uniqueColumnsArb, (columns) => {
            const percentage = service.calculateMatchPercentage(
              columns,
              columns,
            );
            const matchType = percentage === 100 ? 'exact' : 'partial';
            expect(matchType).toBe('exact');
          }),
          { numRuns: 100 },
        );
      });

      it('should classify >= 80% but < 100% as partial', () => {
        fc.assert(
          fc.property(
            // Generate schema with 5 columns
            fc.array(columnNameArb, { minLength: 5, maxLength: 5 }).map(
              (cols) => [...new Set(cols)],
            ),
            (schemaColumns) => {
              if (schemaColumns.length < 5) return true; // Skip if not enough unique columns

              // Take 4 out of 5 columns (80%)
              const fileColumns = schemaColumns.slice(0, 4);
              const percentage = service.calculateMatchPercentage(
                fileColumns,
                schemaColumns,
              );

              expect(percentage).toBe(80);
              const matchType = percentage === 100 ? 'exact' : 'partial';
              expect(matchType).toBe('partial');
              return true;
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should not classify < 80% as valid match', () => {
        fc.assert(
          fc.property(
            // Generate schema with 10 columns
            fc.array(columnNameArb, { minLength: 10, maxLength: 10 }).map(
              (cols) => [...new Set(cols)],
            ),
            (schemaColumns) => {
              if (schemaColumns.length < 10) return true; // Skip if not enough unique columns

              // Take 7 out of 10 columns (70%)
              const fileColumns = schemaColumns.slice(0, 7);
              const percentage = service.calculateMatchPercentage(
                fileColumns,
                schemaColumns,
              );

              expect(percentage).toBe(70);
              // This should NOT be considered a valid match (< 80%)
              expect(percentage).toBeLessThan(80);
              return true;
            },
          ),
          { numRuns: 100 },
        );
      });
    });
  });
});
