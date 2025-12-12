import * as fc from 'fast-check';
import { DynamicTableService } from './dynamic-table.service';
import { ColumnType, ColumnDefinition } from '../types/column-definition.types';

/**
 * Property-Based Tests for DynamicTableService
 * Requirements: 4.1, 4.2, 4.3, 4.4
 */
describe('DynamicTableService Property Tests', () => {
  let service: DynamicTableService;

  beforeEach(() => {
    // Create service without database connection for unit tests
    service = new DynamicTableService(null as any);
  });

  /**
   * **Feature: dynamic-schema-admin, Property 7: Table Name Uniqueness**
   * *For any* number of generated table names, all names SHALL follow the format "data_<uuid>" and be unique.
   * **Validates: Requirements 4.1**
   */
  describe('Property 7: Table Name Uniqueness', () => {
    it('should generate table names following format "data_<uuid>"', () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 100 }), () => {
          const tableName = service.generateTableName();
          
          // Check format: starts with "data_" followed by 32 hex characters (UUID without dashes)
          expect(tableName).toMatch(/^data_[a-f0-9]{32}$/);
        }),
        { numRuns: 100 }
      );
    });

    it('should generate unique table names across multiple calls', () => {
      fc.assert(
        fc.property(fc.integer({ min: 10, max: 100 }), (count) => {
          const names = new Set<string>();
          
          for (let i = 0; i < count; i++) {
            names.add(service.generateTableName());
          }
          
          // All generated names should be unique
          expect(names.size).toBe(count);
        }),
        { numRuns: 50 }
      );
    });

    it('should generate table names with valid PostgreSQL identifier characters', () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 50 }), () => {
          const tableName = service.generateTableName();
          
          // PostgreSQL identifiers: letters, digits, underscores
          // Must start with letter or underscore
          expect(tableName).toMatch(/^[a-z_][a-z0-9_]*$/);
        }),
        { numRuns: 100 }
      );
    });
  });


  /**
   * **Feature: dynamic-schema-admin, Property 8: Type Mapping Correctness**
   * *For any* ColumnType, the PostgreSQL type mapping SHALL produce the correct SQL type:
   * string→VARCHAR(255), text→TEXT, number→DECIMAL(15,2), integer→INTEGER,
   * email→VARCHAR(255), date→DATE, datetime→TIMESTAMP, boolean→BOOLEAN.
   * **Validates: Requirements 4.2**
   */
  describe('Property 8: Type Mapping Correctness', () => {
    const expectedMappings: Record<ColumnType, string> = {
      [ColumnType.STRING]: 'VARCHAR(255)',
      [ColumnType.TEXT]: 'TEXT',
      [ColumnType.NUMBER]: 'DECIMAL(15,2)',
      [ColumnType.INTEGER]: 'INTEGER',
      [ColumnType.EMAIL]: 'VARCHAR(255)',
      [ColumnType.DATE]: 'DATE',
      [ColumnType.DATETIME]: 'TIMESTAMP',
      [ColumnType.BOOLEAN]: 'BOOLEAN',
    };

    it('should map all ColumnTypes to correct PostgreSQL types', () => {
      const columnTypes = Object.values(ColumnType);
      
      fc.assert(
        fc.property(
          fc.constantFrom(...columnTypes),
          (columnType) => {
            const pgType = service.mapTypeToPostgres(columnType);
            expect(pgType).toBe(expectedMappings[columnType]);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should return valid PostgreSQL type strings', () => {
      const columnTypes = Object.values(ColumnType);
      
      fc.assert(
        fc.property(
          fc.constantFrom(...columnTypes),
          (columnType) => {
            const pgType = service.mapTypeToPostgres(columnType);
            
            // All PostgreSQL types should be uppercase and valid
            expect(pgType).toMatch(/^[A-Z]+(\([0-9,]+\))?$/);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should handle all enum values without throwing', () => {
      const columnTypes = Object.values(ColumnType);
      
      columnTypes.forEach((columnType) => {
        expect(() => service.mapTypeToPostgres(columnType)).not.toThrow();
      });
    });
  });


  /**
   * **Feature: dynamic-schema-admin, Property 9: SQL Generation Correctness**
   * *For any* schema with required and indexed columns, the generated CREATE TABLE SQL
   * SHALL include NOT NULL constraints for required columns and CREATE INDEX statements
   * for indexed columns.
   * **Validates: Requirements 4.3, 4.4**
   */
  describe('Property 9: SQL Generation Correctness', () => {
    // Generator for valid column names
    const columnNameArb = fc.stringMatching(/^[a-zA-Z][a-zA-Z0-9_]{0,29}$/);
    
    // Generator for column definitions
    const columnDefinitionArb = fc.record({
      name: columnNameArb,
      type: fc.constantFrom(...Object.values(ColumnType)),
      required: fc.boolean(),
      indexed: fc.boolean(),
    }) as fc.Arbitrary<ColumnDefinition>;

    // Generator for array of unique column definitions
    const columnsArb = fc.array(columnDefinitionArb, { minLength: 1, maxLength: 10 })
      .map(cols => {
        // Ensure unique column names
        const seen = new Set<string>();
        return cols.filter(col => {
          const lower = col.name.toLowerCase();
          if (seen.has(lower)) return false;
          seen.add(lower);
          return true;
        });
      })
      .filter(cols => cols.length > 0);

    it('should include NOT NULL for required columns', () => {
      fc.assert(
        fc.property(
          fc.tuple(fc.hexaString({ minLength: 32, maxLength: 32 }), columnsArb),
          ([tableId, columns]) => {
            const tableName = `data_${tableId}`;
            const sql = service.generateCreateTableSQL(tableName, columns);
            
            columns.forEach(col => {
              const sanitizedName = col.name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
              if (col.required) {
                // Required columns should have NOT NULL
                // Pattern matches: "column_name" TYPE_WITH_PARAMS NOT NULL
                const pattern = new RegExp(`"${sanitizedName}"\\s+[A-Z]+(?:\\([0-9,]+\\))?\\s+NOT NULL`, 'i');
                expect(sql).toMatch(pattern);
              }
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should generate valid CREATE TABLE SQL structure', () => {
      fc.assert(
        fc.property(
          fc.tuple(fc.hexaString({ minLength: 32, maxLength: 32 }), columnsArb),
          ([tableId, columns]) => {
            const tableName = `data_${tableId}`;
            const sql = service.generateCreateTableSQL(tableName, columns);
            
            // Should start with CREATE TABLE
            expect(sql).toMatch(/^CREATE TABLE/);
            
            // Should include table name
            expect(sql).toContain(`"${tableName}"`);
            
            // Should include id column as primary key
            expect(sql).toContain('"id" SERIAL PRIMARY KEY');
            
            // Should include created_at column
            expect(sql).toContain('"created_at" TIMESTAMP');
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should generate CREATE INDEX statements for indexed columns', () => {
      fc.assert(
        fc.property(
          fc.tuple(fc.hexaString({ minLength: 32, maxLength: 32 }), columnsArb),
          ([tableId, columns]) => {
            const tableName = `data_${tableId}`;
            const indexStatements = service.generateIndexStatements(tableName, columns);
            
            const indexedColumns = columns.filter(col => col.indexed);
            
            // Number of index statements should match indexed columns
            expect(indexStatements.length).toBe(indexedColumns.length);
            
            // Each indexed column should have a CREATE INDEX statement
            indexedColumns.forEach(col => {
              const sanitizedName = col.name.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
              const hasIndex = indexStatements.some(stmt => 
                stmt.includes(`"${sanitizedName}"`) && 
                stmt.includes('CREATE INDEX')
              );
              expect(hasIndex).toBe(true);
            });
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should include correct PostgreSQL types in CREATE TABLE SQL', () => {
      fc.assert(
        fc.property(
          fc.tuple(fc.hexaString({ minLength: 32, maxLength: 32 }), columnsArb),
          ([tableId, columns]) => {
            const tableName = `data_${tableId}`;
            const sql = service.generateCreateTableSQL(tableName, columns);
            
            columns.forEach(col => {
              const expectedType = service.mapTypeToPostgres(col.type);
              expect(sql).toContain(expectedType);
            });
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
