import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/**
 * Two staggered waves that expand from the centre of the visible map while NodeLink scans for
 * merchants. It is a separate, non-interactive overlay on purpose: animating inside map markers
 * forces the native map to re-draw marker bitmaps every frame, which is what makes Android maps
 * stutter. Here both loops run on the native driver (60 FPS) and the pins stay plain static views.
 */
export function RadarPulseOverlay({
  active,
  size = 200,
  color = '#10B981',
}: {
  /** Show while scanning nearby merchants / running an AI discovery. */
  active: boolean;
  /** Diameter of the outer ring in px. */
  size?: number;
  color?: string;
}) {
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      ring1.setValue(0);
      ring2.setValue(0);
      return;
    }
    const wave = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );
    const a = wave(ring1, 0);
    const b = wave(ring2, 900);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [active, ring1, ring2]);

  if (!active) return null;

  const ring = (v: Animated.Value) => ({
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }],
    opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.55, 0.2, 0] }),
  });

  return (
    <View pointerEvents="none" style={styles.fill}>
      {[ring1, ring2].map((v, i) => (
        <Animated.View
          key={i}
          style={[
            styles.ring,
            { width: size, height: size, borderRadius: size / 2, borderColor: color, backgroundColor: color + '26' },
            ring(v),
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 2 },
});
