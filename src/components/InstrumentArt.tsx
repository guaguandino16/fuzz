import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { categoryMeta } from '../lib/catalog';
import { cutoutFor } from '../lib/cutouts';
import { resolvePhoto } from '../lib/photos';
import { fonts, themed } from '../lib/theme';
import type { Category } from '../lib/types';
import { Aura, CrossGrid, DotField } from './mesh';
import { T, type IconName } from './ui';

type Props = {
  category: Category;
  brand: string;
  photo?: string;
  cutout?: string;
  hue?: number;
  glyphSize?: number;
  style?: StyleProp<ViewStyle>;
  showBrand?: boolean;
  grid?: boolean;
};

/**
 * Portada: si hay foto la muestra; si no, genera una portada de la categoría:
 * mesh gradient difuso, trama de puntos, grilla fina y el glifo del instrumento.
 */
export function InstrumentArt({ category, brand, photo, cutout, hue = 0, glyphSize = 180, style, showBrand = true, grid = true }: Props) {
  const meta = categoryMeta(category);
  if (photo) {
    return (
      // pointerEvents none: en el navegador del teléfono evita el menú de "guardar imagen" y deja pasar el gesto
      <View style={[styles.fill, style]} pointerEvents="none">
        <Image source={resolvePhoto(photo)} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
      </View>
    );
  }
  const [c1, c2, base] = meta.gradient;
  const product = cutoutFor(cutout);
  const ox = 22 + ((hue * 7) % 56);
  const tilt = category === 'bajo' ? '-28deg' : category === 'guitarra' ? '-18deg' : '0deg';
  return (
    <View style={[styles.fill, style, { overflow: 'hidden', backgroundColor: base }]} pointerEvents="none">
      <Aura
        blobs={[
          { color: c2, x: 100 - ox, y: 92, r: 78 },
          { color: c1, x: ox, y: 30, r: 60 },
          { color: '#000000', x: 50, y: 110, r: 60, opacity: 0.55 },
        ]}
      />
      <DotField opacity={0.22} gap={6} r={0.9} cy="42%" spread="48%" />
      {grid && <CrossGrid x={0.68 - (hue % 3) * 0.04} y={0.22} opacity={0.12} />}
      {showBrand && (
        <T
          numberOfLines={1}
          style={{
            position: 'absolute',
            bottom: '14%',
            left: 14,
            right: -40,
            fontFamily: fonts.bodyBold,
            fontSize: glyphSize * 0.5,
            lineHeight: glyphSize * 0.6,
            letterSpacing: -glyphSize * 0.03,
            opacity: 0.1,
          }}
        >
          {brand}
        </T>
      )}
      {product ? (
        // foto de producto recortada, flotando sobre el aura
        <View style={[StyleSheet.absoluteFill, { padding: '9%', paddingBottom: '24%' }]}>
          <Image source={product} style={{ flex: 1 }} contentFit="contain" transition={250} />
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', paddingBottom: '16%' }]}>
          <View style={{ transform: [{ rotate: tilt }] }}>
            <MaterialCommunityIcons
              name={meta.glyph as IconName}
              size={glyphSize}
              color="rgba(255,255,255,0.94)"
              style={{ textShadowColor: 'rgba(0,0,0,0.4)', textShadowRadius: 30, textShadowOffset: { width: 0, height: 14 } }}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  fill: { width: '100%', height: '100%', backgroundColor: '#111' },
}));
