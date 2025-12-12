import * as fc from 'fast-check';
import { BatchService } from './batch.service';
import { ProductRecord } from './stream-processor.service';

/**
 * **Feature: bulk-data-processor, Property 2: Batching Correctness**
 * **Validates: Requirements 2.1**
 *
 * For any array of N records where N > 0, batching with size 500 should produce
 * exactly ceil(N/500) batches, where each batch contains at most 500 records
 * and the sum of all batch sizes equals N.
 */
describe('Batch Service Properties', () => {
  let batchService: BatchService;

  beforeEach(() => {
    batchService = new BatchService();
  });

  // Generator for product records
  const productRecordArb = (rowNumber: number): fc.Arbitrary<ProductRecord> =>
    fc.record({
      rowNumber: fc.constant(rowNumber),
      name: fc.string({ minLength: 1, maxLength: 50 }),
      email: fc.emailAddress(),
      price: fc.double({ min: 0.01, max: 10000, noNaN: true }).map((n) => n.toFixed(2)),
      category: fc.string({ minLength: 1, maxLength: 30 }),
    });

  // Generator for array of product records with sequential row numbers
  const productRecordsArb = (minLength: number, maxLength: number) =>
    fc
      .integer({ min: minLength, max: maxLength })
      .chain((length) =>
        fc.tuple(
          ...Array.from({ length }, (_, i) => productRecordArb(i + 1)),
        ),
      )
      .map((records) => records as ProductRecord[]);

  describe('Property 2: Batching Correctness', () => {
    it('should produce correct number of batches: ceil(N/batchSize)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 2000 }),
          fc.integer({ min: 1, max: 500 }),
          (recordCount, batchSize) => {
            // Create mock records
            const records: ProductRecord[] = Array.from(
              { length: recordCount },
              (_, i) => ({
                rowNumber: i + 1,
                name: `Name${i}`,
                email: `email${i}@test.com`,
                price: '100',
                category: 'Test',
              }),
            );

            const result = batchService.createBatches(records, batchSize);

            // Property: number of batches should be ceil(N/batchSize)
            const expectedBatches = Math.ceil(recordCount / batchSize);
            expect(result.totalBatches).toBe(expectedBatches);
            expect(result.batches.length).toBe(expectedBatches);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should ensure each batch contains at most batchSize records', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 2000 }),
          fc.integer({ min: 1, max: 500 }),
          (recordCount, batchSize) => {
            const records: ProductRecord[] = Array.from(
              { length: recordCount },
              (_, i) => ({
                rowNumber: i + 1,
                name: `Name${i}`,
                email: `email${i}@test.com`,
                price: '100',
                category: 'Test',
              }),
            );

            const result = batchService.createBatches(records, batchSize);

            // Property: each batch should have at most batchSize records
            for (const batch of result.batches) {
              expect(batch.records.length).toBeLessThanOrEqual(batchSize);
              expect(batch.records.length).toBeGreaterThan(0);
            }
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should ensure sum of all batch sizes equals total records', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 2000 }),
          fc.integer({ min: 1, max: 500 }),
          (recordCount, batchSize) => {
            const records: ProductRecord[] = Array.from(
              { length: recordCount },
              (_, i) => ({
                rowNumber: i + 1,
                name: `Name${i}`,
                email: `email${i}@test.com`,
                price: '100',
                category: 'Test',
              }),
            );

            const result = batchService.createBatches(records, batchSize);

            // Property: sum of all batch sizes should equal N
            const totalRecordsInBatches = result.batches.reduce(
              (sum, batch) => sum + batch.records.length,
              0,
            );
            expect(totalRecordsInBatches).toBe(recordCount);
            expect(result.totalRecords).toBe(recordCount);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should assign correct batch numbers sequentially', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 500 }),
          (recordCount, batchSize) => {
            const records: ProductRecord[] = Array.from(
              { length: recordCount },
              (_, i) => ({
                rowNumber: i + 1,
                name: `Name${i}`,
                email: `email${i}@test.com`,
                price: '100',
                category: 'Test',
              }),
            );

            const result = batchService.createBatches(records, batchSize);

            // Property: batch numbers should be sequential starting from 1
            result.batches.forEach((batch, index) => {
              expect(batch.batchNumber).toBe(index + 1);
              expect(batch.totalBatches).toBe(result.totalBatches);
            });
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should preserve record order within and across batches', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 500 }),
          (recordCount, batchSize) => {
            const records: ProductRecord[] = Array.from(
              { length: recordCount },
              (_, i) => ({
                rowNumber: i + 1,
                name: `Name${i}`,
                email: `email${i}@test.com`,
                price: '100',
                category: 'Test',
              }),
            );

            const result = batchService.createBatches(records, batchSize);

            // Property: flattening batches should give original order
            const flattenedRecords = result.batches.flatMap((b) => b.records);
            expect(flattenedRecords.length).toBe(recordCount);

            flattenedRecords.forEach((record, index) => {
              expect(record.rowNumber).toBe(index + 1);
            });
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should handle empty array correctly', () => {
      const result = batchService.createBatches([]);

      expect(result.batches).toHaveLength(0);
      expect(result.totalRecords).toBe(0);
      expect(result.totalBatches).toBe(0);
    });

    it('should use default batch size of 500', () => {
      const records: ProductRecord[] = Array.from({ length: 1001 }, (_, i) => ({
        rowNumber: i + 1,
        name: `Name${i}`,
        email: `email${i}@test.com`,
        price: '100',
        category: 'Test',
      }));

      const result = batchService.createBatches(records);

      // With 1001 records and batch size 500, should have 3 batches
      expect(result.totalBatches).toBe(3);
      expect(result.batches[0].records.length).toBe(500);
      expect(result.batches[1].records.length).toBe(500);
      expect(result.batches[2].records.length).toBe(1);
    });
  });
});
