import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { getSocket } from './socket.client';

/**
 * Runs `callback` when the app comes back to the screen or the live connection is re-established. A locked phone or a
 * lost signal drops the connection, and nothing sent meanwhile is received: the screen has to ask the server again.
 */
export function useOnReturn(callback: () => void) {
  const latest = useRef(callback);
  latest.current = callback;

  useEffect(() => {
    const run = () => latest.current();
    const appState = AppState.addEventListener('change', (state) => state === 'active' && run());
    const connection = getSocket().io;
    connection.on('reconnect', run);
    return () => {
      appState.remove();
      connection.off('reconnect', run);
    };
  }, []);
}
