import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { fonts } from '../lib/theme';
import { FuzzMark } from './FuzzMark';

/** Igual que en app.json (expo-splash-screen): mismo tamaño y fondo, así el paso no se nota. */
const SIZE = 104;
const BG = '#0B0B0A';
const LIME = '#D7FF3A';
const INK = '#F2F0EA';
const GAP = 18;
const WORD = 'FUZZ';
const FONT = 60;
const GLOW = 420;
const TAGLINE = 'Instrumentos usados, con precio claro';

// curvas largas y suaves (sin rebote)
const expoOut = Easing.bezier(0.16, 1, 0.3, 1);
const inOut = Easing.bezier(0.65, 0, 0.35, 1);

/**
 * Entrada de la app. Arranca idéntica al splash nativo (el disco solo) y lo reemplaza sin salto:
 * las dos mitades se abren apenas y vuelven a encajar (el canje), el disco se corre a la izquierda
 * mientras "FUZZ" sube letra por letra a su lado. Detrás se enciende una luz lima y una línea fina
 * se abre desde el centro (la señal); abajo aparece qué es FUZZ. Todo se disuelve hacia la app.
 */
export function IntroSplash({ onDone }: { onDone: () => void }) {
  const still = useReducedMotion();
  const gap = useSharedValue(1);
  const slide = useSharedValue(0);
  const word = useSharedValue(0);
  const out = useSharedValue(0);
  const glow = useSharedValue(0);
  const line = useSharedValue(0);
  const tag = useSharedValue(0);
  const [wordW, setWordW] = useState<number | null>(null);

  useEffect(() => {
    if (wordW === null) return; // hace falta el ancho del nombre para centrar la firma
    let exitAt = 380;
    if (still) {
      slide.value = 1;
      word.value = 1;
      glow.value = 1;
      line.value = 1;
      tag.value = 1;
    } else {
      // la luz y la señal acompañan desde el primer cuadro
      glow.value = withTiming(1, { duration: 1300, easing: expoOut });
      line.value = withDelay(120, withTiming(1, { duration: 1100, easing: expoOut }));
      tag.value = withDelay(900, withTiming(1, { duration: 700, easing: expoOut }));
      // 1) las mitades se separan y vuelven a encajar
      gap.value = withSequence(
        withTiming(2.1, { duration: 420, easing: expoOut }),
        withTiming(1, { duration: 620, easing: inOut }),
      );
      // 2) el disco se corre y el nombre sube a su lado
      slide.value = withDelay(260, withTiming(1, { duration: 900, easing: expoOut }));
      word.value = withDelay(360, withTiming(1, { duration: 820, easing: expoOut }));
      exitAt = 1750;
    }
    // 3) salida hacia la app
    out.value = withDelay(
      exitAt,
      withTiming(1, { duration: 520, easing: Easing.bezier(0.33, 0, 0.2, 1) }, (finished) => {
        if (finished) scheduleOnRN(onDone);
      }),
    );
  }, [wordW, still, gap, slide, word, out, glow, line, tag, onDone]);

  const shift = wordW === null ? 0 : (GAP + wordW) / 2;
  const root = useAnimatedStyle(() => ({ opacity: 1 - out.value }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * glow.value * (1 - out.value),
    transform: [{ translateX: -shift * slide.value }, { scale: 0.55 + 0.45 * glow.value + 0.15 * out.value }],
  }));
  const lineStyle = useAnimatedStyle(() => ({ opacity: 1 - out.value, transform: [{ scaleX: line.value }] }));
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tag.value * (1 - out.value),
    transform: [{ translateY: (1 - tag.value) * 10 - 14 * out.value }],
  }));
  const group = useAnimatedStyle(() => ({
    transform: [
      { translateX: -shift * slide.value },
      { translateY: -14 * out.value },
      { scale: 1 - 0.05 * out.value },
    ],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.root, root]}
      pointerEvents="none"
      // en cuanto la copia está dibujada, se suelta el splash nativo
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* la luz detrás del disco */}
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none">
        <Svg width={GLOW} height={GLOW}>
          <Defs>
            <RadialGradient id="introGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={LIME} stopOpacity={0.5} />
              <Stop offset="0.45" stopColor={LIME} stopOpacity={0.12} />
              <Stop offset="1" stopColor={LIME} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={GLOW} height={GLOW} fill="url(#introGlow)" />
        </Svg>
      </Animated.View>
      {/* la señal: una línea fina que se abre desde el centro */}
      <Animated.View style={[styles.line, lineStyle]} pointerEvents="none">
        <LinearGradient
          colors={['rgba(215,255,58,0)', 'rgba(215,255,58,0.38)', 'rgba(215,255,58,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View style={[{ width: SIZE, height: SIZE }, group]}>
        <FuzzMark size={SIZE} color={LIME} cut={BG} gap={gap} />
        {/* el nombre queda a la derecha del disco; las letras suben desde una línea invisible */}
        <View style={styles.word} onLayout={(e) => wordW === null && setWordW(e.nativeEvent.layout.width)}>
          {WORD.split('').map((ch, i) => (
            <Letter key={i} ch={ch} i={i} progress={word} />
          ))}
        </View>
      </Animated.View>
      <Animated.Text style={[styles.tagline, tagStyle]} allowFontScaling={false}>
        {TAGLINE}
      </Animated.Text>
    </Animated.View>
  );
}

function Letter({ ch, i, progress }: { ch: string; i: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // cada letra entra un poco después que la anterior
    const p = Math.min(1, Math.max(0, progress.value * 1.45 - i * 0.15));
    return { opacity: interpolate(p, [0, 0.6], [0, 1], 'clamp'), transform: [{ translateY: (1 - p) * FONT * 0.7 }] };
  });
  return (
    <View style={styles.mask}>
      <Animated.Text style={[styles.letter, style]} allowFontScaling={false}>
        {ch}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: BG, alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  glow: { position: 'absolute', width: GLOW, height: GLOW, top: '50%', left: '50%', marginTop: -GLOW / 2, marginLeft: -GLOW / 2 },
  // degradé hacia los bordes: la línea se apaga antes de tocar los lados
  line: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1 },
  tagline: { position: 'absolute', top: '50%', marginTop: SIZE / 2 + 26, fontFamily: fonts.body, fontSize: 14, letterSpacing: -0.1, color: 'rgba(242,240,234,0.6)' },
  word: { position: 'absolute', left: SIZE + GAP, top: 0, height: SIZE, flexDirection: 'row', alignItems: 'center' },
  mask: { overflow: 'hidden', height: FONT * 1.05, justifyContent: 'center' },
  letter: { fontFamily: fonts.bodyBold, fontSize: FONT, lineHeight: FONT * 1.05, letterSpacing: -2.6, color: INK, includeFontPadding: false },
});
