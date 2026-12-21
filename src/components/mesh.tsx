import { themed } from '../lib/theme';
import { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Mask, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';

const sid = (raw: string) => raw.replace(/[^a-zA-Z0-9]/g, '');

type Blob = { color: string; x: number; y: number; r: number; opacity?: number };

/**
 * Aura: manchas de color difusas (mesh gradient) sobre fondo transparente.
 * Coordenadas en % del contenedor.
 */
export function Aura({ blobs, style, base }: { blobs: Blob[]; style?: StyleProp<ViewStyle>; base?: string }) {
  const id = sid(useId());
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          {blobs.map((b, i) => (
            <RadialGradient key={i} id={`g${id}${i}`} cx={b.x} cy={b.y} r={b.r} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={b.color} stopOpacity={b.opacity ?? 1} />
              <Stop offset="0.42" stopColor={b.color} stopOpacity={(b.opacity ?? 1) * 0.5} />
              <Stop offset="1" stopColor={b.color} stopOpacity="0" />
            </RadialGradient>
          ))}
        </Defs>
        {base && <Rect x="0" y="0" width="100" height="100" fill={base} />}
        {blobs.map((_, i) => (
          <Rect key={i} x="0" y="0" width="100" height="100" fill={`url(#g${id}${i})`} />
        ))}
      </Svg>
    </View>
  );
}

/**
 * Trama de puntos (halftone) que se desvanece hacia los bordes.
 */
export function DotField({
  color = '#FFFFFF',
  opacity = 0.16,
  gap = 7,
  r = 1,
  cx = '50%',
  cy = '45%',
  spread = '55%',
  style,
}: {
  color?: string;
  opacity?: number;
  gap?: number;
  r?: number;
  cx?: string;
  cy?: string;
  spread?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const id = sid(useId());
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={`p${id}`} x="0" y="0" width={gap} height={gap} patternUnits="userSpaceOnUse">
            <Circle cx={gap / 2} cy={gap / 2} r={r} fill={color} />
          </Pattern>
          <RadialGradient id={`f${id}`} cx={cx} cy={cy} r={spread}>
            <Stop offset="0" stopColor="#fff" stopOpacity="1" />
            <Stop offset="1" stopColor="#fff" stopOpacity="0" />
          </RadialGradient>
          <Mask id={`m${id}`}>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#f${id})`} />
          </Mask>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#p${id})`} opacity={opacity} mask={`url(#m${id})`} />
      </Svg>
    </View>
  );
}

/** Destello de cuatro puntas (marca de cruce de la grilla). */
export function Sparkle({ size = 18, color = '#FFFFFF', opacity = 0.7 }: { size?: number; color?: string; opacity?: number }) {
  const h = size / 2;
  const k = size * 0.09;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} opacity={opacity}>
      <Path
        d={`M${h} 0 C${h + k} ${h - k} ${h + k} ${h - k} ${size} ${h} C${h + k} ${h + k} ${h + k} ${h + k} ${h} ${size} C${h - k} ${h + k} ${h - k} ${h + k} 0 ${h} C${h - k} ${h - k} ${h - k} ${h - k} ${h} 0 Z`}
        fill={color}
      />
    </Svg>
  );
}

/** Líneas finas de grilla con destello en el cruce (estilo editorial). */
export function CrossGrid({
  x = 0.62,
  y = 0.3,
  opacity = 0.14,
  sparkle = true,
}: {
  x?: number;
  y?: number;
  opacity?: number;
  sparkle?: boolean;
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.v, { left: `${x * 100}%`, opacity }]} />
      <View style={[styles.h, { top: `${y * 100}%`, opacity }]} />
      {sparkle && (
        <View style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, marginLeft: -10, marginTop: -10 }}>
          <Sparkle size={20} opacity={0.75} />
        </View>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  v: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: '#fff' },
  h: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: '#fff' },
}));
