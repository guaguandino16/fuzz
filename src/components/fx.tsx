import { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../lib/theme';

/* ---------- Ecualizador (tasando...) ---------- */

export function Equalizer({ bars = 7, height = 64, color = colors.accent }: { bars?: number; height?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height }}>
      {Array.from({ length: bars }).map((_, i) => (
        <Bar key={i} i={i} height={height} color={color} />
      ))}
    </View>
  );
}

function Bar({ i, height, color }: { i: number; height: number; color: string }) {
  const v = useSharedValue(0.2);
  useEffect(() => {
    const d = 260 + ((i * 97) % 220);
    v.value = withDelay(
      i * 70,
      withRepeat(
        withSequence(
          withTiming(0.35 + ((i * 53) % 60) / 100, { duration: d, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.15, { duration: d, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        true,
      ),
    );
  }, [i, v]);
  const a = useAnimatedStyle(() => ({ height: v.value * height }));
  return <Animated.View style={[{ width: 8, borderRadius: 4, backgroundColor: color }, a]} />;
}

/* ---------- Confetti ---------- */

const PALETTE = [colors.accent, colors.like, colors.swap, colors.pass, colors.info, '#FFFFFF'];

/** Pseudoaleatorio determinístico: mismo resultado en cada render. */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function Confetti({ count = 46, origin = 0.4 }: { count?: number; origin?: number }) {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => ({
        angle: rnd(i, 1) * Math.PI * 2,
        dist: 120 + rnd(i, 2) * Math.max(width, 380) * 0.6,
        size: 6 + rnd(i, 3) * 8,
        color: PALETTE[i % PALETTE.length],
        rot: rnd(i, 4) * 720 - 360,
        delay: rnd(i, 5) * 120,
        round: rnd(i, 6) > 0.6,
      })),
    [count, width],
  );
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center' }]}>
      {pieces.map((p, i) => (
        <Piece key={i} {...p} top={height * origin} />
      ))}
    </View>
  );
}

function Piece({
  angle,
  dist,
  size,
  color,
  rot,
  delay,
  round,
  top,
}: {
  angle: number;
  dist: number;
  size: number;
  color: string;
  rot: number;
  delay: number;
  round: boolean;
  top: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 1500, easing: Easing.out(Easing.cubic) }));
  }, [t, delay]);
  const a = useAnimatedStyle(() => {
    const x = Math.cos(angle) * dist * t.value;
    const y = Math.sin(angle) * dist * t.value * 0.8 + t.value * t.value * 260;
    return {
      opacity: t.value < 0.75 ? 1 : 1 - (t.value - 0.75) * 4,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${rot * t.value}deg` }],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', top, width: size, height: round ? size : size * 0.45, borderRadius: round ? size : 2, backgroundColor: color },
        a,
      ]}
    />
  );
}

/* ---------- Pulso (aro que respira) ---------- */

export function Pulse({ size = 120, color = colors.accent }: { size?: number; color?: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }), -1, false);
  }, [v]);
  const a = useAnimatedStyle(() => ({ opacity: 0.6 * (1 - v.value), transform: [{ scale: 0.6 + v.value * 0.8 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, a]}
    />
  );
}
