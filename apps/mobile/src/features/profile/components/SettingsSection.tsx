import { StyleSheet } from 'react-native';
import { Platform } from 'react-native';
import { Bell, Globe, Moon } from 'lucide-react-native';
import { usePushTest } from '../../notifications/hooks/usePushTest';
import { Txt } from '../../../shared/ui/Txt';
import { LanguageSegments } from '../../../shared/ui/LanguageToggle';
import { Hairline, Surface } from '../../../shared/ui/Surface';
import { Toggle } from '../../../shared/ui/Toggle';
import { useThemeStore } from '../../../shared/store/useThemeStore';
import { useTranslation } from '../../../shared/store/useLanguageStore';
import { SettingRow } from './SettingRow';

/** Language and theme settings, as one card of rows. */
export function SettingsSection() {
  const { mode, toggleTheme } = useThemeStore();
  const { t } = useTranslation();
  const push = usePushTest();
  return (
    <Surface>
      <SettingRow Icon={Globe} label={t('languageLabel')} right={<LanguageSegments />} />
      <Hairline style={styles.sep} />
      <SettingRow
        Icon={Moon}
        label={t('darkTheme')}
        right={<Toggle accessibilityLabel={t('darkTheme')} value={mode === 'dark'} onValueChange={toggleTheme} />}
      />
      {Platform.OS !== 'web' && (
        <>
          <Hairline style={styles.sep} />
          <SettingRow
            Icon={Bell}
            label={t('pushTest')}
            right={push.testing ? <Txt variant="small">…</Txt> : null}
            onPress={() => void push.run()}
          />
        </>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  sep: { marginStart: 64 },
});
