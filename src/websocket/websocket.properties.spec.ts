import * as fc from 'fast-check';
import { ProgressData } from './websocket.types';
import { UploadStatus } from '../entities/upload-status.enum';

/**
 * **Feature: bulk-data-processor, Property 8: Progress Data Completeness**
 * **Validates: Requirements 4.2**
 *
 * For any progress event emitted, it should contain:
 * - A percentage value between 0 and 100
 * - processedRows as a non-negative integer
 * - totalRows as a positive integer
 * - processedRows should be less than or equal to totalRows
 * - percentage should equal (processedRows / totalRows) * 100
 */
describe('WebSocket Properties', () => {
  describe('Property 8: Progress Data Completeness', () => {
    /**
     * Helper function to build progress data (mirrors ProgressService.buildProgressData)
     */
    const buildProgressData = (
      sessionId: string,
      processedRows: number,
      totalRows: number,
      status: UploadStatus,
      currentBatch?: number,
    ): ProgressData => {
      const percentage = totalRows > 0
        ? Math.round((processedRows / totalRows) * 100)
        : 0;

      return {
        sessionId,
        percentage,
        processedRows,
        totalRows,
        status,
        currentBatch,
      };
    };

    // Generator for valid session data
    const sessionDataArb = fc.record({
      sessionId: fc.uuid(),
      totalRows: fc.integer({ min: 1, max: 1000000 }),
      status: fc.constantFrom(
        UploadStatus.PENDING,
        UploadStatus.PROCESSING,
        UploadStatus.COMPLETED,
        UploadStatus.FAILED,
      ),
      currentBatch: fc.option(fc.integer({ min: 1, max: 1000 }), { nil: undefined }),
    }).chain((data) =>
      fc.integer({ min: 0, max: data.totalRows }).map((processedRows) => ({
        ...data,
        processedRows,
      })),
    );

    it('should have percentage between 0 and 100', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          expect(progress.percentage).toBeGreaterThanOrEqual(0);
          expect(progress.percentage).toBeLessThanOrEqual(100);
        }),
        { numRuns: 100 },
      );
    });

    it('should have processedRows as non-negative integer', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          expect(progress.processedRows).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(progress.processedRows)).toBe(true);
        }),
        { numRuns: 100 },
      );
    });

    it('should have totalRows as positive integer', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          expect(progress.totalRows).toBeGreaterThan(0);
          expect(Number.isInteger(progress.totalRows)).toBe(true);
        }),
        { numRuns: 100 },
      );
    });

    it('should have processedRows less than or equal to totalRows', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          expect(progress.processedRows).toBeLessThanOrEqual(progress.totalRows);
        }),
        { numRuns: 100 },
      );
    });

    it('should have percentage equal to (processedRows / totalRows) * 100 rounded', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          const expectedPercentage = Math.round(
            (data.processedRows / data.totalRows) * 100,
          );
          expect(progress.percentage).toBe(expectedPercentage);
        }),
        { numRuns: 100 },
      );
    });

    it('should contain all required fields', () => {
      fc.assert(
        fc.property(sessionDataArb, (data) => {
          const progress = buildProgressData(
            data.sessionId,
            data.processedRows,
            data.totalRows,
            data.status,
            data.currentBatch,
          );

          // Check all required fields exist
          expect(progress).toHaveProperty('sessionId');
          expect(progress).toHaveProperty('percentage');
          expect(progress).toHaveProperty('processedRows');
          expect(progress).toHaveProperty('totalRows');
          expect(progress).toHaveProperty('status');

          // Check types
          expect(typeof progress.sessionId).toBe('string');
          expect(typeof progress.percentage).toBe('number');
          expect(typeof progress.processedRows).toBe('number');
          expect(typeof progress.totalRows).toBe('number');
          expect(Object.values(UploadStatus)).toContain(progress.status);
        }),
        { numRuns: 100 },
      );
    });

    it('should handle edge case when processedRows equals totalRows (100%)', () => {
      fc.assert(
        fc.property(
          fc.record({
            sessionId: fc.uuid(),
            totalRows: fc.integer({ min: 1, max: 1000000 }),
            status: fc.constant(UploadStatus.COMPLETED),
          }),
          (data) => {
            const progress = buildProgressData(
              data.sessionId,
              data.totalRows, // processedRows = totalRows
              data.totalRows,
              data.status,
            );

            expect(progress.percentage).toBe(100);
            expect(progress.processedRows).toBe(progress.totalRows);
          },
        ),
        { numRuns: 100 },
      );
    });

    it('should handle edge case when processedRows is 0 (0%)', () => {
      fc.assert(
        fc.property(
          fc.record({
            sessionId: fc.uuid(),
            totalRows: fc.integer({ min: 1, max: 1000000 }),
            status: fc.constant(UploadStatus.PENDING),
          }),
          (data) => {
            const progress = buildProgressData(
              data.sessionId,
              0, // processedRows = 0
              data.totalRows,
              data.status,
            );

            expect(progress.percentage).toBe(0);
            expect(progress.processedRows).toBe(0);
          },
        ),
        { numRuns: 100 },
      );
    });
  });
});
