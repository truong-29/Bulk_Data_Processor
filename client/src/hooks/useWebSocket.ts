import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { ProgressData } from '../types';

interface WebSocketCallbacks {
  onProgress?: (data: ProgressData) => void;
  onComplete?: (data: ProgressData) => void;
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

export function useWebSocket(
  sessionId: string | null,
  callbacks: WebSocketCallbacks,
) {
  const socketRef = useRef<Socket | null>(null);
  const currentSessionRef = useRef<string | null>(null);

  // Memoize callbacks để tránh re-render
  const onProgressRef = useRef(callbacks.onProgress);
  const onCompleteRef = useRef(callbacks.onComplete);
  onProgressRef.current = callbacks.onProgress;
  onCompleteRef.current = callbacks.onComplete;

  useEffect(() => {
    const socket = getSocket();
    socketRef.current = socket;

    const handleProgress = (data: ProgressData) => {
      if (data.sessionId === currentSessionRef.current) {
        // Check if this is a completion/failure status
        const statusLower = String(data.status).toLowerCase();
        if (statusLower === 'completed' || statusLower === 'failed') {
          onCompleteRef.current?.(data);
        } else {
          onProgressRef.current?.(data);
        }
      }
    };

    const handleStatusChange = (data: ProgressData) => {
      if (data.sessionId === currentSessionRef.current) {
        onCompleteRef.current?.(data);
      }
    };

    socket.on('progress', handleProgress);
    socket.on('statusChange', handleStatusChange);

    return () => {
      socket.off('progress', handleProgress);
      socket.off('statusChange', handleStatusChange);
    };
  }, []);

  // Join session khi sessionId thay đổi
  useEffect(() => {
    if (!sessionId || !socketRef.current) return;

    currentSessionRef.current = sessionId;
    const socket = socketRef.current;

    if (socket.connected) {
      socket.emit('joinSession', { sessionId });
    } else {
      socket.once('connect', () => {
        socket.emit('joinSession', { sessionId });
      });
    }
  }, [sessionId]);

  return socketRef.current;
}
