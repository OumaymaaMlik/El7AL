import { useCallback } from 'react';
import { useRouter, type Href } from 'expo-router';

/**
 * Goes to a page and forgets how one got there: the phone's Back button must not return to Welcome or Login after
 * signing in, nor to the app after signing out.
 */
export function useResetTo() {
  const router = useRouter();
  return useCallback(
    (href: Href) => {
      if (router.canDismiss()) router.dismissAll();
      router.replace(href);
    },
    [router],
  );
}
