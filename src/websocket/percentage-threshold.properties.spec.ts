import * as fc from 'fast-check';
import { PercentageThresholdService } from './percentage-threshold.service';
import { DEFAULT_CONFIG } from './progress-optimization.config';

/**
 * **Feature: progress-update-optimization, Property 3: Percentage Threshold Enforcement**
 * **Validates: Requirements 3.1, 3.2**
 *
 * For any progress update with percentage P and last emitted percentage L:
 * - If |P - L| < 0.5% and P ≠ 0% and P ≠ 100%, the update should be skipped
 * - If |P - L| ≥ 0.5% or P = 0% or P = 100%, the update should be allowed (subject to throttling)
 */
describe('PercentageThresholdService Properties', () => {
  let service: PercentageThresholdService;

  // Arbitrary for valid session IDs
  const sessionIdArb = fc.uuid();

  // Arbitrary for valid percentages (0-100)
  const percentageArb = fc.float({ min: Math.fround(0), max: Math.fround(100), noNaN: true });

  // Arbitrary for non-boundary percentages (excluding 0 and 100)
  const nonBoundaryPercentageArb = fc.float({ min: Math.fround(0.01), max: Math.fround(99.99), noNaN: true });

  beforeEach(() => {
    service = new PercentageThresholdService();
  });

  describe('Property 3: Percentage Threshold Enforcement', () => {
    describe('Boundary cases always pass (0% and 100%)', () => {
      it('should always allow 0% regardless of last emitted percentage', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            nonBoundaryPercentageArb,
            (sessionId, lastPercentage) => {
              // Record a previous percentage
              service.recordPercentage(sessionId, lastPercentage);

              // 0% should always pass
              expect(service.exceedsThreshold(sessionId, 0)).toBe(true);
              expect(service.isBoundaryCase(0)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should always allow 100% regardless of last emitted percentage', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            nonBoundaryPercentageArb,
            (sessionId, lastPercentage) => {
              // Record a previous percentage
              service.recordPercentage(sessionId, lastPercentage);

              // 100% should always pass
              expect(service.exceedsThreshold(sessionId, 100)).toBe(true);
              expect(service.isBoundaryCase(100)).toBe(true);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should identify boundary cases correctly', () => {
        fc.assert(
          fc.property(nonBoundaryPercentageArb, (percentage) => {
            // Non-boundary percentages should not be boundary cases
            expect(service.isBoundaryCase(percentage)).toBe(false);
          }),
          { numRuns: 100 }
        );

        // Explicit boundary checks
        expect(service.isBoundaryCase(0)).toBe(true);
        expect(service.isBoundaryCase(100)).toBe(true);
      });
    });

    describe('Threshold enforcement for non-boundary cases', () => {
      it('should skip updates when change is below threshold', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            // Generate a base percentage that allows room for small changes
            fc.float({ min: Math.fround(1), max: Math.fround(99), noNaN: true }),
            // Generate a small change below threshold (0.5%)
            fc.float({ min: Math.fround(0), max: Math.fround(0.49), noNaN: true }),
            fc.boolean(),
            (sessionId, basePercentage, smallChange, positive) => {
              // Record base percentage
              service.recordPercentage(sessionId, basePercentage);

              // Calculate new percentage with small change
              const direction = positive ? 1 : -1;
              let newPercentage = basePercentage + smallChange * direction;

              // Ensure within valid range and not boundary
              newPercentage = Math.max(0.01, Math.min(99.99, newPercentage));

              // If change is below threshold, should not exceed threshold
              const actualChange = Math.abs(newPercentage - basePercentage);
              if (actualChange < DEFAULT_CONFIG.percentageThreshold) {
                expect(service.exceedsThreshold(sessionId, newPercentage)).toBe(false);
              }
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should allow updates when change meets or exceeds threshold', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            // Generate a base percentage that allows room for changes
            fc.float({ min: Math.fround(1), max: Math.fround(98), noNaN: true }),
            // Generate a change at or above threshold (0.5% to 10%)
            fc.float({ min: Math.fround(0.5), max: Math.fround(10), noNaN: true }),
            fc.boolean(),
            (sessionId, basePercentage, largeChange, positive) => {
              // Record base percentage
              service.recordPercentage(sessionId, basePercentage);

              // Calculate new percentage with large change
              const direction = positive ? 1 : -1;
              let newPercentage = basePercentage + largeChange * direction;

              // Ensure within valid range and not boundary
              newPercentage = Math.max(0.01, Math.min(99.99, newPercentage));

              // If change meets threshold, should exceed threshold
              const actualChange = Math.abs(newPercentage - basePercentage);
              if (actualChange >= DEFAULT_CONFIG.percentageThreshold) {
                expect(service.exceedsThreshold(sessionId, newPercentage)).toBe(true);
              }
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('First update always passes', () => {
      it('should allow first update for new sessions', () => {
        fc.assert(
          fc.property(sessionIdArb, percentageArb, (sessionId, percentage) => {
            // New session with no previous state should always pass
            expect(service.exceedsThreshold(sessionId, percentage)).toBe(true);
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Recording updates state correctly', () => {
      it('should track last emitted percentage after recording', () => {
        fc.assert(
          fc.property(sessionIdArb, percentageArb, (sessionId, percentage) => {
            service.recordPercentage(sessionId, percentage);

            expect(service.getLastEmittedPercentage(sessionId)).toBe(percentage);
            expect(service.hasSession(sessionId)).toBe(true);
          }),
          { numRuns: 100 }
        );
      });

      it('should update last emitted percentage on subsequent recordings', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            fc.array(percentageArb, { minLength: 2, maxLength: 10 }),
            (sessionId, percentages) => {
              // Record multiple percentages
              for (const percentage of percentages) {
                service.recordPercentage(sessionId, percentage);
              }

              // Last recorded should be stored
              const lastPercentage = percentages[percentages.length - 1];
              expect(service.getLastEmittedPercentage(sessionId)).toBe(lastPercentage);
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
            sessionIdArb,
            sessionIdArb,
            percentageArb,
            percentageArb,
            (session1, session2, percentage1, percentage2) => {
              // Skip if same session
              if (session1 === session2) return;

              service.recordPercentage(session1, percentage1);
              service.recordPercentage(session2, percentage2);

              // Each session should have its own state
              expect(service.getLastEmittedPercentage(session1)).toBe(percentage1);
              expect(service.getLastEmittedPercentage(session2)).toBe(percentage2);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Session cleanup', () => {
      it('should remove all state when session is cleared', () => {
        fc.assert(
          fc.property(sessionIdArb, percentageArb, (sessionId, percentage) => {
            // Set up session state
            service.recordPercentage(sessionId, percentage);
            expect(service.hasSession(sessionId)).toBe(true);

            // Clear session
            service.clearSession(sessionId);

            // All state should be removed
            expect(service.hasSession(sessionId)).toBe(false);
            expect(service.getLastEmittedPercentage(sessionId)).toBeNull();
            // New session should pass threshold check
            expect(service.exceedsThreshold(sessionId, 50)).toBe(true);
          }),
          { numRuns: 100 }
        );
      });
    });

    describe('Percentage change calculation', () => {
      it('should calculate correct percentage change', () => {
        fc.assert(
          fc.property(
            sessionIdArb,
            percentageArb,
            percentageArb,
            (sessionId, lastPercentage, currentPercentage) => {
              service.recordPercentage(sessionId, lastPercentage);

              const expectedChange = Math.abs(currentPercentage - lastPercentage);
              const actualChange = service.getPercentageChange(sessionId, currentPercentage);

              expect(actualChange).toBeCloseTo(expectedChange, 5);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should return current percentage as change for new sessions', () => {
        fc.assert(
          fc.property(sessionIdArb, percentageArb, (sessionId, percentage) => {
            // No previous state
            const change = service.getPercentageChange(sessionId, percentage);
            expect(change).toBe(percentage);
          }),
          { numRuns: 100 }
        );
      });
    });
  });

  describe('Config update', () => {
    it('should use updated percentage threshold', () => {
      fc.assert(
        fc.property(
          sessionIdArb,
          fc.float({ min: Math.fround(0.1), max: Math.fround(5), noNaN: true }),
          fc.float({ min: Math.fround(10), max: Math.fround(90), noNaN: true }),
          (sessionId, customThreshold, basePercentage) => {
            const customConfig = {
              ...DEFAULT_CONFIG,
              percentageThreshold: customThreshold,
            };

            service.updateConfig(customConfig);
            service.recordPercentage(sessionId, basePercentage);

            // Change exactly at threshold should pass
            const atThreshold = basePercentage + customThreshold;
            if (atThreshold <= 99.99) {
              expect(service.exceedsThreshold(sessionId, atThreshold)).toBe(true);
            }

            // Change below threshold should fail (if not boundary)
            const belowThreshold = basePercentage + customThreshold * 0.5;
            if (belowThreshold > 0 && belowThreshold < 100) {
              expect(service.exceedsThreshold(sessionId, belowThreshold)).toBe(false);
            }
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
            service = new PercentageThresholdService();

            // Ensure unique session IDs
            const uniqueSessionIds = [...new Set(sessionIds)];

            // Record percentages for all sessions
            for (const sessionId of uniqueSessionIds) {
              service.recordPercentage(sessionId, 50);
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
