/**
 * **Feature: ui-ux-redesign, Property 6: Schema search filters results**
 * **Validates: Requirements 3.5**
 *
 * *For any* search term entered in the schema search input, the displayed schemas
 * should only include those whose name contains the search term (case-insensitive).
 */
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { DataSchema, ColumnType, ColumnDefinition, ValidationRule } from '../types/schema.types';

/**
 * Filter schemas by search term (case-insensitive name matching)
 * This simulates the search filtering logic in SchemaList component
 */
export function filterSchemasBySearchTerm(
  schemas: DataSchema[],
  searchTerm: string,
): DataSchema[] {
  if (!searchTerm || searchTerm.trim() === '') {
    return schemas;
  }
  
  const normalizedSearchTerm = searchTerm.toLowerCase().trim();
  
  return schemas.filter((schema) =>
    schema.name.toLowerCase().includes(normalizedSearchTerm)
  );
}

/**
 * Verify that all filtered results contain the search term in their name
 */
export function verifyAllResultsContainSearchTerm(
  filteredSchemas: DataSchema[],
  searchTerm: string,
): boolean {
  if (!searchTerm || searchTerm.trim() === '') {
    return true; // Empty search returns all, no filtering needed
  }
  
  const normalizedSearchTerm = searchTerm.toLowerCase().trim();
  
  return filteredSchemas.every((schema) =>
    schema.name.toLowerCase().includes(normalizedSearchTerm)
  );
}

/**
 * Verify that no matching schemas were excluded from results
 */
export function verifyNoMatchingExcluded(
  originalSchemas: DataSchema[],
  filteredSchemas: DataSchema[],
  searchTerm: string,
): boolean {
  if (!searchTerm || searchTerm.trim() === '') {
    return filteredSchemas.length === originalSchemas.length;
  }
  
  const normalizedSearchTerm = searchTerm.toLowerCase().trim();
  
  // Count how many schemas should match
  const expectedMatchCount = originalSchemas.filter((schema) =>
    schema.name.toLowerCase().includes(normalizedSearchTerm)
  ).length;
  
  return filteredSchemas.length === expectedMatchCount;
}

