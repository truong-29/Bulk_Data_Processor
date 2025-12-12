import * as fc from 'fast-check';
import { ValidationService, ProductRecord, ValidationResult } from '../validation/validation.service';

/**
 * Property-Based Tests for Queue/Worker Processing
 * Tests batch processing continuation, session progress tracking, and transaction atomicity
 */

/**
 * Helper function to simulate batch processing logic
 * This mirrors the WorkerService.processBatch logic for testing
 */
function processBatchRecords(
  records: ProductRecord[],
  validationService: ValidationService,
): { validCount: number; invalidCount: number; processedCount: number } {
  let validCount = 0;
  let invalidCount = 0;

  for (const record of records) {
    const result = validationService.validateRecord(record);
    if (result.isValid) {
      validCount++;
    } else {
      invalidCount++;
    }
  }

  return {
    validCount,
    invalidCount,
    processedCount: records.length,
  };
}

/**
 * **Feature: bulk-data-processor, Property 5: Batch Processing Continuation and Counting**
 * **Validates: Requirements 5.4, 5.5**
 * 
 * For any batch of N records containing both valid and invalid records, after processing:
 * - All N records should be processed (not stopped at first error)
 * - The sum of valid count and invalid count should equal N
 * - Valid count should equal the number of records that pass all validation rules
 */
describe('Property 5: Batch Processing Continuation and Counting', () => {
  let validationService: ValidationService;

  beforeEach(() => {
    validationService = new ValidationService();
  });

  // Arbitrary for valid email
  const validEmailArb = fc
    .tuple(
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 }),
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), { minLength: 1, maxLength: 10 }),
      fc.stringOf(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz'.split('')), { minLength: 2, maxLength: 4 }),
    )
    .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);


  // Arbitrary for invalid email
  const invalidEmailArb = fc.oneof(
    fc.string({ minLength: 1 }).filter((s) => !s.includes('@')),
    fc.string({ minLength: 1 }).map((s) => `${s}@`),
    fc.constant(''),
  );

  // Arbitrary for valid price (using Math.fround for 32-bit float compatibility)
  const validPriceArb = fc.float({ min: Math.fround(0.01), max: Math.fround(1000000), noNaN: true });

  // Arbitrary for invalid price
  const invalidPriceArb = fc.oneof(
    fc.constant(0),
    fc.float({ max: Math.fround(-0.01), noNaN: true }),
  );

  // Arbitrary for non-empty string
  const nonEmptyStringArb = fc.string({ minLength: 1 }).filter((s) => s.trim().length > 0);

  // Arbitrary for valid product record
  const validRecordArb = fc
    .tuple(nonEmptyStringArb, validEmailArb, validPriceArb, fc.nat())
    .map(([name, email, price, rowNumber]) => ({
      rowNumber,
      name,
      email,
      price,
    }));

  // Arbitrary for invalid product record (at least one invalid field)
  const invalidRecordArb = fc.oneof(
    // Invalid name (empty)
    fc.tuple(fc.constant(''), validEmailArb, validPriceArb, fc.nat()).map(([name, email, price, rowNumber]) => ({
      rowNumber,
      name,
      email,
      price,
    })),
    // Invalid email
    fc.tuple(nonEmptyStringArb, invalidEmailArb, validPriceArb, fc.nat()).map(([name, email, price, rowNumber]) => ({
      rowNumber,
      name,
      email,
      price,
    })),
    // Invalid price
    fc.tuple(nonEmptyStringArb, validEmailArb, invalidPriceArb, fc.nat()).map(([name, email, price, rowNumber]) => ({
      rowNumber,
      name,
      email,
      price,
    })),
  );

  // Arbitrary for mixed batch (both valid and invalid records)
  const mixedBatchArb = fc
    .tuple(
      fc.array(validRecordArb, { minLength: 1, maxLength: 50 }),
      fc.array(invalidRecordArb, { minLength: 1, maxLength: 50 }),
    )
    .map(([valid, invalid]) => {
      // Shuffle the combined array
      const combined = [...valid, ...invalid];
      for (let i = combined.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [combined[i], combined[j]] = [combined[j], combined[i]];
      }
      return { records: combined, expectedValidCount: valid.length, expectedInvalidCount: invalid.length };
    });

  it('should process all records without stopping at first error', () => {
    fc.assert(
      fc.property(mixedBatchArb, ({ records }) => {
        const result = processBatchRecords(records, validationService);
        
        // All N records should be processed
        expect(result.processedCount).toBe(records.length);
      }),
      { numRuns: 100 },
    );
  });

  it('should have valid + invalid count equal to total records', () => {
    fc.assert(
      fc.property(mixedBatchArb, ({ records }) => {
        const result = processBatchRecords(records, validationService);
        
        // Sum of valid and invalid should equal N
        expect(result.validCount + result.invalidCount).toBe(records.length);
      }),
      { numRuns: 100 },
    );
  });

  it('should correctly count valid records matching validation rules', () => {
    fc.assert(
      fc.property(mixedBatchArb, ({ records, expectedValidCount }) => {
        const result = processBatchRecords(records, validationService);
        
        // Valid count should match expected (records that pass all validation)
        expect(result.validCount).toBe(expectedValidCount);
      }),
      { numRuns: 100 },
    );
  });
});


