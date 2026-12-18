import * as Sentry from '@sentry/react-native';

/**
 * Error reporting to Sentry. Does nothing unless EXPO_PUBLIC_SENTRY_DSN was set for the build, and never in
 * development. No personal data is attached (the SDK's default), and no screenshots or view hierarchy are taken.
 */
export function initMonitoring(): void {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn || __DEV__) return;
  Sentry.init({
    dsn,
    environment: 'production',
    sendDefaultPii: false,
    tracesSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
  });
}

let lastWarned = 0;

/**
 * An error thrown outside the drawing of a screen (a timer, a server message, a tap) closes a store build. It is
 * reported as an ordinary error instead, the person is told, and the app keeps running.
 */
export function installErrorGuard(onError: () => void): void {
  const previous = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((error, isFatal) => {
    // The reporting tool still sees it, but as an error the app survives.
    previous?.(error, false);
    if (!isFatal || Date.now() - lastWarned < 5000) return;
    lastWarned = Date.now();
    onError();
  });
}

/** Wraps the root component so errors thrown while drawing a screen are reported. */
export const withMonitoring = Sentry.wrap;
