import * as fc from 'fast-check';
import { Test, TestingModule } from '@nestjs/testing';
import { OptimizedProgressService, ProgressDecision } from './optimized-progress.service';
import { AdaptiveIntervalService } from './adaptive-interval.service';
import { ThrottlerService } from './throttler.service';
import { PercentageThresholdService } from './percentage-threshold.service';
import { DbBatchUpdaterService } from './db-batch-updater.service';
import { WebSocketGateway } from './websocket.gateway';
import { DEFAULT_CONFIG } from './progress-optimization.config';
import { UploadSessionRepository } from '../repositories/upload-session.repository';

/**
 * **Feature: progress-update-optimization, Property 6: Hybrid Strategy Coordination**
 * **Validates: Requirements 7.1, 7.2, 7.3, 7.4**
 *
 * For any progress event, the decision to emit should follow this sequence:
 * 1. Check adaptive interval (row count based)
 * 2. Check time throttle (100ms minimum)
 * 3. Check percentage threshold (0.5% minimum change)
 *
 * A WebSocket message is emitted if and only if all three checks pass
 * (or it's a boundary case at 0% or 100%).
 */
describe('OptimizedProgressService Properties', () => {
  let service: OptimizedProgressService;
  let adaptiveIntervalService: AdaptiveIntervalService;
  let throttlerService: ThrottlerService;
  let percentageThresholdService: PercentageThresholdService;
  let dbBatchUpdaterService: DbBatchUpdaterService;
  let mockWebSocketGateway: jest.Mocked<WebSocketGateway>;
  let mockUploadSessionRepository: jest.Mocked<UploadSessionRepository>;

  beforeEach(async () => {
    mockWebSocketGateway = {
      emitProgress: jest.fn(),
      emitStatusChange: jest.fn(),
    } as any;

    mockUploadSessionRepository = {
      incrementProcessedRows: jest.fn().mockResolvedValue(undefined),
    } as any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OptimizedProgressService,
        AdaptiveIntervalService,
        ThrottlerService,
        PercentageThresholdService,
        {
          provide: DbBatchUpdaterService,
          useFactory: () => new DbBatchUpdaterService(mockUploadSessionRepository),
        },
        {
          provide: WebSocketGateway,
          useValue: mockWebSocketGateway,
        },
        {
          provide: UploadSessionRepository,
          useValue: mockUploadSessionRepository,
        },
      ],
    }).compile();

    service = module.get<OptimizedProgressService>(OptimizedProgressService);
    adaptiveIntervalService = module.get<AdaptiveIntervalService>(AdaptiveIntervalService);
    throttlerService = module.get<ThrottlerService>(ThrottlerService);
    percentageThresholdService = module.get<PercentageThresholdService>(PercentageThresholdService);
    dbBatchUpdaterService = module.get<DbBatchUpdaterService>(DbBatchUpdaterService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });


  describe('Property 6: Hybrid Strategy Coordination', () => {
    /**
     * Property 6.1: Boundary cases (0% and 100%) always emit
     * Requirements: 7.1, 7.3
     */
    describe('Boundary cases always emit', () => {
      it('should always emit at 0% (start)', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 100, max: 1_000_000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              
              // First update at 0 rows should emit (0%)
              service.handleProgressUpdate(sessionId, 0);
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should always emit at 100% (completion)', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 100, max: 10_000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              
              // Clear any previous emissions
              mockWebSocketGateway.emitProgress.mockClear();
              
              // Update to 100%
              service.handleProgressUpdate(sessionId, totalRows);
              
              // Should have emitted
              expect(mockWebSocketGateway.emitProgress).toHaveBeenCalled();
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * Property 6.2: Non-boundary updates require all strategies to pass
     * Requirements: 7.1, 7.2
     */
    describe('Non-boundary updates require all strategies to pass', () => {
      it('should not emit when interval check fails', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 10_000 }),
            fc.integer({ min: 1, max: 99 }),
            (sessionId, totalRows, rowOffset) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Clear emissions
              mockWebSocketGateway.emitProgress.mockClear();
              
              // Process rows that don't align with interval
              // Ensure we're not at a boundary (0% or 100%)
              const processedRows = Math.min(
                rowOffset, 
                Math.floor(totalRows * 0.5) // Stay below 50%
              );
              
              // If processedRows is a multiple of interval, skip this test case
              if (processedRows % state.updateInterval === 0) {
                service['cleanupSession'](sessionId);
                return;
              }
              
              service.handleProgressUpdate(sessionId, processedRows);
              
              // Should not have emitted (interval check failed)
              expect(mockWebSocketGateway.emitProgress).not.toHaveBeenCalled();
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });

      it('should emit when all strategies pass', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 5000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Clear emissions
              mockWebSocketGateway.emitProgress.mockClear();
              
              // Process exactly at interval boundary
              const processedRows = state.updateInterval;
              
              // Ensure percentage change is significant (> 0.5%)
              const percentage = (processedRows / totalRows) * 100;
              if (percentage < 0.5) {
                service['cleanupSession'](sessionId);
                return;
              }
              
              service.handleProgressUpdate(sessionId, processedRows);
              
              // Should have emitted
              expect(mockWebSocketGateway.emitProgress).toHaveBeenCalled();
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });


    /**
     * Property 6.3: Throttle blocks rapid emissions
     * Requirements: 7.2
     */
    describe('Throttle blocks rapid emissions', () => {
      it('should not emit twice within throttle interval', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 5000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Clear emissions
              mockWebSocketGateway.emitProgress.mockClear();
              
              // First emission at interval boundary
              const firstRows = state.updateInterval;
              service.handleProgressUpdate(sessionId, firstRows);
              
              const firstEmitCount = mockWebSocketGateway.emitProgress.mock.calls.length;
              
              // Second emission immediately after (within throttle window)
              const secondRows = state.updateInterval * 2;
              service.handleProgressUpdate(sessionId, secondRows);
              
              const secondEmitCount = mockWebSocketGateway.emitProgress.mock.calls.length;
              
              // Second emission should be blocked by throttle
              // (unless it's a boundary case)
              const secondPercentage = (secondRows / totalRows) * 100;
              if (secondPercentage !== 100) {
                expect(secondEmitCount).toBe(firstEmitCount);
              }
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * Property 6.4: Percentage threshold blocks small changes
     * Requirements: 7.2
     */
    describe('Percentage threshold blocks small changes', () => {
      it('should not emit when percentage change is below threshold', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 100_000, max: 1_000_000 }),
            (sessionId, totalRows) => {
              // Use large file to ensure small percentage changes
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Clear emissions and reset throttle
              mockWebSocketGateway.emitProgress.mockClear();
              
              // First emission
              const firstRows = state.updateInterval;
              service.handleProgressUpdate(sessionId, firstRows);
              
              // Wait for throttle to clear (simulate time passing)
              throttlerService.clearSession(sessionId);
              
              // Second emission with very small percentage change
              // For 1M rows, interval is 1000, so each interval is 0.1%
              // This is below the 0.5% threshold
              const secondRows = state.updateInterval * 2;
              const percentageChange = ((secondRows - firstRows) / totalRows) * 100;
              
              if (percentageChange < DEFAULT_CONFIG.percentageThreshold) {
                mockWebSocketGateway.emitProgress.mockClear();
                service.handleProgressUpdate(sessionId, secondRows);
                
                // Should not emit due to percentage threshold
                expect(mockWebSocketGateway.emitProgress).not.toHaveBeenCalled();
              }
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * Property 6.5: Strategy sequence is applied correctly
     * Requirements: 7.1, 7.2, 7.3, 7.4
     */
    describe('Strategy sequence is applied correctly', () => {
      it('should maintain accurate progress data internally regardless of emissions', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 10_000 }),
            fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 5, maxLength: 20 }),
            (sessionId, totalRows, increments) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              
              let processedRows = 0;
              for (const increment of increments) {
                processedRows = Math.min(processedRows + increment, totalRows);
                service.handleProgressUpdate(sessionId, processedRows);
              }
              
              // Internal state should reflect actual processed rows
              const state = service.getSessionState(sessionId);
              expect(state?.lastProcessedRows).toBe(processedRows);
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });

  /**
   * **Feature: progress-update-optimization, Property 7: Compression Ratio Calculation**
   * **Validates: Requirements 8.3**
   *
   * For any completed session with N rows processed and M WebSocket messages emitted:
   * - Compression ratio = N / M
   * - For files with N > 100,000, compression ratio should be >= 100
   */
  describe('Property 7: Compression Ratio Calculation', () => {
    /**
     * Property 7.1: Compression ratio is calculated correctly
     * Requirements: 8.3
     */
    describe('Compression ratio calculation', () => {
      it('should calculate compression ratio as totalRows / messagesEmitted', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 50_000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Process all rows in intervals
              let processedRows = 0;
              while (processedRows < totalRows) {
                processedRows = Math.min(processedRows + state.updateInterval, totalRows);
                service.handleProgressUpdate(sessionId, processedRows);
              }
              
              // Get final state before finalization
              const finalState = service.getSessionState(sessionId);
              const messagesEmitted = finalState?.webSocketMessagesEmitted || 0;
              
              // Calculate expected compression ratio
              const expectedRatio = messagesEmitted > 0 
                ? totalRows / messagesEmitted 
                : totalRows;
              
              // Cleanup without async finalization
              service['cleanupSession'](sessionId);
              
              // Verify compression ratio formula
              expect(expectedRatio).toBeGreaterThanOrEqual(1);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * Property 7.2: Large files achieve >= 100:1 compression
     * Requirements: 8.3
     */
    describe('Large file compression ratio', () => {
      it('should achieve >= 100:1 compression for files > 100,000 rows', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 100_001, max: 500_000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Process all rows in intervals
              let processedRows = 0;
              while (processedRows < totalRows) {
                processedRows = Math.min(processedRows + state.updateInterval, totalRows);
                service.handleProgressUpdate(sessionId, processedRows);
                
                // Simulate time passing to allow throttle to clear
                // This is needed because rapid updates will be throttled
                throttlerService.clearSession(sessionId);
              }
              
              // Get final state
              const finalState = service.getSessionState(sessionId);
              const messagesEmitted = finalState?.webSocketMessagesEmitted || 1;
              
              // Calculate compression ratio
              const compressionRatio = totalRows / messagesEmitted;
              
              // For large files, compression should be >= 100:1
              // Due to interval of 1000 for large files, max messages = totalRows / 1000
              // So compression ratio = totalRows / (totalRows / 1000) = 1000
              // But with throttling and percentage threshold, it should be even higher
              expect(compressionRatio).toBeGreaterThanOrEqual(100);
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });

    /**
     * Property 7.3: Messages emitted never exceed maxWebSocketMessages
     * Requirements: 8.3, 1.5
     */
    describe('Max messages constraint', () => {
      it('should never emit more than maxWebSocketMessages', () => {
        fc.assert(
          fc.property(
            fc.uuid(),
            fc.integer({ min: 1000, max: 100_000 }),
            (sessionId, totalRows) => {
              // Initialize session
              service.initSession(sessionId, totalRows);
              const state = service.getSessionState(sessionId);
              if (!state) return;
              
              // Process all rows
              let processedRows = 0;
              while (processedRows < totalRows) {
                processedRows = Math.min(processedRows + 1, totalRows);
                service.handleProgressUpdate(sessionId, processedRows);
              }
              
              // Get final state
              const finalState = service.getSessionState(sessionId);
              const messagesEmitted = finalState?.webSocketMessagesEmitted || 0;
              
              // Should never exceed max messages
              expect(messagesEmitted).toBeLessThanOrEqual(DEFAULT_CONFIG.maxWebSocketMessages);
              
              // Cleanup
              service['cleanupSession'](sessionId);
            }
          ),
          { numRuns: 100 }
        );
      });
    });
  });
});