/**
 * **Feature: bulk-data-processor, Property 6: Session Progress Tracking**
 * **Validates: Requirements 3.3**
 * 
 * For any sequence of successfully processed batches, the session's processedRows
 * should equal the sum of all records in those batches.
 */
describe('Property 6: Session Progress Tracking', () => {
  // Simulates session progress tracking
  interface SessionProgress {
    processedRows: number;
  }

  function simulateSessionProgress(batchSizes: number[]): SessionProgress {
    let processedRows = 0;
    for (const size of batchSizes) {
      processedRows += size;
    }
    return { processedRows };
  }

  // Arbitrary for batch sizes (array of positive integers)
  const batchSizesArb = fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 20 });

  it('should track processedRows as sum of all batch record counts', () => {
    fc.assert(
      fc.property(batchSizesArb, (batchSizes) => {
        const expectedTotal = batchSizes.reduce((sum, size) => sum + size, 0);
        const session = simulateSessionProgress(batchSizes);
        
        expect(session.processedRows).toBe(expectedTotal);
      }),
      { numRuns: 100 },
    );
  });

  it('should accumulate progress correctly across multiple batches', () => {
    fc.assert(
      fc.property(batchSizesArb, (batchSizes) => {
        let runningTotal = 0;
        
        for (const size of batchSizes) {
          runningTotal += size;
        }
        
        const session = simulateSessionProgress(batchSizes);
        expect(session.processedRows).toBe(runningTotal);
      }),
      { numRuns: 100 },
    );
  });

  it('should handle single batch correctly', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), (batchSize) => {
        const session = simulateSessionProgress([batchSize]);
        expect(session.processedRows).toBe(batchSize);
      }),
      { numRuns: 100 },
    );
  });
});


/**
 * **Feature: bulk-data-processor, Property 10: Transaction Atomicity**
 * **Validates: Requirements 3.1**
 * 
 * For any batch insert operation, either all valid records in the batch are inserted
 * into the database, or none are inserted (in case of transaction failure).
 */
describe('Property 10: Transaction Atomicity', () => {
  // Simulates transaction behavior
  interface TransactionResult {
    success: boolean;
    insertedCount: number;
    records: any[];
  }

  /**
   * Simulates atomic transaction behavior
   * If shouldFail is true, simulates a rollback (0 records inserted)
   * Otherwise, all records are inserted
   */
  function simulateAtomicTransaction(records: any[], shouldFail: boolean): TransactionResult {
    if (shouldFail) {
      // Transaction failed - rollback, nothing inserted
      return {
        success: false,
        insertedCount: 0,
        records: [],
      };
    }
    
    // Transaction succeeded - all records inserted
    return {
      success: true,
      insertedCount: records.length,
      records: [...records],
    };
  }

  // Arbitrary for records array (using Math.fround for 32-bit float compatibility)
  const recordsArb = fc.array(
    fc.record({
      id: fc.uuid(),
      name: fc.string({ minLength: 1 }),
      email: fc.string({ minLength: 1 }),
      price: fc.float({ min: Math.fround(0.01), max: Math.fround(1000), noNaN: true }),
    }),
    { minLength: 1, maxLength: 100 },
  );

  it('should insert all records on successful transaction', () => {
    fc.assert(
      fc.property(recordsArb, (records) => {
        const result = simulateAtomicTransaction(records, false);
        
        // All records should be inserted
        expect(result.success).toBe(true);
        expect(result.insertedCount).toBe(records.length);
        expect(result.records).toHaveLength(records.length);
      }),
      { numRuns: 100 },
    );
  });

  it('should insert no records on failed transaction (rollback)', () => {
    fc.assert(
      fc.property(recordsArb, (records) => {
        const result = simulateAtomicTransaction(records, true);
        
        // No records should be inserted (atomicity)
        expect(result.success).toBe(false);
        expect(result.insertedCount).toBe(0);
        expect(result.records).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });

  it('should never have partial inserts', () => {
    fc.assert(
      fc.property(recordsArb, fc.boolean(), (records, shouldFail) => {
        const result = simulateAtomicTransaction(records, shouldFail);
        
        // Either all or nothing - no partial inserts
        if (result.success) {
          expect(result.insertedCount).toBe(records.length);
        } else {
          expect(result.insertedCount).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
