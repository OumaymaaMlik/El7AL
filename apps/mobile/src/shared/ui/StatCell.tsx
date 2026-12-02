import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeStore } from '../store/useThemeStore';
import { numeralFont } from '../theme/typography';
import { space, MAX_FONT_SCALE } from '../theme/tokens';
import { Txt } from './Txt';
import { useCompact } from '../theme/useCompact';

/** Shown in place of a figure that is not available. Never invent a number. */
const EMPTY_VALUE = '—';

interface StatCellProps {
  label: string;
  /** The figure, already formatted. Pass `EMPTY_VALUE` when there is none. */
  value: string;
  unit?: string;
  hint?: string;
  /** A small element after the figure, such as a star. */
  adornment?: React.ReactNode;
}

/**
 * One figure in a stat panel: a quiet label, a large condensed numeral, an optional
 * unit and hint. Put two per row inside a `Surface`, divided by hairlines.
 */
export function StatCell({ label, value, unit, hint, adornment }: StatCellProps) {
  const colors = useThemeStore((state) => state.colors);
  const isEmpty = value === EMPTY_VALUE;
  // Up to three figures share a row: below this width the large numerals do not fit.
  const compact = useCompact(400);
  return (
    <View
      style={[styles.cell, compact && styles.cellCompact]}
      accessible
      accessibilityLabel={`${label}: ${isEmpty ? '' : value} ${unit ?? ''} ${hint ?? ''}`}
    >
      <Txt variant="small" color={colors.textMuted} numberOfLines={3}>
        {label}
      </Txt>
      <View style={styles.valueRow}>
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[
            styles.value,
            compact && styles.valueCompact,
            isEmpty && styles.valueEmpty,
            { color: isEmpty ? colors.textMuted : colors.text },
          ]}
        >
          {value}
        </Text>
        {Boolean(unit) && (
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.unit, compact && styles.unitCompact, { color: colors.textSecondary }]}
          >
            {unit}
          </Text>
        )}
        {adornment}
      </View>
      {Boolean(hint) && (
        <Txt variant="caption" color={colors.textMuted} numberOfLines={2}>
          {hint}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    padding: space.lg,
    gap: space.xs,
  },
  cellCompact: { padding: space.md },
  valueCompact: { fontSize: 26, lineHeight: 32 },
  unitCompact: { fontSize: 14, lineHeight: 32 },
  valueRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  value: {
    fontFamily: numeralFont,
    fontSize: 44,
    lineHeight: 46,
  },
  valueEmpty: {
    fontSize: 28,
  },
  unit: {
    fontFamily: numeralFont,
    fontSize: 22,
    lineHeight: 46,
  },
});
