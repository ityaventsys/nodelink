import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Extra breathing room (dp) kept between a sheet's bottom edge and the keyboard. Raise it for a bigger gap. */
const KEYBOARD_GAP = 16;

/**
 * Distance (dp) a bottom sheet must be lifted so it clears the on-screen keyboard,
 * or 0 when the keyboard is hidden. Used instead of KeyboardAvoidingView because on an
 * edge-to-edge Android screen the Modal window does not resize for the keyboard.
 *
 * On Android the measured keyboard edge can leave out the navigation-bar height, which
 * is what hid the bottom of the input, so that inset is added back there.
 */
export function useKeyboardOffset(): number {
  const insets = useSafeAreaInsets();
  const [raw, setRaw] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: KeyboardEvent) => {
      const winH = Dimensions.get('window').height;
      const top = e.endCoordinates.screenY;
      setRaw(top > 0 && top < winH ? winH - top : e.endCoordinates.height);
    };
    const onHide = () => setRaw(0);

    const a = Keyboard.addListener(showEvt, onShow);
    const b = Keyboard.addListener(hideEvt, onHide);
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  if (raw === 0) return 0;
  return raw + (Platform.OS === 'android' ? insets.bottom : 0) + KEYBOARD_GAP;
}
