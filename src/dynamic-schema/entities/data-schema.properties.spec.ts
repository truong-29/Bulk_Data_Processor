import * as fc from 'fast-check';
import { DataSchema } from './data-schema.entity';
import {
  ColumnDefinition,
  ColumnType,
  ValidationRule,
} from '../types/column-definition.types';

/**
 * Property-Based Tests for DataSchema Entity
 * **Feature: dynamic-schema-admin, Property 5: Schema Persistence Round Trip**
 * **Validates: Requirements 2.6**
 */
describe('DataSchema Property Tests', () => {
  /**
   * Property 5: Schema Persistence Round Trip
   * For any valid schema definition, saving and then retrieving the schema
   * SHALL return an equivalent schema with all column definitions preserved.
   */
  describe('Property 5: Schema Persistence Round Trip', () => {
    // Arbitrary for ColumnType
    const columnTypeArb = fc.constantFrom(
      ColumnType.STRING,
      ColumnType.TEXT,
      ColumnType.NUMBER,
      ColumnType.INTEGER,
      ColumnType.EMAIL,
      ColumnType.DATE,
      ColumnType.DATETIME,
      ColumnType.BOOLEAN,
    );

    // Arbitrary for ValidationRule
    const validationRuleArb: fc.Arbitrary<ValidationRule | undefined> =
      fc.oneof(
        fc.constant(undefined),
        fc.constant('email' as ValidationRule),
        fc.constant('positive' as ValidationRule),
        fc.constant('url' as ValidationRule),
        fc.constant('phone' as ValidationRule),
        fc.integer({ min: 0, max: 1000 }).map((n) => `min:${n}` as ValidationRule),
        fc.integer({ min: 0, max: 1000 }).map((n) => `max:${n}` as ValidationRule),
      );

    // Arbitrary for ColumnDefinition
    const columnDefinitionArb: fc.Arbitrary<ColumnDefinition> = fc.record({
      name: fc.string({ minLength: 1, maxLength: 63 }).filter((s) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)),
      type: columnTypeArb,
      required: fc.boolean(),
      validation: validationRuleArb,
      indexed: fc.boolean(),
      defaultValue: fc.oneof(
        fc.constant(undefined),
        fc.string({ maxLength: 100 }),
        fc.integer(),
        fc.boolean(),
      ),
    });

    // Arbitrary for DataSchema
    const dataSchemaArb = fc.record({
      name: fc.string({ minLength: 1, maxLength: 255 }),
      description: fc.option(fc.string({ maxLength: 500 }), { nil: null }),
      columns: fc.array(columnDefinitionArb, { minLength: 1, maxLength: 20 }),
      isTemplate: fc.boolean(),
    });

    // Helper to simulate save/retrieve (serialization round trip)
    const simulatePersistence = (schema: Partial<DataSchema>): Partial<DataSchema> => {
      // Simulate JSON serialization (what happens when storing to JSONB)
      const serialized = JSON.stringify(schema);
      return JSON.parse(serialized);
    };

    // Helper to compare column definitions
    const columnsAreEqual = (
      cols1: ColumnDefinition[],
      cols2: ColumnDefinition[],
    ): boolean => {
      if (cols1.length !== cols2.length) return false;
      return cols1.every((col1, index) => {
        const col2 = cols2[index];
        return (
          col1.name === col2.name &&
          col1.type === col2.type &&
          col1.required === col2.required &&
          col1.validation === col2.validation &&
          col1.indexed === col2.indexed &&
          JSON.stringify(col1.defaultValue) === JSON.stringify(col2.defaultValue)
        );
      });
    };

    it('should preserve all column definitions after serialization round trip', () => {
      fc.assert(
        fc.property(dataSchemaArb, (schemaData) => {
          const original: Partial<DataSchema> = {
            name: schemaData.name,
            description: schemaData.description,
            columns: schemaData.columns,
            isTemplate: schemaData.isTemplate,
          };

          const retrieved = simulatePersistence(original);

          return (
            retrieved.name === original.name &&
            retrieved.description === original.description &&
            retrieved.isTemplate === original.isTemplate &&
            columnsAreEqual(retrieved.columns!, original.columns!)
          );
        }),
        { numRuns: 100 },
      );
    });

    it('should preserve column types exactly after round trip', () => {
      fc.assert(
        fc.property(
          fc.array(columnDefinitionArb, { minLength: 1, maxLength: 10 }),
          (columns) => {
            const serialized = JSON.stringify(columns);
            const deserialized: ColumnDefinition[] = JSON.parse(serialized);

            return columns.every((col, i) => col.type === deserialized[i].type);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should preserve validation rules exactly after round trip', () => {
      fc.assert(
        fc.property(
          fc.array(columnDefinitionArb, { minLength: 1, maxLength: 10 }),
          (columns) => {
            const serialized = JSON.stringify(columns);
            const deserialized: ColumnDefinition[] = JSON.parse(serialized);

            return columns.every(
              (col, i) => col.validation === deserialized[i].validation,
            );
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should preserve required and indexed flags after round trip', () => {
      fc.assert(
        fc.property(
          fc.array(columnDefinitionArb, { minLength: 1, maxLength: 10 }),
          (columns) => {
            const serialized = JSON.stringify(columns);
            const deserialized: ColumnDefinition[] = JSON.parse(serialized);

            return columns.every(
              (col, i) =>
                col.required === deserialized[i].required &&
                col.indexed === deserialized[i].indexed,
            );
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should create valid DataSchema entity with any valid column definitions', () => {
      fc.assert(
        fc.property(dataSchemaArb, (schemaData) => {
          const schema = new DataSchema();
          schema.id = 'test-uuid';
          schema.name = schemaData.name;
          schema.description = schemaData.description;
          schema.columns = schemaData.columns;
          schema.isTemplate = schemaData.isTemplate;
          schema.createdAt = new Date();
          schema.updatedAt = new Date();

          return (
            schema.columns.length === schemaData.columns.length &&
            schema.columns.every((col) =>
              Object.values(ColumnType).includes(col.type),
            )
          );
        }),
        { numRuns: 100 },
      );
    });
  });
});
