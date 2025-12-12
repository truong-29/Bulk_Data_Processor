import * as fc from 'fast-check';
import { ThrottlerService } from './throttler.service';
import { ProgressData } from './websocket.types';
import { DEFAULT_CONFIG } from './progress-optimization.config';
import { UploadStatus } from '../entities/upload-status.enum';

/**
 * **Feature: progress-update-optimization, Property 2: Time-based Throttling Correctness**
 * **Validates: Requirements 2.1, 2.2, 2.4**
 *
 * For any sequence of progress events for a session:
 * - The time between any two consecutive WebSocket emissions should be ≥ 100ms
 * - When multiple events occur within 100ms, only the most recent progress data should be emitted
 * - The accumulated progress data should always reflect the latest state without data loss
 */
describe('ThrottlerService Properties', () => {
  let service: ThrottlerService;

  // Helper to create valid ProgressData
  const createProgressData = (
    sessionId: string,
    percentage: number,
    processedRows: number,
    totalRows: number
  ): ProgressData => ({
    sessionId,
    percentage,
    processedRows,
    totalRows,
    status: UploadStatus.PROCESSING,
  });

  // Arbitrary for valid session IDs
  const sessionIdArb = fc.uuid();

  // Arbitrary for valid ProgressData
  const progressDataArb = (sessionId: string) =>
    fc.record({
      sessionId: fc.constant(sessionId),
      percentage: fc.float({ min: 0, max: 100, noNaN: true }),
      processedRows: fc.integer({ min: 0, max: 1_000_000 }),
      totalRows: fc.integer({ min: 1, max: 1_000_000 }),
      status: fc.constant(UploadStatus.PROCESSING),
    });

  beforeEach(() => {
    service = new ThrottlerService();
  });

  describe('Property 2: Time-based Throttling Correctness', () => {
    describe('Initial state allows emission', () => {
      it('should allow emission for new sessions', () => {
        fc.assert(
          fc.property(sessionIdArb, (sessionId) => {
            // New session should always be able to emit
            expect(service.canEmit(sessionId)).toBe(true);
          }),
          { numRuns: 100 }
        );
      });
    });


    describe('Throttle window enforcement (≥ 100ms between emissions)', () => {
      it('should block emission immediately after recording', () => {
        fc.assert(
          fc.property(sessionIdArb, (sessionId) => {
            // Record an emission
            service.recordEmission(sessionId);
            
            // Immediately after, should not be able to emit
            // (assuming test runs faster than 100ms)
            expect(service.canEmit(sessionId)).toBe(false);
          }),
          { numRuns: 100 }
        );
      });

      it('should report correct time remaining after emission', () => {
        fc.assert(
          fc.property(sessionIdArb, (sessionId) => {
            service.recordEmission(sessionId);
            
            const timeRemaining = service.getTimeUntilCanEmit(sessionId);
            
            // Time remaining should be positive and <= throttleIntervalMs
            expect(timeRemaining).toBeGreaterThan(0);
            expect(timeRemaining).toBeLessThanOrEqual(
              DEFAULT_CONFIG.throttleIntervalMs
            );
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Most recent progress data is preserved', () => {
      it('should store and retrieve pending progress correctly', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.integer({ min: 0, max: 100 }),
            fc.integer({ min: 0, max: 1000 }),
            fc.integer({ min: 1, max: 1000 }),
            (sessionId, percentage, processedRows, totalRows) => {
              const progressData = createProgressData(
                sessionId,
                percentage,
                processedRows,
                totalRows
              );

              service.setPendingProgress(sessionId, progressData);
              const retrieved = service.getPendingProgress(sessionId);

              expect(retrieved).toEqual(progressData);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should overwrite previous pending progress with most recent', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 2, maxLength: 10 }),
            (sessionId, percentages) => {
              const totalRows = 1000;

              // Set multiple pending progress updates
              for (const percentage of percentages) {
                const processedRows = Math.floor((percentage / 100) * totalRows);
                const progressData = createProgressData(
                  sessionId,
                  percentage,
                  processedRows,
                  totalRows
                );
                service.setPendingProgress(sessionId, progressData);
              }

              // Only the last one should be stored
              const lastPercentage = percentages[percentages.length - 1];
              const lastProcessedRows = Math.floor((lastPercentage / 100) * totalRows);
              const retrieved = service.getPendingProgress(sessionId);

              expect(retrieved?.percentage).toBe(lastPercentage);
              expect(retrieved?.processedRows).toBe(lastProcessedRows);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Emission clears pending progress', () => {
      it('should clear pending progress after recording emission', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.integer({ min: 0, max: 100 }),
            fc.integer({ min: 0, max: 1000 }),
            fc.integer({ min: 1, max: 1000 }),
            (sessionId, percentage, processedRows, totalRows) => {
              const progressData = createProgressData(
                sessionId,
                percentage,
                processedRows,
                totalRows
              );

              // Set pending progress
              service.setPendingProgress(sessionId, progressData);
              expect(service.getPendingProgress(sessionId)).not.toBeNull();

              // Record emission
              service.recordEmission(sessionId);

              // Pending should be cleared
              expect(service.getPendingProgress(sessionId)).toBeNull();
            }
          ),
          { numRuns: 100 }
        );
      });
    });


    describe('Session isolation', () => {
      it('should maintain independent state for different sessions', () => {
        fc.assert(
          fc.property(
            fc.array(sessionIdArb, { minLength: 2, maxLength: 5 }),
            (sessionIds) => {
              // Ensure unique session IDs
              const uniqueSessionIds = [...new Set(sessionIds)];
              if (uniqueSessionIds.length < 2) return; // Need at least 2 unique sessions

              const [session1, session2] = uniqueSessionIds;

              // Record emission for session1
              service.recordEmission(session1);

              // Session1 should be throttled
              expect(service.canEmit(session1)).toBe(false);

              // Session2 should still be able to emit
              expect(service.canEmit(session2)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should store pending progress independently per session', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            sessionIdArb,
            fc.integer({ min: 10, max: 50 }),
            fc.integer({ min: 60, max: 100 }),
            (session1, session2, percentage1, percentage2) => {
              // Skip if same session
              if (session1 === session2) return;

              const progress1 = createProgressData(session1, percentage1, percentage1 * 10, 1000);
              const progress2 = createProgressData(session2, percentage2, percentage2 * 10, 1000);

              service.setPendingProgress(session1, progress1);
              service.setPendingProgress(session2, progress2);

              // Each session should have its own pending progress
              expect(service.getPendingProgress(session1)?.percentage).toBe(percentage1);
              expect(service.getPendingProgress(session2)?.percentage).toBe(percentage2);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Session cleanup', () => {
      it('should remove all state when session is cleared', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.integer({ min: 0, max: 100 }),
            (sessionId, percentage) => {
              const progressData = createProgressData(sessionId, percentage, percentage * 10, 1000);

              // Set up session state
              service.recordEmission(sessionId);
              service.setPendingProgress(sessionId, progressData);

              expect(service.hasSession(sessionId)).toBe(true);

              // Clear session
              service.clearSession(sessionId);

              // All state should be removed
              expect(service.hasSession(sessionId)).toBe(false);
              expect(service.getPendingProgress(sessionId)).toBeNull();
              expect(service.canEmit(sessionId)).toBe(true); // New session can emit
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('No data loss during throttling', () => {
      it('should preserve latest progress data while throttled', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.array(
              fc.record({
                percentage: fc.integer({ min: 1, max: 100 }),
                processedRows: fc.integer({ min: 1, max: 10000 }),
              }),
              { minLength: 1, maxLength: 20 }
            ),
            (sessionId, progressUpdates) => {
              const totalRows = 10000;

              // Record initial emission to start throttling
              service.recordEmission(sessionId);

              // Simulate multiple progress updates during throttle window
              for (const update of progressUpdates) {
                const progressData = createProgressData(
                  sessionId,
                  update.percentage,
                  update.processedRows,
                  totalRows
                );
                service.setPendingProgress(sessionId, progressData);
              }

              // The pending progress should be the last update
              const lastUpdate = progressUpdates[progressUpdates.length - 1];
              const pending = service.getPendingProgress(sessionId);

              expect(pending).not.toBeNull();
              expect(pending?.percentage).toBe(lastUpdate.percentage);
              expect(pending?.processedRows).toBe(lastUpdate.processedRows);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });


  describe('Config update', () => {
    it('should use updated throttle interval', () => {
      fc.assert(
        fc.property(
          sessionIdArb,
          fc.integer({ min: 50, max: 500 }),
          (sessionId, customThrottleMs) => {
            const customConfig = {
              ...DEFAULT_CONFIG,
              throttleIntervalMs: customThrottleMs,
            };

            service.updateConfig(customConfig);
            service.recordEmission(sessionId);

            const timeRemaining = service.getTimeUntilCanEmit(sessionId);

            // Time remaining should be based on custom config
            expect(timeRemaining).toBeLessThanOrEqual(customThrottleMs);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Active session tracking', () => {
    it('should correctly count active sessions', () => {
      fc.assert(
        fc.property(
          fc.array(sessionIdArb, { minLength: 1, maxLength: 10 }),
          (sessionIds) => {
            // Reset service
            service = new ThrottlerService();

            // Ensure unique session IDs
            const uniqueSessionIds = [...new Set(sessionIds)];

            // Record emissions for all sessions
            for (const sessionId of uniqueSessionIds) {
              service.recordEmission(sessionId);
            }

            expect(service.getActiveSessionCount()).toBe(uniqueSessionIds.length);

            // Clear one session
            if (uniqueSessionIds.length > 0) {
              service.clearSession(uniqueSessionIds[0]);
              expect(service.getActiveSessionCount()).toBe(uniqueSessionIds.length - 1);
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
