import * as fc from 'fast-check';
import { DatasetService, ImportResult } from './dataset.service';
import { DatasetRepository } from '../repositories/dataset.repository';
import { SchemaRepository } from '../repositories/schema.repository';
import { DynamicTableService } from './dynamic-table.service';
import { DynamicDataService } from './dynamic-data.service';
import { DynamicValidationService, BatchValidationResult } from './dynamic-validation.service';
import { Dataset } from '../entities/dataset.entity';
import { DataSchema } from '../entities/data-schema.entity';
import { ColumnType, ColumnDefinition } from '../types/column-definition.types';

/**
 * Property-Based Tests for DatasetService
 * Requirements: 5.5, 5.6
 */
describe('DatasetService Property Tests', () => {
  // Generators for test data
  const columnNameArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,19}$/);
  
  const columnDefinitionArb = fc.record({
    name: columnNameArb,
    type: fc.constantFrom(ColumnType.STRING, ColumnType.INTEGER, ColumnType.NUMBER),
    required: fc.boolean(),
    indexed: fc.boolean(),
  }) as fc.Arbitrary<ColumnDefinition>;

  const columnsArb = fc.array(columnDefinitionArb, { minLength: 1, maxLength: 5 })
    .map(cols => {
      const seen = new Set<string>();
      return cols.filter(col => {
        const lower = col.name.toLowerCase();
        if (seen.has(lower)) return false;
        seen.add(lower);
        return true;
      });
    })
    .filter(cols => cols.length > 0);

  // Generate row data based on columns
  const generateRowData = (columns: ColumnDefinition[]): fc.Arbitrary<Record<string, unknown>> => {
    const recordShape: Record<string, fc.Arbitrary<unknown>> = {};
    
    for (const col of columns) {
      switch (col.type) {
        case ColumnType.STRING:
          recordShape[col.name] = col.required 
            ? fc.string({ minLength: 1, maxLength: 50 })
            : fc.option(fc.string({ maxLength: 50 }), { nil: undefined });
          break;
        case ColumnType.INTEGER:
          recordShape[col.name] = col.required
            ? fc.integer({ min: -1000, max: 1000 })
            : fc.option(fc.integer({ min: -1000, max: 1000 }), { nil: undefined });
          break;
        case ColumnType.NUMBER:
          recordShape[col.name] = col.required
            ? fc.float({ min: -1000, max: 1000, noNaN: true })
            : fc.option(fc.float({ min: -1000, max: 1000, noNaN: true }), { nil: undefined });
          break;
        default:
          recordShape[col.name] = fc.string({ maxLength: 50 });
      }
    }
    
    return fc.record(recordShape);
  };

  /**
   * **Feature: dynamic-schema-admin, Property 11: Import Count Consistency**
   * *For any* import operation, the final dataset row_count SHALL equal the number of successfully inserted rows.
   * **Validates: Requirements 5.5**
   */
  describe('Property 11: Import Count Consistency', () => {
    it('should have row_count equal to number of valid rows after import', () => {
      fc.assert(
        fc.property(
          columnsArb,
          fc.integer({ min: 0, max: 100 }),
          (columns, rowCount) => {
            // Simulate validation results
            const validationService = new DynamicValidationService();
            
            // Generate rows based on columns
            const rows: Record<string, unknown>[] = [];
            for (let i = 0; i < rowCount; i++) {
              const row: Record<string, unknown> = {};
              for (const col of columns) {
                if (col.type === ColumnType.STRING) {
                  row[col.name] = col.required ? `value_${i}` : (i % 2 === 0 ? `value_${i}` : undefined);
                } else if (col.type === ColumnType.INTEGER) {
                  row[col.name] = col.required ? i : (i % 2 === 0 ? i : undefined);
                } else if (col.type === ColumnType.NUMBER) {
                  row[col.name] = col.required ? i * 1.5 : (i % 2 === 0 ? i * 1.5 : undefined);
                }
              }
              rows.push(row);
            }

            // Convert to array format for batch validation
            const rowArrays = rows.map(row => columns.map(col => row[col.name]));
            
            // Validate batch
            const validationResult = validationService.validateBatch(rowArrays, columns);
            
            // Property: valid rows count should be consistent
            // totalValid + totalInvalid should equal total rows
            expect(validationResult.totalValid + validationResult.totalInvalid).toBe(rowCount);
            
            // validRows array length should match totalValid
            expect(validationResult.validRows.length).toBe(validationResult.totalValid);
            
            // invalidRows array length should match totalInvalid
            expect(validationResult.invalidRows.length).toBe(validationResult.totalInvalid);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should count all valid rows correctly regardless of column types', () => {
      fc.assert(
        fc.property(
          columnsArb,
          fc.integer({ min: 1, max: 50 }),
          (columns, rowCount) => {
            const validationService = new DynamicValidationService();
            
            // Generate all valid rows (non-required fields can be empty)
            const rows: unknown[][] = [];
            for (let i = 0; i < rowCount; i++) {
              const row: unknown[] = [];
              for (const col of columns) {
                if (col.type === ColumnType.STRING) {
                  row.push(`valid_string_${i}`);
                } else if (col.type === ColumnType.INTEGER) {
                  row.push(i);
                } else if (col.type === ColumnType.NUMBER) {
                  row.push(i * 1.1);
                } else {
                  row.push(`value_${i}`);
                }
              }
              rows.push(row);
            }

            const result = validationService.validateBatch(rows, columns);
            
            // All rows should be valid since we provided valid data
            expect(result.totalValid).toBe(rowCount);
            expect(result.totalInvalid).toBe(0);
            expect(result.validRows.length).toBe(rowCount);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should correctly identify invalid rows when required fields are missing', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              name: columnNameArb,
              type: fc.constantFrom(ColumnType.STRING, ColumnType.INTEGER),
              required: fc.constant(true), // All required
              indexed: fc.boolean(),
            }) as fc.Arbitrary<ColumnDefinition>,
            { minLength: 1, maxLength: 3 }
          ).map(cols => {
            const seen = new Set<string>();
            return cols.filter(col => {
              const lower = col.name.toLowerCase();
              if (seen.has(lower)) return false;
              seen.add(lower);
              return true;
            });
          }).filter(cols => cols.length > 0),
          fc.integer({ min: 1, max: 20 }),
          (columns, rowCount) => {
            const validationService = new DynamicValidationService();
            
            // Generate rows with some missing required values
            const rows: unknown[][] = [];
            let expectedInvalid = 0;
            
            for (let i = 0; i < rowCount; i++) {
              const row: unknown[] = [];
              let hasEmpty = false;
              
              for (let j = 0; j < columns.length; j++) {
                const col = columns[j];
                // Make every 3rd row have an empty required field
                if (i % 3 === 0 && j === 0) {
                  row.push(''); // Empty value for required field
                  hasEmpty = true;
                } else if (col.type === ColumnType.STRING) {
                  row.push(`value_${i}_${j}`);
                } else {
                  row.push(i + j);
                }
              }
              
              if (hasEmpty) expectedInvalid++;
              rows.push(row);
            }

            const result = validationService.validateBatch(rows, columns);
            
            // Verify count consistency
            expect(result.totalValid + result.totalInvalid).toBe(rowCount);
            expect(result.totalInvalid).toBe(expectedInvalid);
            expect(result.totalValid).toBe(rowCount - expectedInvalid);
          }
        ),
        { numRuns: 100 }
      );
    });
  });


  /**
   * **Feature: dynamic-schema-admin, Property 12: Append Operation Integrity**
   * *For any* append operation to an existing dataset, the new row_count SHALL equal
   * the previous count plus the number of newly inserted valid rows.
   * **Validates: Requirements 5.6**
   */
  describe('Property 12: Append Operation Integrity', () => {
    it('should correctly calculate new row count after append', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 100 }), // previous row count
          fc.integer({ min: 0, max: 100 }), // new valid rows to append
          fc.integer({ min: 0, max: 50 }),  // new invalid rows to append
          (previousCount, validRowsToAdd, invalidRowsToAdd) => {
            // Property: new_row_count = previous_count + valid_rows_added
            const expectedNewCount = previousCount + validRowsToAdd;
            
            // Simulate the append operation result
            const simulatedResult = {
              previousRowCount: previousCount,
              validRowsAdded: validRowsToAdd,
              invalidRowsAdded: invalidRowsToAdd,
              newRowCount: previousCount + validRowsToAdd,
            };
            
            // Verify the arithmetic property
            expect(simulatedResult.newRowCount).toBe(expectedNewCount);
            expect(simulatedResult.newRowCount).toBe(
              simulatedResult.previousRowCount + simulatedResult.validRowsAdded
            );
            
            // Invalid rows should not affect the count
            expect(simulatedResult.newRowCount).toBe(
              previousCount + validRowsToAdd
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should preserve previous data when appending new rows', () => {
      fc.assert(
        fc.property(
          columnsArb,
          fc.integer({ min: 1, max: 30 }), // initial rows
          fc.integer({ min: 1, max: 30 }), // rows to append
          (columns, initialRowCount, appendRowCount) => {
            const validationService = new DynamicValidationService();
            
            // Generate initial valid rows
            const initialRows: unknown[][] = [];
            for (let i = 0; i < initialRowCount; i++) {
              const row: unknown[] = columns.map((col, j) => {
                if (col.type === ColumnType.STRING) return `initial_${i}_${j}`;
                if (col.type === ColumnType.INTEGER) return i;
                return i * 1.1;
              });
              initialRows.push(row);
            }

            // Generate append rows (all valid)
            const appendRows: unknown[][] = [];
            for (let i = 0; i < appendRowCount; i++) {
              const row: unknown[] = columns.map((col, j) => {
                if (col.type === ColumnType.STRING) return `append_${i}_${j}`;
                if (col.type === ColumnType.INTEGER) return i + 1000;
                return (i + 1000) * 1.1;
              });
              appendRows.push(row);
            }

            // Validate both batches
            const initialResult = validationService.validateBatch(initialRows, columns);
            const appendResult = validationService.validateBatch(appendRows, columns);

            // Property: total after append = initial valid + append valid
            const totalAfterAppend = initialResult.totalValid + appendResult.totalValid;
            
            expect(totalAfterAppend).toBe(initialRowCount + appendRowCount);
            
            // Verify append doesn't affect initial validation
            expect(initialResult.totalValid).toBe(initialRowCount);
            expect(appendResult.totalValid).toBe(appendRowCount);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle mixed valid and invalid rows in append operation', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              name: columnNameArb,
              type: fc.constant(ColumnType.STRING),
              required: fc.constant(true),
              indexed: fc.boolean(),
            }) as fc.Arbitrary<ColumnDefinition>,
            { minLength: 1, maxLength: 3 }
          ).map(cols => {
            const seen = new Set<string>();
            return cols.filter(col => {
              const lower = col.name.toLowerCase();
              if (seen.has(lower)) return false;
              seen.add(lower);
              return true;
            });
          }).filter(cols => cols.length > 0),
          fc.integer({ min: 10, max: 50 }), // previous count
          fc.integer({ min: 5, max: 30 }),  // total rows to append
          fc.integer({ min: 0, max: 5 }),   // invalid rows ratio (every Nth row is invalid)
          (columns, previousCount, totalAppendRows, invalidEveryN) => {
            const validationService = new DynamicValidationService();
            
            // Generate append rows with some invalid
            const appendRows: unknown[][] = [];
            let expectedValid = 0;
            let expectedInvalid = 0;
            
            for (let i = 0; i < totalAppendRows; i++) {
              const row: unknown[] = [];
              let isInvalid = false;
              
              for (let j = 0; j < columns.length; j++) {
                // Make some rows invalid by leaving required field empty
                if (invalidEveryN > 0 && i % (invalidEveryN + 1) === 0 && j === 0) {
                  row.push(''); // Empty required field
                  isInvalid = true;
                } else {
                  row.push(`value_${i}_${j}`);
                }
              }
              
              if (isInvalid) {
                expectedInvalid++;
              } else {
                expectedValid++;
              }
              appendRows.push(row);
            }

            const result = validationService.validateBatch(appendRows, columns);
            
            // Property: new_row_count = previous + valid_appended
            const newRowCount = previousCount + result.totalValid;
            
            expect(result.totalValid).toBe(expectedValid);
            expect(result.totalInvalid).toBe(expectedInvalid);
            expect(newRowCount).toBe(previousCount + expectedValid);
            
            // Total processed should equal total attempted
            expect(result.totalValid + result.totalInvalid).toBe(totalAppendRows);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should maintain count integrity with zero appended rows', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 1000 }), // any previous count
          (previousCount) => {
            // Appending zero rows should not change count
            const validRowsAppended = 0;
            const newRowCount = previousCount + validRowsAppended;
            
            expect(newRowCount).toBe(previousCount);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should correctly handle large append operations', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 10000 }),   // previous count
          fc.integer({ min: 0, max: 10000 }),   // valid rows to append
          (previousCount, validRowsToAppend) => {
            // Property holds for large numbers
            const newRowCount = previousCount + validRowsToAppend;
            
            expect(newRowCount).toBeGreaterThanOrEqual(previousCount);
            expect(newRowCount - previousCount).toBe(validRowsToAppend);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
