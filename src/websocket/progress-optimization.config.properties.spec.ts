import * as fc from 'fast-check';
import {
  ProgressOptimizationConfig,
  DEFAULT_CONFIG,
  loadConfigFromEnv,
  mergeConfig,
  validateConfig,
} from './progress-optimization.config';

/**
 * **Feature: progress-update-optimization, Property 5: Configuration Override Behavior**
 * **Validates: Requirements 6.2, 6.3**
 *
 * For any configuration value:
 * - If a valid custom value is provided, it should be used instead of the default
 * - If an invalid or missing value is provided, the default should be used
 * - Configuration changes should take effect without service restart
 */
describe('Progress Optimization Config Properties', () => {
  describe('Property 5: Configuration Override Behavior', () => {
    // Generator for valid config values
    const validConfigArb = fc.record({
      smallFileThreshold: fc.integer({ min: 1, max: 100000 }),
      mediumFileThreshold: fc.integer({ min: 100001, max: 1000000 }),
      smallFileInterval: fc.integer({ min: 1, max: 1000 }),
      mediumFileInterval: fc.integer({ min: 1, max: 5000 }),
      largeFileInterval: fc.integer({ min: 1, max: 10000 }),
      throttleIntervalMs: fc.integer({ min: 0, max: 1000 }),
      percentageThreshold: fc.float({ min: 0, max: 100, noNaN: true }),
      dbBatchIntervalMs: fc.integer({ min: 1, max: 10000 }),
      maxWebSocketMessages: fc.integer({ min: 1, max: 10000 }),
    });

    // Generator for partial config (some fields may be undefined)
    const partialConfigArb = fc.record({
      smallFileThreshold: fc.option(fc.integer({ min: 1, max: 100000 }), { nil: undefined }),
      mediumFileThreshold: fc.option(fc.integer({ min: 100001, max: 1000000 }), { nil: undefined }),
      smallFileInterval: fc.option(fc.integer({ min: 1, max: 1000 }), { nil: undefined }),
      mediumFileInterval: fc.option(fc.integer({ min: 1, max: 5000 }), { nil: undefined }),
      largeFileInterval: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: undefined }),
      throttleIntervalMs: fc.option(fc.integer({ min: 0, max: 1000 }), { nil: undefined }),
      percentageThreshold: fc.option(fc.float({ min: 0, max: 100, noNaN: true }), { nil: undefined }),
      dbBatchIntervalMs: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: undefined }),
      maxWebSocketMessages: fc.option(fc.integer({ min: 1, max: 10000 }), { nil: undefined }),
    });

    describe('mergeConfig - custom values override defaults', () => {
      it('should use custom value when provided', () => {
        fc.assert(
          fc.property(validConfigArb, (customConfig) => {
            const merged = mergeConfig(customConfig);

            // All custom values should be used
            expect(merged.smallFileThreshold).toBe(customConfig.smallFileThreshold);
            expect(merged.mediumFileThreshold).toBe(customConfig.mediumFileThreshold);
            expect(merged.smallFileInterval).toBe(customConfig.smallFileInterval);
            expect(merged.mediumFileInterval).toBe(customConfig.mediumFileInterval);
            expect(merged.largeFileInterval).toBe(customConfig.largeFileInterval);
            expect(merged.throttleIntervalMs).toBe(customConfig.throttleIntervalMs);
            expect(merged.percentageThreshold).toBe(customConfig.percentageThreshold);
            expect(merged.dbBatchIntervalMs).toBe(customConfig.dbBatchIntervalMs);
            expect(merged.maxWebSocketMessages).toBe(customConfig.maxWebSocketMessages);
          }),
          { numRuns: 100 },
        );
      });

      it('should use default value when custom value is undefined', () => {
        fc.assert(
          fc.property(partialConfigArb, (partialConfig) => {
            const merged = mergeConfig(partialConfig);

            // For each field, if partial is undefined, default should be used
            if (partialConfig.smallFileThreshold === undefined) {
              expect(merged.smallFileThreshold).toBe(DEFAULT_CONFIG.smallFileThreshold);
            } else {
              expect(merged.smallFileThreshold).toBe(partialConfig.smallFileThreshold);
            }

            if (partialConfig.mediumFileThreshold === undefined) {
              expect(merged.mediumFileThreshold).toBe(DEFAULT_CONFIG.mediumFileThreshold);
            } else {
              expect(merged.mediumFileThreshold).toBe(partialConfig.mediumFileThreshold);
            }

            if (partialConfig.smallFileInterval === undefined) {
              expect(merged.smallFileInterval).toBe(DEFAULT_CONFIG.smallFileInterval);
            } else {
              expect(merged.smallFileInterval).toBe(partialConfig.smallFileInterval);
            }

            if (partialConfig.mediumFileInterval === undefined) {
              expect(merged.mediumFileInterval).toBe(DEFAULT_CONFIG.mediumFileInterval);
            } else {
              expect(merged.mediumFileInterval).toBe(partialConfig.mediumFileInterval);
            }

            if (partialConfig.largeFileInterval === undefined) {
              expect(merged.largeFileInterval).toBe(DEFAULT_CONFIG.largeFileInterval);
            } else {
              expect(merged.largeFileInterval).toBe(partialConfig.largeFileInterval);
            }

            if (partialConfig.throttleIntervalMs === undefined) {
              expect(merged.throttleIntervalMs).toBe(DEFAULT_CONFIG.throttleIntervalMs);
            } else {
              expect(merged.throttleIntervalMs).toBe(partialConfig.throttleIntervalMs);
            }

            if (partialConfig.percentageThreshold === undefined) {
              expect(merged.percentageThreshold).toBe(DEFAULT_CONFIG.percentageThreshold);
            } else {
              expect(merged.percentageThreshold).toBe(partialConfig.percentageThreshold);
            }

            if (partialConfig.dbBatchIntervalMs === undefined) {
              expect(merged.dbBatchIntervalMs).toBe(DEFAULT_CONFIG.dbBatchIntervalMs);
            } else {
              expect(merged.dbBatchIntervalMs).toBe(partialConfig.dbBatchIntervalMs);
            }

            if (partialConfig.maxWebSocketMessages === undefined) {
              expect(merged.maxWebSocketMessages).toBe(DEFAULT_CONFIG.maxWebSocketMessages);
            } else {
              expect(merged.maxWebSocketMessages).toBe(partialConfig.maxWebSocketMessages);
            }
          }),
          { numRuns: 100 },
        );
      });

      it('should return complete config with all fields defined', () => {
        fc.assert(
          fc.property(partialConfigArb, (partialConfig) => {
            const merged = mergeConfig(partialConfig);

            // All fields should be defined (not undefined)
            expect(merged.smallFileThreshold).toBeDefined();
            expect(merged.mediumFileThreshold).toBeDefined();
            expect(merged.smallFileInterval).toBeDefined();
            expect(merged.mediumFileInterval).toBeDefined();
            expect(merged.largeFileInterval).toBeDefined();
            expect(merged.throttleIntervalMs).toBeDefined();
            expect(merged.percentageThreshold).toBeDefined();
            expect(merged.dbBatchIntervalMs).toBeDefined();
            expect(merged.maxWebSocketMessages).toBeDefined();
          }),
          { numRuns: 100 },
        );
      });
    });

    describe('loadConfigFromEnv - environment variable handling', () => {
      const originalEnv = process.env;

      beforeEach(() => {
        // Reset environment before each test
        process.env = { ...originalEnv };
      });

      afterAll(() => {
        process.env = originalEnv;
      });

      it('should use default when env var is missing', () => {
        // Clear all progress-related env vars
        delete process.env.PROGRESS_SMALL_FILE_THRESHOLD;
        delete process.env.PROGRESS_MEDIUM_FILE_THRESHOLD;
        delete process.env.PROGRESS_SMALL_FILE_INTERVAL;
        delete process.env.PROGRESS_MEDIUM_FILE_INTERVAL;
        delete process.env.PROGRESS_LARGE_FILE_INTERVAL;
        delete process.env.PROGRESS_THROTTLE_INTERVAL_MS;
        delete process.env.PROGRESS_PERCENTAGE_THRESHOLD;
        delete process.env.PROGRESS_DB_BATCH_INTERVAL_MS;
        delete process.env.PROGRESS_MAX_WEBSOCKET_MESSAGES;

        const config = loadConfigFromEnv();

        expect(config).toEqual(DEFAULT_CONFIG);
      });

      it('should use env value when valid number is provided', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 50000 }),
            (value) => {
              process.env.PROGRESS_SMALL_FILE_THRESHOLD = value.toString();
              const config = loadConfigFromEnv();
              expect(config.smallFileThreshold).toBe(value);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should use default when env value is invalid (non-numeric)', () => {
        fc.assert(
          fc.property(
            fc.string().filter((s) => isNaN(parseFloat(s))),
            (invalidValue) => {
              process.env.PROGRESS_SMALL_FILE_THRESHOLD = invalidValue;
              const config = loadConfigFromEnv();
              expect(config.smallFileThreshold).toBe(DEFAULT_CONFIG.smallFileThreshold);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should use default when env value is negative', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: -1000000, max: -1 }),
            (negativeValue) => {
              process.env.PROGRESS_SMALL_FILE_THRESHOLD = negativeValue.toString();
              const config = loadConfigFromEnv();
              expect(config.smallFileThreshold).toBe(DEFAULT_CONFIG.smallFileThreshold);
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should use default when env value is empty string', () => {
        process.env.PROGRESS_SMALL_FILE_THRESHOLD = '';
        const config = loadConfigFromEnv();
        expect(config.smallFileThreshold).toBe(DEFAULT_CONFIG.smallFileThreshold);
      });
    });

    describe('validateConfig - validation rules', () => {
      it('should accept valid configurations', () => {
        fc.assert(
          fc.property(validConfigArb, (config) => {
            // Ensure mediumFileThreshold > smallFileThreshold for valid config
            const validConfig = {
              ...config,
              mediumFileThreshold: config.smallFileThreshold + 1000,
            };
            expect(() => validateConfig(validConfig)).not.toThrow();
            expect(validateConfig(validConfig)).toBe(true);
          }),
          { numRuns: 100 },
        );
      });

      it('should reject config with non-positive smallFileThreshold', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: -1000, max: 0 }),
            (invalidValue) => {
              const config = { ...DEFAULT_CONFIG, smallFileThreshold: invalidValue };
              expect(() => validateConfig(config)).toThrow('smallFileThreshold must be positive');
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject config with mediumFileThreshold <= smallFileThreshold', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: 1, max: 10000 }),
            (threshold) => {
              const config = {
                ...DEFAULT_CONFIG,
                smallFileThreshold: threshold,
                mediumFileThreshold: threshold, // Equal, should fail
              };
              expect(() => validateConfig(config)).toThrow(
                'mediumFileThreshold must be greater than smallFileThreshold',
              );
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject config with non-positive intervals', () => {
        fc.assert(
          fc.property(
            fc.integer({ min: -1000, max: 0 }),
            (invalidValue) => {
              const config = { ...DEFAULT_CONFIG, smallFileInterval: invalidValue };
              expect(() => validateConfig(config)).toThrow('smallFileInterval must be positive');
            },
          ),
          { numRuns: 100 },
        );
      });

      it('should reject config with percentageThreshold out of range', () => {
        fc.assert(
          fc.property(
            fc.oneof(
              fc.float({ min: Math.fround(-100), max: Math.fround(-0.01), noNaN: true }),
              fc.float({ min: Math.fround(100.01), max: Math.fround(200), noNaN: true }),
            ),
            (invalidValue) => {
              const config = { ...DEFAULT_CONFIG, percentageThreshold: invalidValue };
              expect(() => validateConfig(config)).toThrow(
                'percentageThreshold must be between 0 and 100',
              );
            },
          ),
          { numRuns: 100 },
        );
      });
    });

    describe('Hot reload - config changes take effect immediately', () => {
      it('should allow multiple mergeConfig calls with different values', () => {
        fc.assert(
          fc.property(
            validConfigArb,
            validConfigArb,
            (config1, config2) => {
              // Ensure valid configs
              const validConfig1 = { ...config1, mediumFileThreshold: config1.smallFileThreshold + 1000 };
              const validConfig2 = { ...config2, mediumFileThreshold: config2.smallFileThreshold + 1000 };

              // First merge
              const merged1 = mergeConfig(validConfig1);
              expect(merged1.smallFileThreshold).toBe(validConfig1.smallFileThreshold);

              // Second merge (simulating hot reload)
              const merged2 = mergeConfig(validConfig2);
              expect(merged2.smallFileThreshold).toBe(validConfig2.smallFileThreshold);

              // Configs should be independent
              expect(merged1.smallFileThreshold).toBe(validConfig1.smallFileThreshold);
            },
          ),
          { numRuns: 100 },
        );
      });
    });
  });
});
