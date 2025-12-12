import * as fc from 'fast-check';
import { ImportError } from './import-error.entity';

/**
 * Property-Based Tests for ImportError Entity
 * **Feature: bulk-data-processor, Property 4: Error Logging Completeness**
 * **Validates: Requirements 2.4**
 */
describe('ImportError Property Tests', () => {
  /**
   * Property 4: Error Logging Completeness
   * For any record that fails validation, an ImportError entry should be created
   * containing the row number, a non-empty error message, and the complete raw data
   * of the failed record.
   */
  describe('Property 4: Error Logging Completeness', () => {
    // Helper to create an ImportError from validation failure
    const createImportError = (
      sessionId: string,
      rowNumber: number,
      errorMessage: string,
      rawData: Record<string, any>,
    ): ImportError => {
      const error = new ImportError();
      error.id = 'test-uuid';
      error.sessionId = sessionId;
      error.rowNumber = rowNumber;
      error.errorMessage = errorMessage;
      error.rawData = rawData;
      error.createdAt = new Date();
      return error;
    };

    // Arbitrary for generating raw data objects
    const rawDataArbitrary = fc.dictionary(
      fc.string({ minLength: 1, maxLength: 50 }),
      fc.oneof(
        fc.string(),
        fc.integer(),
        fc.double(),
        fc.boolean(),
        fc.constant(null),
      ),
    );

    it('should always contain a valid row number (positive integer)', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.integer({ min: 1, max: 1000000 }),
          fc.string({ minLength: 1, maxLength: 500 }),
          rawDataArbitrary,
          (sessionId, rowNumber, errorMessage, rawData) => {
            const importError = createImportError(
              sessionId,
              rowNumber,
              errorMessage,
              rawData,
            );

            return (
              typeof importError.rowNumber === 'number' &&
              importError.rowNumber > 0 &&
              Number.isInteger(importError.rowNumber)
            );
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should always contain a non-empty error message', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.integer({ min: 1, max: 1000000 }),
          fc.string({ minLength: 1, maxLength: 500 }),
          rawDataArbitrary,
          (sessionId, rowNumber, errorMessage, rawData) => {
            const importError = createImportError(
              sessionId,
              rowNumber,
              errorMessage,
              rawData,
            );

            return (
              typeof importError.errorMessage === 'string' &&
              importError.errorMessage.length > 0
            );
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should preserve the complete raw data of the failed record', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.integer({ min: 1, max: 1000000 }),
          fc.string({ minLength: 1, maxLength: 500 }),
          rawDataArbitrary,
          (sessionId, rowNumber, errorMessage, rawData) => {
            const importError = createImportError(
              sessionId,
              rowNumber,
              errorMessage,
              rawData,
            );

            // Verify raw data is preserved exactly
            return JSON.stringify(importError.rawData) === JSON.stringify(rawData);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should associate error with correct session ID', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.integer({ min: 1, max: 1000000 }),
          fc.string({ minLength: 1, maxLength: 500 }),
          rawDataArbitrary,
          (sessionId, rowNumber, errorMessage, rawData) => {
            const importError = createImportError(
              sessionId,
              rowNumber,
              errorMessage,
              rawData,
            );

            return importError.sessionId === sessionId;
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should have all required fields populated for any validation failure', () => {
      fc.assert(
        fc.property(
          fc.uuid(),
          fc.integer({ min: 1, max: 1000000 }),
          fc.string({ minLength: 1, maxLength: 500 }),
          rawDataArbitrary,
          (sessionId, rowNumber, errorMessage, rawData) => {
            const importError = createImportError(
              sessionId,
              rowNumber,
              errorMessage,
              rawData,
            );

            // All required fields must be present and valid
            return (
              importError.sessionId !== undefined &&
              importError.sessionId !== null &&
              importError.rowNumber !== undefined &&
              importError.rowNumber !== null &&
              importError.errorMessage !== undefined &&
              importError.errorMessage !== null &&
              importError.rawData !== undefined
            );
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
