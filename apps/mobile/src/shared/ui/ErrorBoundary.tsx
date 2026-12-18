import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from './Button';
import { Txt } from './Txt';
import { useThemeStore } from '../store/useThemeStore';
import { useTranslation } from '../store/useLanguageStore';

function Fallback({ onRetry }: { onRetry: () => void }) {
  const colors = useThemeStore((s) => s.colors);
  const { t } = useTranslation();
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Txt variant="title" accessibilityRole="header" style={styles.text}>
        {t('crashTitle')}
      </Txt>
      <Txt variant="body" color={colors.textMuted} style={styles.text}>
        {t('crashText')}
      </Txt>
      <Button title={t('retry')} onPress={onRetry} />
    </View>
  );
}

/** If a screen fails while it is drawn, the person sees this page with a way to try again instead of a closed app. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    // The reporting wrapper around the app (Sentry) sees it too; this keeps a trace in the device log.
    console.warn('A screen failed:', error);
  }

  render() {
    if (this.state.failed) return <Fallback onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', gap: 16, padding: 24 },
  text: { textAlign: 'center' },
});
