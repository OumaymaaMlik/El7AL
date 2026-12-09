import { useRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { BottomSheet } from '../../../shared/ui/BottomSheet';
import { Button } from '../../../shared/ui/Button';
import { Input } from '../../../shared/ui/Input';
import { PasswordStrengthMeter } from '../../../shared/ui/PasswordStrengthMeter';
import { Txt } from '../../../shared/ui/Txt';
import { space } from '../../../shared/theme/tokens';
import { useThemeStore } from '../../../shared/store/useThemeStore';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { useChangePassword } from '../hooks/useChangePassword';
import type { EditProfileForm } from '../hooks/useEditProfile';

export function ChangePasswordSheet({ form }: { form: EditProfileForm }) {
  const colors = useThemeStore((state) => state.colors);
  const { t } = useTranslation();
  const close = () => form.setPasswordOpen(false);
  const password = useChangePassword(close);
  const next = useRef<TextInput>(null);
  const confirm = useRef<TextInput>(null);
  const icon = <ShieldCheck size={18} color={colors.textMuted} />;

  return (
    <BottomSheet
      visible={form.passwordOpen}
      onClose={() => {
        password.reset();
        close();
      }}
      title={t('changePasswordTitle')}
    >
      <View style={styles.form}>
        <Input
          label={t('oldPasswordLabel')}
          placeholder="••••••••"
          value={password.oldPassword}
          onChangeText={password.setOldPassword}
          secureTextEntry
          icon={icon}
          autoComplete="current-password"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => next.current?.focus()}
        />
        <Input
          inputRef={next}
          label={t('newPassword')}
          placeholder="••••••••"
          value={password.newPassword}
          onChangeText={password.setNewPassword}
          secureTextEntry
          icon={icon}
          autoComplete="new-password"
          hint={t('passwordHint')}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirm.current?.focus()}
        />

        <PasswordStrengthMeter password={password.newPassword} />

        <Input
          inputRef={confirm}
          label={t('confirmNewPasswordLabel')}
          placeholder="••••••••"
          value={password.confirmPassword}
          onChangeText={password.setConfirmPassword}
          secureTextEntry
          icon={icon}
          autoComplete="new-password"
          error={password.mismatch ? t('passwordsDiffer') : undefined}
          returnKeyType="done"
          onSubmitEditing={() => void password.submit()}
        />

        {Boolean(password.error) && (
          <Txt variant="small" color={colors.dangerText} accessibilityRole="alert">
            {password.error}
          </Txt>
        )}

        <Button
          title={t('changePasswordAction')}
          onPress={() => void password.submit()}
          loading={password.saving}
          disabled={!password.ready}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
});
