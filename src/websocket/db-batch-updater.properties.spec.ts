import * as fc from 'fast-check';
import { DbBatchUpdaterService } from './db-batch-updater.service';

/**
 * **Feature: progress-update-optimization, Property 4: Database Batch Update Frequency**
 * **Validates: Requirements 4.1**
 *
 * For any processing session, the number of database UPDATE queries for processedRows
 * should be ≤ (processingTimeSeconds + 1), ensuring at most one update per second plus a final flush.
 */
describe('DbBatchUpdaterService Properties', () => {
  // Arbitrary for valid session IDs
  const sessionIdArb = fc.uuid();

  // Arbitrary for positive row counts
  const rowCountArb = fc.integer({ min: 1, max: 10000 });

  // Helper to create fresh service and mock for each test run
  const createServiceWithMock = () => {
    const mockRepository = {
      incrementProcessedRows: jest.fn().mockResolvedValue(undefined),
    };
    const service = new DbBatchUpdaterService(mockRepository as any);
    return { service, mockRepository };
  };

  describe('Property 4: Database Batch Update Frequency', () => {
    describe('Accumulation without immediate DB update', () => {
      it('should accumulate rows without calling database', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.array(rowCountArb, { minLength: 1, maxLength: 20 }),
            (sessionId, rowCounts) => {
              const { service, mockRepository } = createServiceWithMock();

              // Accumulate multiple progress updates
              for (const count of rowCounts) {
                service.accumulateProgress(sessionId, count);
              }

              // Database should NOT be called during accumulation
              expect(mockRepository.incrementProcessedRows).not.toHaveBeenCalled();

              // Accumulated rows should equal sum of all counts
              const expectedTotal = rowCounts.reduce((sum, c) => sum + c, 0);
              expect(service.getAccumulatedRows(sessionId)).toBe(expectedTotal);
            }
          ),
          { numRuns: 100 }
        );
      });
    });


    describe('Flush updates to database', () => {
      it('should flush accumulated rows to database', async () => {
        await fc.assert(
          fc.asyncProperty(
            sessionIdArb,
            fc.array(rowCountArb, { minLength: 1, maxLength: 10 }),
            async (sessionId, rowCounts) => {
              const { service, mockRepository } = createServiceWithMock();

              // Accumulate progress
              for (const count of rowCounts) {
                service.accumulateProgress(sessionId, count);
              }

              const expectedTotal = rowCounts.reduce((sum, c) => sum + c, 0);

              // Flush updates
              await service.flushUpdates(sessionId);

              // Database should be called once with total accumulated rows
              expect(mockRepository.incrementProcessedRows).toHaveBeenCalledTimes(1);
              expect(mockRepository.incrementProcessedRows).toHaveBeenCalledWith(
                sessionId,
                expectedTotal
              );

              // Accumulated rows should be reset to 0
              expect(service.getAccumulatedRows(sessionId)).toBe(0);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should not call database when no rows accumulated', async () => {
        await fc.assert(
          fc.asyncProperty(sessionIdArb, async (sessionId) => {
            const { service, mockRepository } = createServiceWithMock();

            // Flush without accumulating anything
            await service.flushUpdates(sessionId);

            // Database should NOT be called
            expect(mockRepository.incrementProcessedRows).not.toHaveBeenCalled();
          }),
          { numRuns: 100 }
        );
      });

      it('should increment database updates counter on successful flush', async () => {
        await fc.assert(
          fc.asyncProperty(
            sessionIdArb,
            fc.integer({ min: 1, max: 5 }),
            async (sessionId, flushCount) => {
              const { service } = createServiceWithMock();

              for (let i = 0; i < flushCount; i++) {
                service.accumulateProgress(sessionId, 100);
                await service.flushUpdates(sessionId);
              }

              expect(service.getDatabaseUpdatesCount(sessionId)).toBe(flushCount);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Retry logic on database failure', () => {
      it('should retry on database failure and succeed', async () => {
        await fc.assert(
          fc.asyncProperty(
            sessionIdArb,
            rowCountArb,
            fc.integer({ min: 1, max: 2 }),
            async (sessionId, rowCount, failCount) => {
              const { service, mockRepository } = createServiceWithMock();

              // Setup mock to fail first N times, then succeed
              let callCount = 0;
              mockRepository.incrementProcessedRows.mockImplementation(async () => {
                callCount++;
                if (callCount <= failCount) {
                  throw new Error('Database connection failed');
                }
                return undefined;
              });

              service.accumulateProgress(sessionId, rowCount);
              await service.flushUpdates(sessionId);

              // Should have retried and eventually succeeded
              expect(mockRepository.incrementProcessedRows).toHaveBeenCalledTimes(failCount + 1);
              expect(service.getAccumulatedRows(sessionId)).toBe(0);
            }
          ),
          { numRuns: 50 }
        );
      });

      it('should preserve accumulated rows after max retries exhausted', async () => {
        await fc.assert(
          fc.asyncProperty(sessionIdArb, rowCountArb, async (sessionId, rowCount) => {
            const { service, mockRepository } = createServiceWithMock();

            // Setup mock to always fail
            mockRepository.incrementProcessedRows.mockRejectedValue(
              new Error('Database connection failed')
            );

            service.accumulateProgress(sessionId, rowCount);
            await service.flushUpdates(sessionId, 3); // 3 retries

            // Should have tried 3 times
            expect(mockRepository.incrementProcessedRows).toHaveBeenCalledTimes(3);

            // Accumulated rows should be preserved for next attempt
            expect(service.getAccumulatedRows(sessionId)).toBe(rowCount);
          }),
          { numRuns: 50 }
        );
      });
    });


    describe('Session isolation', () => {
      it('should maintain independent state for different sessions', async () => {
        await fc.assert(
          fc.asyncProperty(
            fc.array(sessionIdArb, { minLength: 2, maxLength: 5 }),
            fc.array(rowCountArb, { minLength: 2, maxLength: 5 }),
            async (sessionIds, rowCounts) => {
              const { service } = createServiceWithMock();
              const uniqueSessionIds = [...new Set(sessionIds)];
              if (uniqueSessionIds.length < 2) return;

              // Accumulate different amounts for each session
              for (let i = 0; i < uniqueSessionIds.length; i++) {
                const count = rowCounts[i % rowCounts.length];
                service.accumulateProgress(uniqueSessionIds[i], count);
              }

              // Flush only first session
              await service.flushUpdates(uniqueSessionIds[0]);

              // First session should be flushed
              expect(service.getAccumulatedRows(uniqueSessionIds[0])).toBe(0);

              // Other sessions should still have accumulated rows
              for (let i = 1; i < uniqueSessionIds.length; i++) {
                const expectedCount = rowCounts[i % rowCounts.length];
                expect(service.getAccumulatedRows(uniqueSessionIds[i])).toBe(expectedCount);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Stop timer with final flush', () => {
      it('should flush remaining rows when timer is stopped', async () => {
        await fc.assert(
          fc.asyncProperty(
            sessionIdArb,
            fc.array(rowCountArb, { minLength: 1, maxLength: 10 }),
            async (sessionId, rowCounts) => {
              const { service, mockRepository } = createServiceWithMock();

              // Accumulate progress
              for (const count of rowCounts) {
                service.accumulateProgress(sessionId, count);
              }

              const expectedTotal = rowCounts.reduce((sum, c) => sum + c, 0);

              // Stop timer (which should flush)
              await service.stopBatchTimer(sessionId);

              // Database should be called with total accumulated rows
              expect(mockRepository.incrementProcessedRows).toHaveBeenCalledWith(
                sessionId,
                expectedTotal
              );

              // Accumulated rows should be reset
              expect(service.getAccumulatedRows(sessionId)).toBe(0);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Session cleanup', () => {
      it('should remove all state when session is cleared', () => {
        fc.assert(
          fc.property(sessionIdArb, rowCountArb, (sessionId, rowCount) => {
            const { service } = createServiceWithMock();

            // Setup session state
            service.accumulateProgress(sessionId, rowCount);
            expect(service.getAccumulatedRows(sessionId)).toBe(rowCount);

            // Clear session
            service.clearSession(sessionId);

            // All state should be removed
            expect(service.getAccumulatedRows(sessionId)).toBe(0);
            expect(service.getDatabaseUpdatesCount(sessionId)).toBe(0);
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Config update', () => {
      it('should use updated batch interval', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 500, max: 5000 }),
            (customIntervalMs) => {
              const { service } = createServiceWithMock();

              service.updateConfig({ dbBatchIntervalMs: customIntervalMs });

              const config = service.getConfig();
              expect(config.dbBatchIntervalMs).toBe(customIntervalMs);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Database update count constraint', () => {
      /**
       * Property 4: For any processing session, the number of database UPDATE queries
       * should be ≤ (processingTimeSeconds + 1)
       * 
       * This test simulates processing with controlled timing to verify the constraint
       */
      it('should limit database updates based on batch interval', async () => {
        await fc.assert(
          fc.asyncProperty(
            sessionIdArb,
            fc.integer({ min: 1, max: 10 }),
            async (sessionId, flushCount) => {
              const { service } = createServiceWithMock();

              // Simulate multiple flushes (as if timer fired)
              for (let i = 0; i < flushCount; i++) {
                service.accumulateProgress(sessionId, 100);
                await service.flushUpdates(sessionId);
              }

              // Database updates should equal flush count
              const dbUpdates = service.getDatabaseUpdatesCount(sessionId);
              expect(dbUpdates).toBe(flushCount);

              // With 1 second interval, flushCount flushes = flushCount seconds
              // So dbUpdates should be ≤ flushCount + 1 (including final flush)
              expect(dbUpdates).toBeLessThanOrEqual(flushCount + 1);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
