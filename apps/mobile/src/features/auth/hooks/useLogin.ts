import { isEmail } from '../../../shared/utils/email';
import { useState } from 'react';
import { useResetTo } from '../../../navigation/useResetTo';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { useLoadingStore } from '../../../shared/store/useLoadingStore';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { homeRouteFor } from '../../../navigation/routes';
import { login } from '../api/auth.api';
import { useAuthStore } from '../store/useAuthStore';

interface LoginErrors {
  identifier?: string;
  password?: string;
  submit?: string;
}

export function useLogin() {
  const resetTo = useResetTo();
  const { t } = useTranslation();
  const setSession = useAuthStore((state) => state.setSession);
  const showLoading = useLoadingStore((state) => state.showLoading);
  const hideLoading = useLoadingStore((state) => state.hideLoading);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});

  const clearError = (field: keyof LoginErrors) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async () => {
    if (loading) return;
    const next: LoginErrors = {};
    const email = identifier.trim().toLowerCase();
    if (!email) next.identifier = t('errEmailRequired');
    else if (!isEmail(email)) next.identifier = t('errEmailInvalid');
    if (!password.trim()) next.password = t('errPasswordRequired');
    if (next.identifier || next.password) {
      setErrors(next);
      return;
    }

    setErrors({});
    setLoading(true);
    showLoading(t('loadingSigningIn'), t('loadingPreparing'));
    try {
      const { token, refreshToken, user } = await login({ identifier: email, password });
      await setSession(token, user, refreshToken);
      resetTo(homeRouteFor(user.role));
    } catch (err) {
      setErrors({ submit: getApiErrorMessage(err, t('errLoginFailed')) });
    } finally {
      setLoading(false);
      hideLoading();
    }
  };

  return { identifier, password, loading, errors, setIdentifier, setPassword, clearError, submit };
}
