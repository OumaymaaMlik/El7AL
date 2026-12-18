import { useNotificationTaps } from '../src/features/notifications/hooks/useNotificationTaps';
import { useSignedOutGuard } from '../src/navigation/useSignedOutGuard';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useThemeStore } from '../src/shared/store/useThemeStore';
import { useLanguageStore } from '../src/shared/store/useLanguageStore';
import { useAuthStore } from '../src/features/auth/store/useAuthStore';
import { GlobalSocketListener } from '../src/providers/GlobalSocketListener';
import { ProviderLocationSharing } from '../src/providers/ProviderLocationSharing';
import { NotificationToast } from '../src/features/notifications/components/NotificationToast';
import { GlobalLoadingOverlay } from '../src/providers/GlobalLoadingOverlay';
import { IncomingOfferModal } from '../src/features/missions/components/IncomingOfferModal';
import { ProviderTermsGate } from '../src/features/wallet/components/ProviderTermsGate';
import { FONT_ASSETS } from '../src/shared/theme/typography';
import { initMonitoring, installErrorGuard, withMonitoring } from '../src/services/monitoring';
import { ErrorBoundary } from '../src/shared/ui/ErrorBoundary';
import { translate } from '../src/shared/store/useLanguageStore';
import { useNotificationStore } from '../src/features/notifications/store/useNotificationStore';

import { registerForPushNotificationsAsync } from '../src/features/notifications/services/pushNotifications';

initMonitoring();
installErrorGuard(() =>
  useNotificationStore.getState().flashToast({
    title: translate('errorTitle'),
    message: translate('unexpectedError'),
    tone: 'error',
  }),
);

const queryClient = new QueryClient();

const WIDE_SCREEN = { width: '100%', maxWidth: 640, alignSelf: 'center' } as const;

/** Screens that slide in over the previous one on the web. Welcome is the first screen and does not slide. */
const SLIDING_ROUTES = new Set(['(auth)/login', '(auth)/register', '(auth)/forgot-password']);

function RootLayout() {
  const { mode, colors, loadSavedTheme } = useThemeStore();
  const loadSavedLanguage = useLanguageStore((state) => state.loadSavedLanguage);
  const loadSavedSession = useAuthStore((state) => state.loadSavedSession);

  // Brand typefaces. If loading fails the app still starts, with the system font.
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);

  useEffect(() => {
    loadSavedTheme();
    loadSavedLanguage();
    loadSavedSession();
  }, [loadSavedTheme, loadSavedLanguage, loadSavedSession]);

  // The phone's push address is saved on the account, so it can only be sent once someone is signed in.
  const signedIn = useAuthStore((state) => Boolean(state.token));
  useSignedOutGuard();
  useNotificationTaps(signedIn);
  useEffect(() => {
    if (signedIn) void registerForPushNotificationsAsync();
  }, [signedIn]);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} backgroundColor={colors.background} />
          <GlobalSocketListener />
          <ProviderLocationSharing />
          <IncomingOfferModal />
          <ProviderTermsGate />
          <NotificationToast />
          <GlobalLoadingOverlay />
          <Stack
            screenOptions={({ route }) => {
              // On the web a stack hides the screen underneath as soon as a new one opens, which shows a blank page
              // until the slide ends. A transparent presentation keeps the old page visible, and the container must
              // be transparent too (SlideScreen paints its own background) or it would cover the old page.
              const slidesOver = Platform.OS === 'web' && SLIDING_ROUTES.has(route.name);
              return {
                headerShown: false,
                // Phones slide screens in from the right; the web does it in SlideScreen.
                animation: 'slide_from_right',
                // On a tablet or an open foldable the pages stay a readable width, centred.
                contentStyle: { backgroundColor: slidesOver ? 'transparent' : colors.background, ...WIDE_SCREEN },
                ...(slidesOver ? { presentation: 'transparentModal' as const } : null),
              };
            }}
          />
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

export default withMonitoring(RootLayout);
