import React from 'react';
import { Pressable, Text, StyleSheet, ActivityIndicator, ViewStyle, TextStyle, StyleProp } from 'react-native';
import { useThemeStore } from '../store/useThemeStore';
import { useType } from '../theme/useType';
import { buttonHeight, radius, space, MAX_FONT_SCALE } from '../theme/tokens';

interface ButtonProps {
  title: string;
  onPress: () => void;
  /**
   * accent: the single primary action of a screen (lime).
   * primary: brand green. secondary: quiet filled. outline: ink border. destructive: deep red.
   */
  variant?: 'primary' | 'accent' | 'secondary' | 'outline' | 'destructive';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  /** Where the icon sits relative to the label. Defaults to after the label. */
  iconPosition?: 'left' | 'right';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export function Button({
  title,
  onPress,
  variant = 'accent',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'right',
  accessibilityLabel,
  style,
  textStyle,
}: ButtonProps) {
  const colors = useThemeStore((state) => state.colors);
  const type = useType();

  const getVariantStyles = (): { button: ViewStyle; text: { color: string } } => {
    switch (variant) {
      case 'primary':
        return { button: { backgroundColor: colors.brand }, text: { color: colors.onBrand } };
      case 'secondary':
        return { button: { backgroundColor: colors.raised }, text: { color: colors.text } };
      case 'outline':
        return {
          button: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.text },
          text: { color: colors.text },
        };
      case 'destructive':
        return { button: { backgroundColor: colors.dangerFill }, text: { color: colors.onBrand } };
      case 'accent':
      default:
        return { button: { backgroundColor: colors.action }, text: { color: colors.onAction } };
    }
  };

  const vStyles = getVariantStyles();
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        vStyles.button,
        pressed && styles.pressed,
        disabled && styles.disabledButton,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={vStyles.text.color} />
      ) : (
        <>
          {iconPosition === 'left' && icon}
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[type.button, vStyles.text, styles.text, textStyle]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
          >
            {title}
          </Text>
          {iconPosition === 'right' && icon}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: buttonHeight,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
    gap: space.sm,
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.985 }],
  },
  disabledButton: {
    opacity: 0.5,
  },
  text: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
