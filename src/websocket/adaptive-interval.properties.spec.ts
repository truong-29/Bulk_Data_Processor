import * as fc from 'fast-check';
import { AdaptiveIntervalService } from './adaptive-interval.service';
import { DEFAULT_CONFIG } from './progress-optimization.config';

/**
 * **Feature: progress-update-optimization, Property 1: Adaptive Interval Calculation**
 * **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5**
 *
 * For any total row count N > 0:
 * - If N < 10,000, the calculated interval should be 100
 * - If 10,000 ≤ N < 100,000, the calculated interval should be 500
 * - If N ≥ 100,000, the calculated interval should be 1,000
 * - The resulting interval should ensure N / interval ≤ 1,000 (max messages constraint)
 */
describe('AdaptiveIntervalService Properties', () => {
  let service: AdaptiveIntervalService;

  beforeEach(() => {
    service = new AdaptiveIntervalService();
  });

  describe('Property 1: Adaptive Interval Calculation', () => {
    describe('Small files (< 10,000 rows) should use interval 100', () => {
      it('should return interval 100 for small files', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: DEFAULT_CONFIG.smallFileThreshold - 1 }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              // For small files, base interval is 100
              // But max messages constraint may increase it
              const minIntervalForMaxMessages = Math.ceil(
                totalRows / DEFAULT_CONFIG.maxWebSocketMessages
              );
              const expectedInterval = Math.max(
                DEFAULT_CONFIG.smallFileInterval,
                minIntervalForMaxMessages
              );
              expect(interval).toBe(expectedInterval);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Medium files (10,000 - 100,000 rows) should use interval 500', () => {
      it('should return interval 500 for medium files', () => {
        fc.assert(
          fc.property(
            fc.integer({
              min: DEFAULT_CONFIG.smallFileThreshold,
              max: DEFAULT_CONFIG.mediumFileThreshold - 1,
            }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              // For medium files, base interval is 500
              // But max messages constraint may increase it
              const minIntervalForMaxMessages = Math.ceil(
                totalRows / DEFAULT_CONFIG.maxWebSocketMessages
              );
              const expectedInterval = Math.max(
                DEFAULT_CONFIG.mediumFileInterval,
                minIntervalForMaxMessages
              );
              expect(interval).toBe(expectedInterval);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Large files (>= 100,000 rows) should use interval 1000', () => {
      it('should return interval 1000 for large files', () => {
        fc.assert(
          fc.property(
            fc.integer({
              min: DEFAULT_CONFIG.mediumFileThreshold,
              max: 10_000_000,
            }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              // For large files, base interval is 1000
              // But max messages constraint may increase it
              const minIntervalForMaxMessages = Math.ceil(
                totalRows / DEFAULT_CONFIG.maxWebSocketMessages
              );
              const expectedInterval = Math.max(
                DEFAULT_CONFIG.largeFileInterval,
                minIntervalForMaxMessages
              );
              expect(interval).toBe(expectedInterval);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Max messages constraint (totalRows / interval <= 1000)', () => {
      it('should ensure total messages never exceed maxWebSocketMessages', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 10_000_000 }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              const maxMessages = Math.ceil(totalRows / interval);
              expect(maxMessages).toBeLessThanOrEqual(
                DEFAULT_CONFIG.maxWebSocketMessages
              );
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Interval is always positive', () => {
      it('should return positive interval for any positive row count', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 10_000_000 }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              expect(interval).toBeGreaterThan(0);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    describe('Edge cases', () => {
      it('should handle zero rows', () => {
        const interval = service.calculateInterval(0);
        expect(interval).toBe(1);
      });

      it('should handle negative rows', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: -1000, max: -1 }),
            (totalRows) => {
              const interval = service.calculateInterval(totalRows);
              expect(interval).toBe(1);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });

  describe('shouldEmitByInterval', () => {
    it('should emit when processedRows is multiple of interval', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: 1, max: 100 }),
          (interval, multiplier) => {
            const processedRows = interval * multiplier;
            expect(service.shouldEmitByInterval(processedRows, interval)).toBe(
              true
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should not emit when processedRows is not multiple of interval', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 2, max: 1000 }),
          fc.integer({ min: 1, max: 100 }),
          fc.integer({ min: 1, max: 999 }),
          (interval, multiplier, offset) => {
            // Ensure offset doesn't make it a multiple
            const adjustedOffset = offset % interval;
            if (adjustedOffset === 0) return; // Skip if it would be a multiple
            
            const processedRows = interval * multiplier + adjustedOffset;
            expect(service.shouldEmitByInterval(processedRows, interval)).toBe(
              false
            );
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should return false for zero processed rows', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          (interval) => {
            expect(service.shouldEmitByInterval(0, interval)).toBe(false);
          }
        ),
        { numRuns: 100 }
      );
    });

    it('should return true for invalid interval (<=0)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 1000 }),
          fc.integer({ min: -100, max: 0 }),
          (processedRows, invalidInterval) => {
            expect(
              service.shouldEmitByInterval(processedRows, invalidInterval)
            ).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  });

  describe('Config update', () => {
    it('should use updated config values', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 5000 }),
          fc.integer({ min: 5001, max: 50000 }),
          fc.integer({ min: 50001, max: 500000 }),
          fc.integer({ min: 10, max: 500 }),
          fc.integer({ min: 100, max: 2000 }),
          fc.integer({ min: 500, max: 5000 }),
          (
            smallThreshold,
            mediumThreshold,
            totalRows,
            smallInterval,
            mediumInterval,
            largeInterval
          ) => {
            const customConfig = {
              ...DEFAULT_CONFIG,
              smallFileThreshold: smallThreshold,
              mediumFileThreshold: mediumThreshold,
              smallFileInterval: smallInterval,
              mediumFileInterval: mediumInterval,
              largeFileInterval: largeInterval,
            };

            service.updateConfig(customConfig);

            // Test with a value in the large file range
            const interval = service.calculateInterval(totalRows);
            const minIntervalForMaxMessages = Math.ceil(
              totalRows / customConfig.maxWebSocketMessages
            );

            let expectedBaseInterval: number;
            if (totalRows < smallThreshold) {
              expectedBaseInterval = smallInterval;
            } else if (totalRows < mediumThreshold) {
              expectedBaseInterval = mediumInterval;
            } else {
              expectedBaseInterval = largeInterval;
            }

            const expectedInterval = Math.max(
              expectedBaseInterval,
              minIntervalForMaxMessages
            );
            expect(interval).toBe(expectedInterval);
          }
        ),
        { numRuns: 100 }
      );
    });
  });
});
