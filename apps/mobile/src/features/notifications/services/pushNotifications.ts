import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { api } from '../../../services/http/client';
import { logger } from '../../../shared/utils/logger';

export interface PushRegistration {
  token: string | null;
  /** Why there is no token: the person refused, or what the phone answered. */
  problem: 'permission' | string | null;
}

/** Asks for the permission, gets this phone's push address and saves it on the signed-in account. */
export async function registerForPushNotificationsAsync(): Promise<PushRegistration> {
  try {
    const Notifications = await import('expo-notifications');

    if (Platform.OS === 'android') {
      // The channel has to exist before the permission is asked on Android 13 and later.
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#22C55E',
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return { token: null, problem: 'permission' };

    const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await api.put('/users/profile', { pushToken: token });
    return { token, problem: null };
  } catch (e) {
    logger.warn('Push notifications unavailable:', e);
    return { token: null, problem: e instanceof Error ? e.message : String(e) };
  }
}

/** Asks the server to send a notification to this account, and returns what happened to it. */
export async function sendTestPush(): Promise<{ outcome: string; reason?: string }> {
  const res = await api.post('/users/push-test', {});
  return res.data?.data ?? { outcome: 'unreachable' };
}
