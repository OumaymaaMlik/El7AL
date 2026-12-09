import { useEffect, useRef } from 'react';
import { useAuthStore } from '../features/auth/store/useAuthStore';
import { ROUTES } from './routes';
import { useResetTo } from './useResetTo';

/**
 * Whatever ends the session (signing out, an expired or blocked account, a deleted one), the app leaves the
 * signed-in pages at once and Back cannot bring them back.
 */
export function useSignedOutGuard() {
  const signedIn = useAuthStore((state) => Boolean(state.token));
  const resetTo = useResetTo();
  const wasSignedIn = useRef(signedIn);

  useEffect(() => {
    if (wasSignedIn.current && !signedIn) resetTo(ROUTES.welcome);
    wasSignedIn.current = signedIn;
  }, [signedIn, resetTo]);
}
