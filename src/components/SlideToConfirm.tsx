import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useReducedMotion,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { colors, ease, fonts, getScheme, themed, veil } from '../lib/theme';
import { haptic, T, type IconName } from './ui';

const SIZES = { md: { H: 64, KNOB: 52, font: 16, icon: 24 }, sm: { H: 50, KNOB: 40, font: 14, icon: 20 } } as const;

/**
 * Deslizar para confirmar. Arrastras la perilla hasta el final; si sueltas antes, vuelve.
 * `progress` (0..1) permite que otras piezas de la pantalla se muevan con el dedo.
 * Si `onConfirm` devuelve `false` (por ejemplo, faltan datos), la perilla tiembla y vuelve.
 */
export function SlideToConfirm({
  label,
  doneLabel = 'Listo',
  onConfirm,
  color = colors.accent,
  icon = 'arrow-right',
  progress,
  disabled = false,
  size = 'md',
}: {
  label: string;
  doneLabel?: string;
  onConfirm: () => void | boolean;
  color?: string;
  icon?: IconName;
  progress?: SharedValue<number>;
  disabled?: boolean;
  size?: keyof typeof SIZES;
}) {
  const { H, KNOB, font, icon: iconSize } = SIZES[size];
  const PAD = (H - KNOB) / 2;
  const still = useReducedMotion();
  const [w, setW] = useState(0);
  const max = Math.max(1, w - KNOB - PAD * 2);
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const armed = useSharedValue(0);
  const done = useSharedValue(0);
  const hint = useSharedValue(0);
  const [finished, setFinished] = useState(false);

  // Brillo que recorre el texto para invitar a deslizar.
  useEffect(() => {
    if (still || disabled) return;
    hint.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.quad) }), -1, false);
  }, [hint, still, disabled]);

  const reject = () => {
    haptic.warn();
    done.value = 0;
    x.value = withSequence(
      withTiming(max * 0.12, { duration: 90 }),
      withTiming(max * 0.04, { duration: 90 }),
      withTiming(0, { duration: 420, easing: ease.out }),
    );
    progress?.set(withTiming(0, { duration: 500, easing: ease.out }));
  };

  const confirm = () => {
    if (disabled) return;
    if (onConfirm() === false) return reject();
    setFinished(true);
    haptic.success();
    // si el usuario vuelve a esta pantalla, la perilla está otra vez al principio
    setTimeout(() => {
      setFinished(false);
      x.value = withTiming(0, { duration: 500, easing: ease.out });
      done.value = 0;
      progress?.set(withTiming(0, { duration: 500, easing: ease.out }));
    }, 900);
  };

  const pan = usePanGesture({
    enabled: !finished && !disabled && w > 0,
    minDistance: 2,
    onBegin: () => {
      'worklet';
      start.value = x.value;
    },
    onUpdate: (e) => {
      'worklet';
      const v = Math.min(max, Math.max(0, start.value + e.translationX));
      x.value = v;
      progress?.set(v / max);
      const nowArmed = v > max * 0.86 ? 1 : 0;
      if (nowArmed !== armed.value) {
        armed.value = nowArmed;
        scheduleOnRN(haptic.select);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (x.value > max * 0.86 || (x.value > max * 0.5 && e.velocityX > 800)) {
        x.value = withTiming(max, { duration: 220, easing: ease.out });
        progress?.set(withTiming(1, { duration: 220 }));
        done.value = withTiming(1, { duration: 300 });
        scheduleOnRN(confirm);
      } else {
        x.value = withTiming(0, { duration: 600, easing: ease.out });
        progress?.set(withTiming(0, { duration: 600, easing: ease.out }));
      }
      armed.value = 0;
    },
  });

  // Tocar sin arrastrar: la perilla amaga para enseñar el gesto.
  const nudge = () => {
    if (disabled) return;
    haptic.light();
    x.value = withSequence(withTiming(max * 0.22, { duration: 260, easing: ease.out }), withTiming(0, { duration: 520, easing: ease.out }));
  };

  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fill = useAnimatedStyle(() => ({ width: x.value + KNOB + PAD }));
  const text = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, max * 0.55], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: interpolate(x.value, [0, max], [0, 24], Extrapolation.CLAMP) }],
  }));
  const shine = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(hint.value, [0, 1], [-80, w + 80]) }, { skewX: '-20deg' }] }));
  const doneStyle = useAnimatedStyle(() => ({ opacity: done.value }));

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[styles.track, { height: H, borderRadius: H / 2 }, disabled && { opacity: 0.4 }]}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={disabled ? undefined : 'Desliza hacia la derecha, o toca dos veces, para confirmar'}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={confirm}
        onTouchEnd={() => {
          if (x.value < 4 && !finished) nudge();
        }}
      >
        <Animated.View style={[styles.fill, { backgroundColor: `${color}2E`, borderRadius: H / 2 }, fill]} />
        <Animated.View style={[styles.labelWrap, { paddingLeft: KNOB + PAD * 2, paddingRight: 14 }, text]} pointerEvents="none">
          <View style={{ overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="bodyStrong" style={{ fontFamily: fonts.bodyMed, fontSize: font }} color={colors.text} numberOfLines={1}>
              {label}
            </T>
            <MaterialCommunityIcons name="chevron-double-right" size={18} color={colors.muted} />
            <Animated.View style={[styles.shine, shine]} />
          </View>
        </Animated.View>
        <Animated.View style={[styles.labelWrap, { paddingLeft: KNOB }, doneStyle]} pointerEvents="none">
          <T v="bodyStrong" color={color} style={{ fontFamily: fonts.bodyMed, fontSize: font }} numberOfLines={1}>
            {doneLabel}
          </T>
        </Animated.View>
        <Animated.View style={[styles.knob, { left: PAD, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: disabled ? veil(0.25) : color }, knob]}>
          <MaterialCommunityIcons name={icon} size={iconSize} color={colors.ink} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = themed(() => StyleSheet.create({
  track: {
    backgroundColor: veil(0.06),
    borderWidth: 1,
    borderColor: veil(0.10),
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  knob: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  // reflejo: blanco sobre los dos fondos (en claro, un velo oscuro se veía como una caja gris)
  shine: { position: 'absolute', top: -10, bottom: -10, width: 40, backgroundColor: getScheme() === 'light' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.10)' },
}));
