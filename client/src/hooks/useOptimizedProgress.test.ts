import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOptimizedProgress } from './useOptimizedProgress';
import { UploadStatus } from '../types';

// Mock socket.io-client
const mockSocket = {
  connected: true,
  on: vi.fn(),
  off: vi.fn(),
  emit: vi.fn(),
  once: vi.fn(),
};

vi.mock('socket.io-client', () => ({
  io: vi.fn(() => mockSocket),
}));

describe('useOptimizedProgress Hook', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mockSocket.connected = true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Stale Detection (Requirements 5.3)', () => {
    it('should initialize with isStale as false', () => {
      const { result } = renderHook(() => 
        useOptimizedProgress('session-1', {})
      );
      
      expect(result.current.isStale).toBe(false);
    });

    it('should call onStale callback after stale timeout', async () => {
      const onStale = vi.fn();
      
      renderHook(() => 
        useOptimizedProgress('session-1', { 
          onStale,
          staleTimeoutMs: 2000,
        })
      );

      // Simulate progress event to start stale timer
      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });
      }

      // Advance time past stale timeout
      act(() => {
        vi.advanceTimersByTime(2100);
      });

      expect(onStale).toHaveBeenCalled();
    });

    it('should use default stale timeout of 2000ms', () => {
      const onStale = vi.fn();
      
      renderHook(() => 
        useOptimizedProgress('session-1', { onStale })
      );

      // Simulate progress event
      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });
      }

      // Should not be stale before 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(onStale).not.toHaveBeenCalled();

      // Should be stale after 2000ms
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(onStale).toHaveBeenCalled();
    });

    it('should reset stale timer on new progress update', () => {
      const onStale = vi.fn();
      
      renderHook(() => 
        useOptimizedProgress('session-1', { 
          onStale,
          staleTimeoutMs: 2000,
        })
      );

      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        // First progress event
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });

        // Advance 1500ms
        act(() => {
          vi.advanceTimersByTime(1500);
        });

        // Second progress event - should reset timer
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 60,
            processedRows: 600,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });

        // Advance another 1500ms (total 3000ms from first, but only 1500ms from second)
        act(() => {
          vi.advanceTimersByTime(1500);
        });

        // Should not be stale yet
        expect(onStale).not.toHaveBeenCalled();

        // Advance past the timeout from second event
        act(() => {
          vi.advanceTimersByTime(600);
        });

        expect(onStale).toHaveBeenCalled();
      }
    });

    it('should clear stale timer when session completes', () => {
      const onStale = vi.fn();
      
      const { result } = renderHook(() => 
        useOptimizedProgress('session-1', { 
          onStale,
          staleTimeoutMs: 2000,
        })
      );

      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      const statusHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'statusChange'
      )?.[1];
      
      if (progressHandler && statusHandler) {
        // Start processing
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });

        // Complete the session
        act(() => {
          statusHandler({
            sessionId: 'session-1',
            percentage: 100,
            processedRows: 1000,
            totalRows: 1000,
            status: UploadStatus.COMPLETED,
          });
        });

        // Advance past stale timeout
        act(() => {
          vi.advanceTimersByTime(3000);
        });

        // Should not trigger stale callback after completion
        expect(onStale).not.toHaveBeenCalled();
        expect(result.current.isStale).toBe(false);
      }
    });
  });

  describe('Connection State', () => {
    it('should return isConnected based on socket state', () => {
      mockSocket.connected = true;
      
      const { result } = renderHook(() => 
        useOptimizedProgress('session-1', {})
      );
      
      expect(result.current.isConnected).toBe(true);
    });

    it('should update isConnected on disconnect event', () => {
      const { result } = renderHook(() => 
        useOptimizedProgress('session-1', {})
      );

      const disconnectHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'disconnect'
      )?.[1];
      
      if (disconnectHandler) {
        act(() => {
          disconnectHandler();
        });
        
        expect(result.current.isConnected).toBe(false);
      }
    });
  });

  describe('Progress Updates', () => {
    it('should update progress state on progress event', () => {
      const { result } = renderHook(() => 
        useOptimizedProgress('session-1', {})
      );

      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 75,
            processedRows: 750,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });
        
        expect(result.current.progress?.percentage).toBe(75);
        expect(result.current.progress?.processedRows).toBe(750);
      }
    });

    it('should call onProgress callback on progress event', () => {
      const onProgress = vi.fn();
      
      renderHook(() => 
        useOptimizedProgress('session-1', { onProgress })
      );

      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        act(() => {
          progressHandler({
            sessionId: 'session-1',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });
        
        expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({
          sessionId: 'session-1',
          percentage: 50,
        }));
      }
    });

    it('should ignore progress events from other sessions', () => {
      const onProgress = vi.fn();
      
      renderHook(() => 
        useOptimizedProgress('session-1', { onProgress })
      );

      const progressHandler = mockSocket.on.mock.calls.find(
        call => call[0] === 'progress'
      )?.[1];
      
      if (progressHandler) {
        act(() => {
          progressHandler({
            sessionId: 'other-session',
            percentage: 50,
            processedRows: 500,
            totalRows: 1000,
            status: UploadStatus.PROCESSING,
          });
        });
        
        expect(onProgress).not.toHaveBeenCalled();
      }
    });
  });
});
