import React from 'react';
import { Keyboard, TextInput, findNodeHandle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

/**
 * Keyboard handling for a form page that is shortened by a keyboard-avoiding view (a page with a fixed footer).
 * The keyboard library must not add the keyboard height again (that left a blank stretch under the form), so it only
 * brings the focused field into view, and again when the person moves to another field.
 * Returns whether the keyboard is up and a ref callback for the scroll view (it also forwards to `outerRef`).
 */
export function useKeyboardScroll(hasFooter: boolean, outerRef?: React.Ref<KeyboardAwareScrollView>) {
  const [keyboardUp, setKeyboardUp] = React.useState(false);
  const inner = React.useRef<KeyboardAwareScrollView | null>(null);

  const setRef = (node: KeyboardAwareScrollView | null) => {
    inner.current = node;
    if (typeof outerRef === 'function') outerRef(node);
    else if (outerRef) (outerRef as React.MutableRefObject<KeyboardAwareScrollView | null>).current = node;
  };

  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  React.useEffect(() => {
    if (!hasFooter || !keyboardUp) return;
    let last: unknown = null;
    const timer = setInterval(() => {
      const focused = TextInput.State.currentlyFocusedInput?.();
      if (!focused || focused === last) return;
      last = focused;
      const handle = findNodeHandle(focused as never);
      if (handle) inner.current?.scrollToFocusedInput(handle as never, 90);
    }, 250);
    return () => clearInterval(timer);
  }, [hasFooter, keyboardUp]);

  return { keyboardUp, setRef };
}
