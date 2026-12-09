import { useCallback, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Lets a page use the phone's Back button for itself (previous step, close an open conversation). `handle` returns
 * true when it did something; otherwise Back leaves the page as usual.
 */
export function useSystemBack(handle: () => boolean) {
  const latest = useRef(handle);
  latest.current = handle;
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => latest.current());
      return () => subscription.remove();
    }, []),
  );
}
