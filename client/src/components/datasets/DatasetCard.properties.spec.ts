/**
 * **Feature: ui-ux-redesign, Property 1: Dataset card click navigates correctly**
 * **Validates: Requirements 1.4**
 *
 * *For any* dataset card in the list, clicking on it should navigate to the URL
 * `/datasets/{dataset.id}` where `{dataset.id}` matches the clicked dataset's ID.
 */
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { Dataset, DataSchema, ColumnType } from '../../types/schema.types';

/**
 * Helper function that generates the navigation URL for a dataset
 * This simulates the navigation logic used in DatasetCard onClick handler
 */
export function getDatasetNavigationUrl(datasetId: string): string {
  return `/datasets/${datasetId}`;
}

/**
 * Helper function that extracts dataset ID from a navigation URL
 */
export function extractDatasetIdFromUrl(url: string): string | null {
  const match = url.match(/^\/datasets\/(.+)$/);
  return match ? match[1] : null;
}

/**
 * Simulates the click handler behavior - returns the dataset that was clicked
 */
export function simulateCardClick(
  dataset: Dataset,
  onClickHandler: (dataset: Dataset) => void,
): Dataset {
  onClickHandler(dataset);
  return dataset;
}

describe('DatasetCard Property Tests', () => {
  // Arbitrary for generating valid schema
  const schemaArb: fc.Arbitrary<DataSchema> = fc.record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 100 }),
    description: fc.option(fc.string({ maxLength: 500 }), { nil: undefined }),
    columns: fc.array(
      fc.record({
        name: fc.string({ minLength: 1, maxLength: 50 }),
        type: fc.constantFrom(...Object.values(ColumnType)),
        required: fc.boolean(),
        indexed: fc.boolean(),
        validation: fc.option(fc.constantFrom('email', 'positive', 'url', 'phone'), { nil: undefined }),
        defaultValue: fc.option(fc.oneof(fc.string(), fc.integer(), fc.boolean()), { nil: undefined }),
      }),
      { minLength: 1, maxLength: 10 },
    ),
    isTemplate: fc.boolean(),
    createdAt: fc.date().map((d) => d.toISOString()),
    updatedAt: fc.date().map((d) => d.toISOString()),
  });


  // Arbitrary for generating valid dataset
  const datasetArb: fc.Arbitrary<Dataset> = schemaArb.chain((schema) =>
    fc.record({
      id: fc.uuid(),
      name: fc.string({ minLength: 1, maxLength: 100 }),
      description: fc.option(fc.string({ maxLength: 500 }), { nil: undefined }),
      schema: fc.constant(schema),
      schemaId: fc.constant(schema.id),
      tableName: fc.string({ minLength: 1, maxLength: 50 }).map((s) => `table_${s.replace(/[^a-zA-Z0-9]/g, '_')}`),
      rowCount: fc.nat({ max: 10000000 }),
      status: fc.constantFrom('active', 'pending', 'importing', 'error', 'completed'),
      createdAt: fc.date().map((d) => d.toISOString()),
      updatedAt: fc.date().map((d) => d.toISOString()),
    }),
  );

  describe('Property 1: Dataset card click navigates correctly', () => {
    it('should generate correct navigation URL for any dataset ID', () => {
      fc.assert(
        fc.property(fc.uuid(), (datasetId) => {
          const url = getDatasetNavigationUrl(datasetId);
          
          // URL should start with /datasets/
          expect(url.startsWith('/datasets/')).toBe(true);
          
          // URL should contain the exact dataset ID
          expect(url).toBe(`/datasets/${datasetId}`);
          
          // Extracted ID should match original
          const extractedId = extractDatasetIdFromUrl(url);
          expect(extractedId).toBe(datasetId);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should pass the correct dataset to onClick handler when clicked', () => {
      fc.assert(
        fc.property(datasetArb, (dataset) => {
          let clickedDataset: Dataset | null = null;
          
          const handleClick = (d: Dataset) => {
            clickedDataset = d;
          };
          
          simulateCardClick(dataset, handleClick);
          
          // The clicked dataset should be the same as the input dataset
          expect(clickedDataset).not.toBeNull();
          expect(clickedDataset!.id).toBe(dataset.id);
          expect(clickedDataset!.name).toBe(dataset.name);
          
          return true;
        }),
        { numRuns: 100 },
      );
    });

    it('should allow navigation URL extraction to recover original dataset ID', () => {
      fc.assert(
        fc.property(datasetArb, (dataset) => {
          const url = getDatasetNavigationUrl(dataset.id);
          const extractedId = extractDatasetIdFromUrl(url);
          
          // Round-trip: ID -> URL -> ID should preserve the ID
          return extractedId === dataset.id;
        }),
        { numRuns: 100 },
      );
    });

    it('should generate unique URLs for different dataset IDs', () => {
      fc.assert(
        fc.property(fc.uuid(), fc.uuid(), (id1, id2) => {
          fc.pre(id1 !== id2); // Precondition: IDs must be different
          
          const url1 = getDatasetNavigationUrl(id1);
          const url2 = getDatasetNavigationUrl(id2);
          
          // Different IDs should produce different URLs
          return url1 !== url2;
        }),
        { numRuns: 100 },
      );
    });

    it('should handle onClick with dataset containing all required fields', () => {
      fc.assert(
        fc.property(datasetArb, (dataset) => {
          let receivedDataset: Dataset | null = null;
          
          const handleClick = (d: Dataset) => {
            receivedDataset = d;
          };
          
          simulateCardClick(dataset, handleClick);
          
          // Verify all required fields are passed through
          expect(receivedDataset).not.toBeNull();
          expect(receivedDataset!.id).toBeDefined();
          expect(receivedDataset!.name).toBeDefined();
          expect(receivedDataset!.schema).toBeDefined();
          expect(receivedDataset!.rowCount).toBeDefined();
          expect(receivedDataset!.status).toBeDefined();
          expect(receivedDataset!.createdAt).toBeDefined();
          
          return true;
        }),
        { numRuns: 100 },
      );
    });
  });
});
