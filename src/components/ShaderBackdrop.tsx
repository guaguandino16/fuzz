import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { colors, getScheme, themed } from '../lib/theme';

/**
 * Fondo en degradé: tres manchas de color muy suaves (lima, verde agua y celeste) que suben desde
 * abajo sobre el negro cálido, como luz detrás de un vidrio. Cada una da vueltas por su cuenta (x e y
 * con ritmos distintos, así nunca repiten el mismo dibujo), respira de tamaño y se corre con el gesto. Sin GL: solo transformaciones nativas, que no gastan batería ni traban el hilo principal.
 */

/** Un valor compartido o derivado de Reanimated (solo se lee). */
type Readable = { get: () => number };

type Props = {
  /** -1..1 horizontal del arrastre */
  dragX?: Readable;
  /** -1..0 vertical del arrastre (arriba = canje) */
  dragY?: Readable;
  /** color principal, en 0..1 */
  tint?: [number, number, number];
  /** intensidad (0.1–0.35) */
  amp?: number;
  /** de dónde sale la luz, en 0..1 (y hacia abajo) */
  source?: [number, number];
};

const TEAL = '#5FD3B8';
/**
 * Cada mancha se dibuja en un lienzo más grande que la pantalla. Si el lienzo midiera lo mismo que
 * la pantalla, al moverse o seguir el arrastre su borde entraría en cuadro y el degradé se vería
 * cortado. PAD es mayor que el corrimiento máximo: órbita 130 + arrastre 36 + lo que achica la escala
 * (0,92 sobre el lienzo de un iPhone grande, unos 95 px por lado).
 */
const PAD = 280;
/** Grano fino encima del degradé: le da textura y disimula las bandas de los degradés oscuros. */
const GRAIN = require('../../assets/textures/grain.png');
const SKY = '#8EC5FF';

const toHex = ([r, g, b]: [number, number, number]) =>
  `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

export function ShaderBackdrop({ dragX, dragY, tint = [0.843, 1, 0.227], amp = 0.2, source = [0.5, 1.05] }: Props) {
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const still = useReducedMotion();
  const light = getScheme() === 'light';
  const k = (light ? 0.55 : 1) * Math.min(1.6, amp / 0.2);
  const main = toHex(tint);
  const [sx, sy] = source;
  const animate = focused && !still;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.wrap]}>
      <Blob key={main} color={main} x={sx} y={sy} rx={width * 0.95} ry={height * 0.42} opacity={0.5 * k} period={9000} drift={[110, 90]} dragX={dragX} dragY={dragY} pull={36} animate={animate} />
      <Blob color={TEAL} x={sx - 0.5} y={sy + 0.02} rx={width * 0.8} ry={height * 0.36} opacity={0.38 * k} period={11500} drift={[-130, 70]} dragX={dragX} dragY={dragY} pull={18} animate={animate} />
      <Blob color={SKY} x={sx + 0.55} y={sy - 0.04} rx={width * 0.7} ry={height * 0.32} opacity={0.3 * k} period={13500} drift={[100, -80]} dragX={dragX} dragY={dragY} pull={-14} animate={animate} />
      <Grain width={width} height={height} opacity={light ? 0.6 : 1} />
    </View>
  );
}

/** Mosaico de la textura de grano. resizeMode="repeat" no cubre la pantalla en iOS, así que se arma a mano. */
const TILE = 128;
function Grain({ width, height, opacity }: { width: number; height: number; opacity: number }) {
  const cols = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  return (
    <View style={[StyleSheet.absoluteFill, { opacity }]}>
      {Array.from({ length: rows * cols }, (_, i) => (
        <Image key={i} source={GRAIN} style={{ position: 'absolute', left: (i % cols) * TILE, top: Math.floor(i / cols) * TILE, width: TILE, height: TILE }} />
      ))}
    </View>
  );
}

function Blob({
  color,
  x,
  y,
  rx,
  ry,
  opacity,
  period,
  drift,
  dragX,
  dragY,
  pull,
  animate,
}: {
  color: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  opacity: number;
  period: number;
  drift: [number, number];
  dragX?: Readable;
  dragY?: Readable;
  pull: number;
  animate: boolean;
}) {
  const { width, height } = useWindowDimensions();
  // Tres relojes por mancha: x, y y tamaño, con periodos que no se sincronizan (1 : 1,37 : 1,71).
  const tx = useSharedValue(0.5);
  const ty = useSharedValue(0.5);
  const ts = useSharedValue(0.5);
  useEffect(() => {
    const clocks: [typeof tx, number][] = [
      [tx, period],
      [ty, period * 1.37],
      [ts, period * 1.71],
    ];
    if (!animate) {
      clocks.forEach(([v]) => cancelAnimation(v));
      return;
    }
    const sine = Easing.inOut(Easing.sin);
    // arranca desde el centro hacia un lado: el primer tramo dura la mitad, así no hay salto
    clocks.forEach(([v, d], i) => {
      const to = i % 2 ? 0 : 1;
      v.set(
        withTiming(to, { duration: d / 2, easing: sine }, (done) => {
          if (done) v.value = withRepeat(withTiming(1 - to, { duration: d, easing: sine }), -1, true);
        }),
      );
    });
    return () => clocks.forEach(([v]) => cancelAnimation(v));
  }, [animate, period, tx, ty, ts]);

  const [dx, dy] = drift;
  const gx = dragX as SharedValue<number> | undefined;
  const gy = dragY as SharedValue<number> | undefined;
  const a = useAnimatedStyle(() => {
    const px = tx.value * 2 - 1;
    const py = ty.value * 2 - 1;
    const ps = ts.value * 2 - 1;
    const hx = gx ? gx.value : 0;
    const hy = gy ? gy.value : 0;
    return {
      opacity: 0.86 + 0.14 * ts.value,
      transform: [
        { translateX: px * dx + hx * pull },
        { translateY: py * dy + hy * Math.abs(pull) * 0.8 },
        { scale: 1.01 + ps * 0.09 + Math.abs(hx) * 0.05 },
      ],
    };
  });

  const id = `g${color.slice(1)}`;
  return (
    <Animated.View
      entering={FadeIn.duration(900)}
      exiting={FadeOut.duration(900)}
      style={[{ position: 'absolute', left: -PAD, top: -PAD, width: width + PAD * 2, height: height + PAD * 2 }, a]}
    >
      <Svg width={width + PAD * 2} height={height + PAD * 2}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={opacity} />
            <Stop offset="0.45" stopColor={color} stopOpacity={opacity * 0.55} />
            <Stop offset="0.75" stopColor={color} stopOpacity={opacity * 0.16} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={PAD + x * width} cy={PAD + y * height} rx={rx} ry={ry} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { backgroundColor: colors.bg, overflow: 'hidden' },
}));
