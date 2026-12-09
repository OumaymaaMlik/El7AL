import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ROUTES } from '../../../navigation/routes';
import { logger } from '../../../shared/utils/logger';

type PushData = { type?: string; missionId?: string };

function targetOf({ type, missionId }: PushData): Href {
  if (type === 'CHAT') return { pathname: '/(tabs)/chat', params: missionId ? { missionId } : {} };
  if (type === 'TOPUP_DECIDED') return ROUTES.pay;
  if (type === 'TOPUP_PENDING' || type === 'ARTISAN_PENDING' || type === 'DISPUTE_OPENED') return ROUTES.adminDashboard;
  if (type === 'NEW_OFFER' || !missionId) return ROUTES.home;
  return { pathname: '/(tabs)/tracking', params: { id: missionId } };
}

/** The last tap already followed, so that signing in again does not replay it. */
let followed: string | null = null;

/** Opens the page a tapped notification is about, whether the app was open, in the background or closed. */
export function useNotificationTaps(signedIn: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!signedIn || Platform.OS === 'web') return;
    let stop: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const Notifications = await import('expo-notifications');
      type Tap = Awaited<ReturnType<typeof Notifications.getLastNotificationResponseAsync>>;
      const follow = (tap: Tap) => {
        if (!tap || cancelled || followed === tap.notification.request.identifier) return;
        followed = tap.notification.request.identifier;
        router.navigate(targetOf((tap.notification.request.content.data ?? {}) as PushData));
      };
      const subscription = Notifications.addNotificationResponseReceivedListener(follow);
      stop = () => subscription.remove();
      // The tap that started the app.
      follow(await Notifications.getLastNotificationResponseAsync());
    })().catch((e) => logger.warn('Notification taps unavailable:', e));

    return () => {
      cancelled = true;
      stop?.();
    };
  }, [signedIn, router]);
}
