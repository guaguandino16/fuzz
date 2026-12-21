import { useEffect, useId } from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, ClipPath, Defs, Mask, Path, Rect } from 'react-native-svg';
import { colors, fonts } from '../lib/theme';

/**
 * La marca de FUZZ: un disco lima partido en dos por una onda recortada (la señal de un pedal de
 * fuzz; las dos mitades que encajan son el canje). Misma geometría que assets/icon.png y
 * assets/splash-icon.png (scratch: logo2/final.py), así la entrada arranca igual que el splash.
 * Unidades del radio del disco: la onda va de -W a W, con amplitud A, recorte K y grosor SW.
 */
export const MARK = { W: 1.2, A: 0.36, K: 8, SW: 0.2 } as const;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** El corte de la marca en un cuadrado de lado `size`. phase: corrimiento en ciclos (0 = el ícono). */
export function cutPath(size: number, phase: number) {
  'worklet';
  const W = 1.2;
  const A = 0.36;
  const K = 8;
  const n = 72;
  const R = size / 2;
  const norm = Math.tanh(K);
  let d = '';
  for (let i = 0; i <= n; i++) {
    const x = -W + (2 * W * i) / n;
    const s = Math.sin((Math.PI * (x + W)) / W + 2 * Math.PI * phase);
    const y = A * (Math.tanh(K * s) / norm);
    d += (i === 0 ? 'M' : 'L') + (R + x * R).toFixed(2) + ' ' + (R - y * R).toFixed(2);
  }
  return d;
}

/**
 * Camino de la onda dentro de un cuadrado de lado `size`.
 * gain: amplitud relativa (1 = la del ícono). phase: corrimiento en ciclos (0 = la del ícono).
 */
export function wavePath(size: number, gain: number, phase: number, x0In?: number, x1In?: number, ampIn?: number) {
  'worklet';
  // Sin valores por defecto en los parámetros: en el hilo de UI se evalúan antes de que la
  // función reciba lo que captura (MARK), y la app se cierra.
  const k = 5;
  const periods = 1.5;
  const x0 = x0In ?? 0.18;
  const x1 = x1In ?? 0.82;
  const amp = ampIn ?? 0.14;
  const n = 64;
  const norm = Math.tanh(k);
  const cy = size / 2;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = Math.sin((t * periods + phase) * Math.PI * 2);
    const y = cy - size * amp * gain * (Math.tanh(k * s) / norm);
    const x = size * (x0 + (x1 - x0) * t);
    d += (i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d;
}

/**
 * La marca dibujada. El corte se pinta con `cut` (el color del fondo) y se recorta al disco, así
 * nada sobresale aunque detrás haya una luz o un degradé. `phase` (corrimiento de la onda) y `gap` (grosor del
 * corte, 1 = el del ícono) pueden ser valores animados.
 */
export function FuzzMark({
  size,
  color = colors.accent,
  cut = colors.bg,
  phase,
  gap,
  style,
}: {
  size: number;
  color?: string;
  cut?: string;
  phase?: SharedValue<number>;
  gap?: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
}) {
  const sw = (size / 2) * MARK.SW;
  const clip = `disk${useId().replace(/:/g, '')}`;
  const props = useAnimatedProps(() => ({
    d: cutPath(size, phase ? phase.value : 0),
    strokeWidth: sw * (gap ? gap.value : 1),
  }));
  // el corte sobresale del disco a los lados: se dibuja en un lienzo más ancho, centrado
  const pad = size * 0.25;
  return (
    <View style={[{ width: size, height: size }, style]} pointerEvents="none">
      <Svg width={size + pad * 2} height={size} viewBox={`${-pad} 0 ${size + pad * 2} ${size}`} style={{ marginLeft: -pad }}>
        <Defs>
          <ClipPath id={clip}>
            <Circle cx={size / 2} cy={size / 2} r={size / 2} />
          </ClipPath>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={color} />
        <AnimatedPath clipPath={`url(#${clip})`} animatedProps={props} stroke={cut} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </View>
  );
}

/**
 * La firma de FUZZ: el disco y el nombre. El corte es transparente de verdad (máscara), así sirve
 * sobre cualquier fondo. `height` es el alto del disco; el nombre se escala con él.
 */
export function FuzzLogo({
  height,
  color = colors.text,
  markColor = colors.accent,
  word = true,
  style,
}: {
  height: number;
  color?: string;
  markColor?: string;
  word?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const id = useId().replace(/:/g, '');
  const h = height;
  const fs = h * 0.58;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: h * 0.2 }, style]} accessible accessibilityRole="image" accessibilityLabel="FUZZ">
      <Svg width={h} height={h}>
        <Defs>
          <Mask id={id} maskUnits="userSpaceOnUse" x={0} y={0} width={h} height={h}>
            <Rect x={0} y={0} width={h} height={h} fill="#fff" />
            <Path d={cutPath(h, 0)} stroke="#000" strokeWidth={(h / 2) * MARK.SW} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Mask>
        </Defs>
        <Circle cx={h / 2} cy={h / 2} r={h / 2} fill={markColor} mask={`url(#${id})`} />
      </Svg>
      {word && (
        <Text allowFontScaling={false} style={{ fontFamily: fonts.bodyBold, fontSize: fs, lineHeight: fs * 1.1, letterSpacing: -fs * 0.045, color }}>
          FUZZ
        </Text>
      )}
    </View>
  );
}

/**
 * Indicador de carga de FUZZ: la misma onda, corriendo de izquierda a derecha.
 * Reemplaza al ActivityIndicator del sistema en botones y pasos.
 */
export function WaveLoader({ color = colors.text, width = 28, label = 'Cargando' }: { color?: string; width?: number; label?: string }) {
  const still = useReducedMotion();
  const phase = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    phase.value = withRepeat(withTiming(-1, { duration: 900, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(phase);
  }, [still, phase]);
  // el trazo ocupa todo el ancho: x de 0,12 a 0,88 de un cuadrado del ancho dado, recortado en alto
  const h = Math.round(width * 0.5);
  const props = useAnimatedProps(() => ({ d: wavePath(width, 1, phase.value, 0.12, 0.88, 0.12) }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ width, height: h, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={width} height={width}>
        <AnimatedPath
          animatedProps={props}
          stroke={color}
          strokeWidth={Math.max(2, width * 0.09)}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
