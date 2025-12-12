import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { ProgressData, UploadStatus } from '../types';

export interface UseOptimizedProgressOptions {
  onProgress?: (data: ProgressData) => void;
  onComplete?: (data: ProgressData) => void;
  onStale?: () => void;
  staleTimeoutMs?: number;
}

export interface UseOptimizedProgressReturn {
  progress: ProgressData | null;
  isStale: boolean;
  isConnected: boolean;
}

// Singleton socket - kết nối một lần duy nhất
let globalSocket: Socket | null = null;

function getSocket(): Socket {
  if (!globalSocket) {
    globalSocket = io('http://localhost:3000/upload', {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });
  }
  return globalSocket;
}

const DEFAULT_STALE_TIMEOUT_MS = 2000;

export function useOptimizedProgress(
  sessionId: string | null,
  options: UseOptimizedProgressOptions = {},
): UseOptimizedProgressReturn {
  const {
    onProgress,
    onComplete,
    onStale,
    staleTimeoutMs = DEFAULT_STALE_TIMEOUT_MS,
  } = options;

  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [isConnected, setIsConnected] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const currentSessionRef = useRef<string | null>(null);
  const staleTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Refs for callbacks to avoid re-renders
  const onProgressRef = useRef(onProgress);
  const onCompleteRef = useRef(onComplete);
  const onStaleRef = useRef(onStale);
  
  onProgressRef.current = onProgress;
  onCompleteRef.current = onComplete;
  onStaleRef.current = onStale;

  // Reset stale timer
  const resetStaleTimer = useCallback(() => {
    if (staleTimerRef.current) {
      clearTimeout(staleTimerRef.current);
    }
    setIsStale(false);
    
    staleTimerRef.current = setTimeout(() => {
      setIsStale(true);
      onStaleRef.current?.();
    }, staleTimeoutMs);
  }, [staleTimeoutMs]);

  // Clear stale timer
  const clearStaleTimer = useCallback(() => {
    if (staleTimerRef.current) {
      clearTimeout(staleTimerRef.current);
      staleTimerRef.current = null;
    }
    setIsStale(false);
  }, []);

  // Socket connection and event handlers
  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const handleConnect = () => {
      setIsConnected(true);
    };

    const handleDisconnect = () => {
      setIsConnected(false);
    };

    const handleProgress = (data: ProgressData) => {
      if (data.sessionId === currentSessionRef.current) {
        setProgress(data);
        onProgressRef.current?.(data);
        
        // Reset stale timer on progress update (only during processing)
        if (data.status === UploadStatus.PROCESSING) {
          resetStaleTimer();
        }
      }
    };

    const handleStatusChange = (data: ProgressData) => {
      if (data.sessionId === currentSessionRef.current) {
        setProgress(data);
        onCompleteRef.current?.(data);
        
        // Clear stale timer when completed or failed
        if (data.status === UploadStatus.COMPLETED || data.status === UploadStatus.FAILED) {
          clearStaleTimer();
        }
      }
    };

    // Set initial connection state
    setIsConnected(socket.connected);

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('progress', handleProgress);
    socket.on('statusChange', handleStatusChange);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('progress', handleProgress);
      socket.off('statusChange', handleStatusChange);
      clearStaleTimer();
    };
  }, [resetStaleTimer, clearStaleTimer]);

  // Join session when sessionId changes
  useEffect(() => {
    if (!sessionId || !socketRef.current) {
      clearStaleTimer();
      return;
    }

    currentSessionRef.current = sessionId;
    const socket = socketRef.current;

    // Reset progress state for new session
    setProgress(null);
    setIsStale(false);

    if (socket.connected) {
      socket.emit('joinSession', { sessionId });
    } else {
      socket.once('connect', () => {
        socket.emit('joinSession', { sessionId });
      });
    }

    return () => {
      clearStaleTimer();
    };
  }, [sessionId, clearStaleTimer]);

  return {
    progress,
    isStale,
    isConnected,
  };
}