describe('SchemaList Property Tests', () => {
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
    columns: fc.array(columnArb, { minLength: 0, maxLength: 10 }),
    isTemplate: fc.boolean(),
    createdAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map((d) => d.toISOString()),
    updatedAt: fc.date({ min: new Date('2020-01-01'), max: new Date('2030-12-31') }).map((d) => d.toISOString()),
  });

  // Arbitrary for generating a list of schemas
  const schemaListArb = fc.array(schemaArb, { minLength: 0, maxLength: 20 });

  // Arbitrary for generating search terms
  const searchTermArb = fc.string({ minLength: 0, maxLength: 50 });

  describe('Property 6: Schema search filters results', () => {
    it('should only return schemas whose name contains the search term (case-insensitive)', () => {
      fc.assert(
        fc.property(schemaListArb, searchTermArb, (schemas, searchTerm) => {
          const filteredSchemas = filterSchemasBySearchTerm(schemas, searchTerm);
          
          // All filtered results should contain the search term
          const allContainSearchTerm = verifyAllResultsContainSearchTerm(filteredSchemas, searchTerm);
          expect(allContainSearchTerm).toBe(true);
          
          return allContainSearchTerm;
        }),
        { numRuns: 100 },
      );
    });

    it('should not exclude any schemas that match the search term', () => {
      fc.assert(
        fc.property(schemaListArb, searchTermArb, (schemas, searchTerm) => {
          const filteredSchemas = filterSchemasBySearchTerm(schemas, searchTerm);
          
          // No matching schemas should be excluded
          const noMatchingExcluded = verifyNoMatchingExcluded(schemas, filteredSchemas, searchTerm);
          expect(noMatchingExcluded).toBe(true);
          
          return noMatchingExcluded;
        }),
        { numRuns: 100 },
      );
    });

    it('should return all schemas when search term is empty', () => {
      fc.assert(
        fc.property(schemaListArb, (schemas) => {
          const filteredWithEmpty = filterSchemasBySearchTerm(schemas, '');
          const filteredWithWhitespace = filterSchemasBySearchTerm(schemas, '   ');
          
          // Empty search should return all schemas
          expect(filteredWithEmpty.length).toBe(schemas.length);
          expect(filteredWithWhitespace.length).toBe(schemas.length);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should be case-insensitive when filtering', () => {
      fc.assert(
        fc.property(schemaListArb, searchTermArb.filter(s => s.trim().length > 0), (schemas, searchTerm) => {
          const lowerCaseResults = filterSchemasBySearchTerm(schemas, searchTerm.toLowerCase());
          const upperCaseResults = filterSchemasBySearchTerm(schemas, searchTerm.toUpperCase());
          const mixedCaseResults = filterSchemasBySearchTerm(schemas, searchTerm);
          
          // All case variations should return the same results
          expect(lowerCaseResults.length).toBe(upperCaseResults.length);
          expect(lowerCaseResults.length).toBe(mixedCaseResults.length);
          
          // Same schema IDs should be returned
          const lowerIds = new Set(lowerCaseResults.map(s => s.id));
          const upperIds = new Set(upperCaseResults.map(s => s.id));
          const mixedIds = new Set(mixedCaseResults.map(s => s.id));
          
          expect(lowerIds).toEqual(upperIds);
          expect(lowerIds).toEqual(mixedIds);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should find schemas when search term is a substring of the name', () => {
      // Generate schemas with known names and search for substrings
      const schemaWithKnownNameArb = schemaArb.chain(schema => 
        fc.integer({ min: 0, max: Math.max(0, schema.name.length - 1) }).chain(startIndex =>
          fc.integer({ min: startIndex + 1, max: schema.name.length }).map(endIndex => ({
            schema,
            substring: schema.name.substring(startIndex, endIndex),
          }))
        )
      );

      fc.assert(
        fc.property(schemaWithKnownNameArb, ({ schema, substring }) => {
          const schemas = [schema];
          const filteredSchemas = filterSchemasBySearchTerm(schemas, substring);
          
          // The schema should be found when searching for any substring of its name
          if (substring.trim().length > 0) {
            expect(filteredSchemas.length).toBe(1);
            expect(filteredSchemas[0].id).toBe(schema.id);
          }
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should return empty array when no schemas match', () => {
      // Generate schemas and a search term that definitely won't match
      const nonMatchingSearchArb = fc.tuple(schemaListArb, fc.uuid()).map(([schemas, uuid]) => ({
        schemas,
        // Use UUID as search term - very unlikely to match any schema name
        searchTerm: `__NOMATCH__${uuid}__`,
      }));

      fc.assert(
        fc.property(nonMatchingSearchArb, ({ schemas, searchTerm }) => {
          const filteredSchemas = filterSchemasBySearchTerm(schemas, searchTerm);
          
          // Should return empty array when nothing matches
          expect(filteredSchemas.length).toBe(0);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should preserve schema order after filtering', () => {
      fc.assert(
        fc.property(schemaListArb, searchTermArb, (schemas, searchTerm) => {
          const filteredSchemas = filterSchemasBySearchTerm(schemas, searchTerm);
          
          // Get the indices of filtered schemas in the original array
          const filteredIndices = filteredSchemas.map(filtered => 
            schemas.findIndex(s => s.id === filtered.id)
          );
          
          // Indices should be in ascending order (preserving original order)
          for (let i = 1; i < filteredIndices.length; i++) {
            expect(filteredIndices[i]).toBeGreaterThan(filteredIndices[i - 1]);
          }
          
          return true;
        }),
        { numRuns: 100 },
      );
    });
  });
});
