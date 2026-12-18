import { useEffect } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthStore } from '../src/features/auth/store/useAuthStore';
import { useLoadingStore } from '../src/shared/store/useLoadingStore';
import { translate } from '../src/shared/store/useLanguageStore';

export default function Index() {
  const { token, isLoadingSession, loadSavedSession } = useAuthStore();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const showLoading = useLoadingStore((state) => state.showLoading);
  const hideLoading = useLoadingStore((state) => state.hideLoading);

  useEffect(() => {
    loadSavedSession();
  }, [loadSavedSession]);

  useEffect(() => {
    if (isLoadingSession) {
      showLoading(translate('loadingShort'));
    } else {
      hideLoading();
    }
  }, [isLoadingSession, showLoading, hideLoading]);

  if (isLoadingSession) {
    return <View style={{ flex: 1, backgroundColor: '#0D5C3A' }} />;
  }

  if (token) {
    return <Redirect href={isAdmin ? '/dashboard_admin' : '/(tabs)/home'} />;
  }

  return <Redirect href="/(auth)/welcome" />;
}
