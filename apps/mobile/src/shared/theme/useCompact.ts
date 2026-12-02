import { useWindowDimensions } from 'react-native';

/** A narrow phone (or a wider one with enlarged text), where large titles and figures need a smaller size. */
export function useCompact(below = 350): boolean {
  const { width, fontScale } = useWindowDimensions();
  return width / Math.min(Math.max(fontScale, 1), 1.2) < below;
}
