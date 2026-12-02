import { useState } from 'react';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { registerForPushNotificationsAsync, sendTestPush } from '../services/pushNotifications';
import { useNotificationStore } from '../store/useNotificationStore';

/** "Test notifications": registers this phone again, sends one to it and says plainly what went wrong. */
export function usePushTest() {
  const { t } = useTranslation();
  const flashToast = useNotificationStore((s) => s.flashToast);
  const [testing, setTesting] = useState(false);

  const fail = (message: string) => flashToast({ title: t('pushTestFailed'), message, tone: 'error' });

  const run = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const registration = await registerForPushNotificationsAsync();
      if (!registration.token) {
        fail(registration.problem === 'permission' ? t('pushNoPermission') : String(registration.problem));
        return;
      }
      const result = await sendTestPush();
      if (result.outcome === 'sent')
        flashToast({ title: t('pushTestSent'), message: t('pushTestSentText'), tone: 'success' });
      else fail(result.reason ?? result.outcome);
    } catch (e) {
      fail(getApiErrorMessage(e, t('errorTitle')));
    } finally {
      setTesting(false);
    }
  };

  return { testing, run };
}
