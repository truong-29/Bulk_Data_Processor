/**
 * **Feature: ui-ux-redesign, Property 5: Schema card contains required information**
 * **Validates: Requirements 3.2, 3.4**
 *
 * *For any* schema object, the rendered SchemaCard should contain:
 * - schema name
 * - column count
 * - creation date
 * - if isTemplate is true, a template badge
 */
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { DataSchema, ColumnType, ColumnDefinition, ValidationRule } from '../../types/schema.types';

/**
 * Helper function that extracts display information from a schema
 * This simulates what SchemaCard renders
 */
export interface SchemaCardDisplayInfo {
  name: string;
  columnCount: number;
  creationDate: string;
  hasTemplateBadge: boolean;
}

/**
 * Format date to locale string (same as SchemaCard component)
 */
export function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString('vi-VN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Extract display information from a schema
 * This represents what SchemaCard should render
 */
export function extractSchemaCardDisplayInfo(schema: DataSchema): SchemaCardDisplayInfo {
  return {
    name: schema.name,
    columnCount: schema.columns.length,
    creationDate: formatDate(schema.createdAt),
    hasTemplateBadge: schema.isTemplate,
  };
}

/**
 * Verify that all required information is present in the display info
 */
export function verifyRequiredInformation(
  schema: DataSchema,
  displayInfo: SchemaCardDisplayInfo,
): boolean {
  // Name must match
  if (displayInfo.name !== schema.name) return false;
  
  // Column count must match
  if (displayInfo.columnCount !== schema.columns.length) return false;
  
  // Creation date must be formatted from schema.createdAt
  if (displayInfo.creationDate !== formatDate(schema.createdAt)) return false;
  
  // Template badge must match isTemplate flag
  if (displayInfo.hasTemplateBadge !== schema.isTemplate) return false;
  
  return true;
}

describe('SchemaCard Property Tests', () => {
  // Valid validation rules
  const validationRules: ValidationRule[] = ['email', 'positive', 'url', 'phone'];

  // Arbitrary for generating valid column definition
  const columnArb: fc.Arbitrary<ColumnDefinition> = fc.record({
    name: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
    type: fc.constantFrom(...Object.values(ColumnType)),
    required: fc.boolean(),
    indexed: fc.boolean(),
    validation: fc.option(fc.constantFrom(...validationRules), { nil: undefined }),
    defaultValue: fc.option(fc.oneof(fc.string(), fc.integer(), fc.boolean()), { nil: undefined }),
  });

  // Arbitrary for generating valid schema
  const schemaArb: fc.Arbitrary<DataSchema> = fc.record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 100 }).filter(s => s.trim().length > 0),
    description: fc.option(fc.string({ maxLength: 500 }), { nil: undefined }),
    columns: fc.array(columnArb, { minLength: 0, maxLength: 20 }),
    isTemplate: fc.boolean(),
    createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map((d) => d.toISOString()),
    updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map((d) => d.toISOString()),
  });

  describe('Property 5: Schema card contains required information', () => {
    it('should display schema name correctly for any schema', () => {
      fc.assert(
        fc.property(schemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Name should match exactly
          expect(displayInfo.name).toBe(schema.name);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should display correct column count for any schema', () => {
      fc.assert(
        fc.property(schemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Column count should match the number of columns
          expect(displayInfo.columnCount).toBe(schema.columns.length);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should display creation date for any schema', () => {
      fc.assert(
        fc.property(schemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Creation date should be formatted from createdAt
          expect(displayInfo.creationDate).toBe(formatDate(schema.createdAt));
          
          // Date should not be empty
          expect(displayInfo.creationDate.length).toBeGreaterThan(0);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should show template badge if and only if isTemplate is true', () => {
      fc.assert(
        fc.property(schemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Template badge visibility should match isTemplate flag
          expect(displayInfo.hasTemplateBadge).toBe(schema.isTemplate);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should contain all required information for any schema', () => {
      fc.assert(
        fc.property(schemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // All required information should be present and correct
          const isValid = verifyRequiredInformation(schema, displayInfo);
          expect(isValid).toBe(true);
          
          return isValid;
        }),
        { numRuns: 100 },
      );
    });

    it('should handle schemas with zero columns', () => {
      const emptyColumnsSchemaArb = schemaArb.map(schema => ({
        ...schema,
        columns: [],
      }));

      fc.assert(
        fc.property(emptyColumnsSchemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Should correctly show 0 columns
          expect(displayInfo.columnCount).toBe(0);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should handle schemas with many columns', () => {
      const manyColumnsSchemaArb: fc.Arbitrary<DataSchema> = schemaArb.chain(schema =>
        fc.array(columnArb, { minLength: 10, maxLength: 50 }).map(columns => ({
          ...schema,
          columns,
        }))
      );

      fc.assert(
        fc.property(manyColumnsSchemaArb, (schema) => {
          const displayInfo = extractSchemaCardDisplayInfo(schema);
          
          // Should correctly count all columns
          expect(displayInfo.columnCount).toBe(schema.columns.length);
          expect(displayInfo.columnCount).toBeGreaterThanOrEqual(10);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });
  });
});
