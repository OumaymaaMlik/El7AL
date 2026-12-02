/**
 * El 7al design tokens: spacing, shape and size.
 * One 4-point spacing scale, three corner radii, six type sizes.
 */
import { Platform, TextStyle } from 'react-native';

/**
 * Add to every TextInput's style. Lets the field shrink inside a row and, on the
 * web, removes the browser's own focus ring (the field border shows focus instead).
 */
export const inputReset: TextStyle =
  Platform.OS === 'web' ? ({ minWidth: 0, outlineStyle: 'none' } as unknown as TextStyle) : { minWidth: 0 };

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Horizontal page margin used by every screen. */
export const gutter = 20;

export const radius = {
  /** Tags, chips, small insets */
  sm: 8,
  /** Controls, cards, list panels */
  md: 14,
  /** Cards, list panels and hero panels */
  lg: 24,
  /** Bottom sheets (top corners) */
  xl: 28,
  /** Circles (avatars, dots, switches) */
  full: 999,
} as const;

/** Minimum touch target on both platforms. */
export const hitTarget = 44;

/** Standard control height (inputs, secondary buttons). */
export const controlHeight = 52;

/** Height of the pill buttons. */
export const buttonHeight = 54;

/** Height of the bottom tab bar above the device's bottom inset. */
export const tabBarHeight = 64;

export const fontSize = {
  caption: 12,
  small: 14,
  body: 16,
  heading: 22,
  title: 34,
  display: 44,
} as const;

/**
 * Layout rules every screen follows (see DESIGN_SYSTEM.md, "Spacing rules").
 * Headers never touch the top edge: the status bar (or at least `minTop` on the web) plus `headerTop`.
 */
export const layout = {
  /** Side margin of every page and header. */
  gutter: 20,
  /** Smallest space above a header when the device reports no status-bar inset (the web). */
  minTop: 16,
  /** Space between the status bar and the first row of a header. */
  headerTop: 12,
  /** Space under the last row of a green header. */
  headerBottom: 24,
  /** Gap between the rows of a header or a card. */
  rowGap: 16,
  /** Padding inside a stat tile or a small card. */
  tilePad: 16,
  /** Radius of an icon tile inside a card: the card radius (24) minus its padding (14). */
  tileRadius: 10,
} as const;

/**
 * How far the phone's "text size" setting may enlarge the app's text. Beyond this, labels collide and leave their
 * buttons on narrow phones.
 */
export const MAX_FONT_SCALE = 1.2;
