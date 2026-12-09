import { useState } from 'react';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { getApiErrorMessage } from '../../../shared/utils/apiError';
import { calculatePasswordStrength } from '../../../shared/utils/password';
import { useNotificationStore } from '../../notifications/store/useNotificationStore';
import { changePassword } from '../api/profile.api';

/** The three fields of "change password" and sending them. */
export function useChangePassword(onDone: () => void) {
  const { t } = useTranslation();
  const flashToast = useNotificationStore((state) => state.flashToast);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const ready =
    oldPassword.length > 0 &&
    newPassword.length >= 8 &&
    newPassword === confirmPassword &&
    calculatePasswordStrength(newPassword) >= 2;

  const reset = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(undefined);
  };

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(undefined);
    try {
      await changePassword(oldPassword, newPassword);
      reset();
      onDone();
      flashToast({ title: t('passwordChanged'), message: t('passwordChangedText'), tone: 'success' });
    } catch (e) {
      setError(getApiErrorMessage(e, t('passwordChangeFailed')));
    } finally {
      setSaving(false);
    }
  };

  return {
    oldPassword,
    setOldPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    mismatch,
    ready,
    saving,
    error,
    reset,
    submit,
  };
}
