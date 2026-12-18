import { useOneAtATime } from '../../../shared/utils/useOneAtATime';
import { useAuthStore } from '../../auth';
import { getCurrentCoords } from '../../map/services/location';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { useNotificationStore } from '../../notifications';
import { logger } from '../../../shared/utils/logger';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { setAvailability } from '../api/profile.api';

/**
 * Online / offline switch for artisans. Going online needs the device's real position so that
 * clients nearby can be matched; without it the switch stays off and the user is told why.
 */
export function useAvailability() {
  const { t } = useTranslation();
  const flashToast = useNotificationStore((state) => state.flashToast);
  const isAvailable = useAuthStore((state) => state.isProviderAvailable);
  const accountStatus = useAuthStore((state) => state.user?.status);
  const setProviderAvailable = useAuthStore((state) => state.setProviderAvailable);

  const change = async (value: boolean) => {
    if (value && accountStatus === 'SUSPENDED_LOW_BALANCE') {
      flashToast({ title: t('pausedAccountTitle'), message: t('pausedAccountSub'), tone: 'error' });
      return;
    }
    if (value && accountStatus !== 'ACTIVE') {
      setProviderAvailable(false);
      flashToast({ title: t('approvalPendingTitle'), message: t('needApprovalToGoOnline'), tone: 'error' });
      return;
    }
    if (value) {
      const coords = await getCurrentCoords();
      if (!coords) {
        setProviderAvailable(false);
        flashToast({
          title: t('errorTitle'),
          message: t('errEnableLocationProvider'),
          tone: 'error',
        });
        return;
      }
      setProviderAvailable(true);
      try {
        await setAvailability(true, coords);
      } catch (e) {
        logger.warn('Failed to go online:', e);
        setProviderAvailable(false);
        // The server says why (commission owed, account not verified).
        flashToast({
          title: t('errorTitle'),
          message: getApiErrorMessage(e, t('errEnableLocationProvider')),
          tone: 'error',
        });
      }
      return;
    }

    setProviderAvailable(false);
    try {
      await setAvailability(false);
    } catch (e) {
      logger.warn('Failed to go offline:', e);
      setProviderAvailable(true);
    }
  };

  // Finding the position takes a moment: a second tap meanwhile is ignored.
  const { run: toggle, busy } = useOneAtATime(change);

  return { isAvailable, toggle, busy };
}
