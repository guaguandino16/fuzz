import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { conditionMeta } from '../lib/catalog';
import { featuredOf, useCredit, useCurrency } from '../lib/store';
import { colors, ease, fonts, themed, veil, scrim } from '../lib/theme';
import type { Listing } from '../lib/types';
import { InstrumentArt } from './InstrumentArt';
import { haptic, Money, PressableScale, T } from './ui';

const open = (l: Listing) => router.push({ pathname: '/listing/[id]', params: { id: l.id } });
const enter = (d: number) => FadeInDown.delay(d).duration(900).easing(ease.out);

/** Catálogo: otra forma de buscar además del mazo. Destacados arriba, oportunidades y todo en grilla. */
export function Catalog({ items, bottomInset, zoneLabel }: { items: Listing[]; bottomInset: number; zoneLabel: string }) {
  useCurrency();
  const featured = featuredOf(items, 5);
  const featuredIds = new Set(featured.map((l) => l.id));
  const deals = items.filter((l) => !featuredIds.has(l.id) && l.price < l.valuation.ars).slice(0, 8);
  // "Todo" es todo: incluye los destacados, así con pocos resultados la grilla no queda vacía.
  const rest = items;

  if (!items.length) {
    return (
      <View style={styles.empty}>
        <T style={styles.emptyTitle}>No hay publicaciones.</T>
        <T style={styles.emptyTitle} color={colors.muted}>
          Prueba otra zona o menos filtros.
        </T>
      </View>
    );
  }

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 14, paddingBottom: bottomInset, gap: 30 }}>
      <Animated.View entering={enter(0)}>
        <FeaturedCarousel items={featured} />
      </Animated.View>

      {deals.length > 0 && (
        <Animated.View entering={enter(120)} style={{ gap: 14 }}>
          <SectionHead title="Oportunidades" note="Piden menos de lo que valen" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
            {deals.map((l) => (
              <DealCard key={l.id} l={l} />
            ))}
          </ScrollView>
        </Animated.View>
      )}

      <Animated.View entering={enter(220)} style={{ gap: 14 }}>
        <SectionHead title="Todo" note={`${rest.length} en ${zoneLabel}`} />
        <Grid items={rest} />
      </Animated.View>
    </ScrollView>
  );
}

function SectionHead({ title, note }: { title: string; note?: string }) {
  return (
    <View style={styles.sectionHead}>
      <T style={styles.sectionTitle}>{title}</T>
      {!!note && (
        <T v="small" color={colors.muted}>
          {note}
        </T>
      )}
    </View>
  );
}

/* ---------- Destacados: carrusel con escala al deslizar ---------- */

function FeaturedCarousel({ items }: { items: Listing[] }) {
  const { width } = useWindowDimensions();
  const cardW = width - 44;
  const step = cardW + 12;
  const x = useSharedValue(0);
  const pg = useSharedValue(0);
  const [page, setPage] = useState(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    x.set(e.contentOffset.x);
    const p = Math.round(e.contentOffset.x / step);
    if (p !== pg.value) {
      pg.set(p);
      scheduleOnRN(setPage, p);
    }
  });
  if (!items.length) return null;
  return (
    <View style={{ gap: 14 }}>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={() => haptic.select()}
        contentContainerStyle={{ paddingHorizontal: 22, gap: 12 }}
      >
        {items.map((l, i) => (
          <FeaturedCard key={l.id} l={l} i={i} total={items.length} x={x} step={step} w={cardW} />
        ))}
      </Animated.ScrollView>
      <View style={styles.dots}>
        {items.map((l, i) => (
          <View key={l.id} style={[styles.dot, i === page && styles.dotOn]} />
        ))}
      </View>
    </View>
  );
}

function FeaturedCard({ l, i, total, x, step, w }: { l: Listing; i: number; total: number; x: SharedValue<number>; step: number; w: number }) {
  const { available } = useCredit();
  const a = useAnimatedStyle(() => {
    const d = (x.value - i * step) / step;
    return {
      transform: [{ scale: interpolate(Math.abs(d), [0, 1], [1, 0.92], Extrapolation.CLAMP) }],
      opacity: interpolate(Math.abs(d), [0, 1], [1, 0.55], Extrapolation.CLAMP),
    };
  });
  // la foto se mueve un poco más lento que la tarjeta: profundidad
  const img = useAnimatedStyle(() => ({ transform: [{ translateX: (x.value - i * step) * 0.18 }, { scale: 1.2 }] }));
  const off = l.valuation.ars > 0 ? Math.round(((l.valuation.ars - l.price) / l.valuation.ars) * 100) : 0;
  const affordable = l.mode !== 'venta' && l.price <= available;
  return (
    <Animated.View style={[{ width: w }, a]}>
      <PressableScale onPress={() => open(l)} scaleTo={0.98} accessibilityLabel={`${l.brand} ${l.model}`} style={styles.hero}>
        <Animated.View style={[StyleSheet.absoluteFill, img]}>
          <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={150} showBrand={false} />
        </Animated.View>
        <LinearGradient
          colors={['rgba(11,11,10,0.5)', 'rgba(11,11,10,0)', scrim(0.4), scrim(0.94)]}
          locations={[0, 0.3, 0.55, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={styles.heroTop} pointerEvents="none">
          <T v="label" color="rgba(242,240,234,0.75)">
            Destacado
          </T>
          <T v="label" color="rgba(242,240,234,0.75)" style={{ fontVariant: ['tabular-nums'] }}>
            {String(i + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </T>
        </View>
        <View style={styles.heroBottom} pointerEvents="none">
          <T style={styles.heroBrand} numberOfLines={1}>
            {l.brand}
          </T>
          <T style={styles.heroModel} numberOfLines={1}>
            {l.model}
          </T>
          <T v="label" color={colors.textDim} style={{ marginTop: 8 }}>
            {l.city} · {l.year} · {conditionMeta(l.condition).label}
          </T>
          <View style={styles.heroRow}>
            <Money value={l.price} size={26} color={colors.text} />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {off > 0 && (
                <View style={[styles.sticker, { backgroundColor: colors.accent }]}>
                  <T style={styles.stickerText} color={colors.ink}>
                    −{off}% de lo que vale
                  </T>
                </View>
              )}
              {affordable && off <= 0 && (
                <View style={[styles.sticker, { backgroundColor: colors.swap }]}>
                  <T style={styles.stickerText} color={colors.ink}>
                    Te alcanza
                  </T>
                </View>
              )}
            </View>
          </View>
          <View style={styles.heroCta}>
            <T v="bodyStrong" style={{ fontFamily: fonts.bodySemi }}>
              Ver publicación
            </T>
          </View>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/* ---------- Oportunidades: fila de cuadrados ---------- */

function DealCard({ l }: { l: Listing }) {
  return (
    <PressableScale onPress={() => open(l)} scaleTo={0.96} accessibilityLabel={`${l.brand} ${l.model}`} style={{ width: 150 }}>
      <View style={styles.square}>
        <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={70} showBrand={false} />
      </View>
      <T style={styles.dealTitle} numberOfLines={2}>
        {l.model}
      </T>
      <T v="small" color={colors.muted} style={{ marginTop: 6, fontVariant: ['tabular-nums'] }}>
        {l.brand} · {l.year}
      </T>
      <Money value={l.price} size={16} color={colors.accentText} style={{ marginTop: 2 }} />
    </PressableScale>
  );
}

/* ---------- Todo: grilla de dos columnas con alturas alternadas ---------- */

const HEIGHTS = [210, 150, 150, 210];

function Grid({ items }: { items: Listing[] }) {
  const cols: Listing[][] = [[], []];
  items.forEach((l, i) => cols[i % 2].push(l));
  return (
    <View style={styles.grid}>
      {cols.map((col, c) => (
        <View key={c} style={{ flex: 1, gap: 18 }}>
          {col.map((l, j) => (
            <GridTile key={l.id} l={l} h={HEIGHTS[(j * 2 + c) % HEIGHTS.length]} />
          ))}
        </View>
      ))}
    </View>
  );
}

function GridTile({ l, h }: { l: Listing; h: number }) {
  return (
    <PressableScale onPress={() => open(l)} scaleTo={0.96} accessibilityLabel={`${l.brand} ${l.model}`}>
      <View style={[styles.tile, { height: h }]}>
        <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={70} showBrand={false} />
        <View style={styles.tilePin} pointerEvents="none">
          <MaterialCommunityIcons name="map-marker" size={11} color={colors.text} />
          <T v="caption" color={colors.text} numberOfLines={1} style={{ maxWidth: 110 }}>
            {l.province}
          </T>
        </View>
      </View>
      <T v="small" color={colors.muted} style={{ marginTop: 10 }} numberOfLines={1}>
        {l.brand}
      </T>
      <T style={styles.tileTitle} numberOfLines={1}>
        {l.model}
      </T>
      <Money value={l.price} size={16} style={{ marginTop: 3 }} />
    </PressableScale>
  );
}

const styles = themed(() => StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 120 },
  emptyTitle: { fontFamily: fonts.displayMed, fontSize: 24, lineHeight: 28, letterSpacing: -0.9, color: colors.text, textAlign: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 22 },
  sectionTitle: { fontFamily: fonts.displayMed, fontSize: 22, lineHeight: 26, letterSpacing: -0.8, color: colors.text },
  hero: { height: 400, borderRadius: 36, overflow: 'hidden', backgroundColor: colors.card },
  heroTop: { position: 'absolute', top: 20, left: 22, right: 22, flexDirection: 'row', justifyContent: 'space-between' },
  heroBottom: { position: 'absolute', left: 22, right: 22, bottom: 20 },
  heroBrand: { fontFamily: fonts.bodyBold, fontSize: 40, lineHeight: 47, letterSpacing: -2, color: colors.text },
  heroModel: { fontFamily: fonts.light, fontSize: 36, lineHeight: 42, letterSpacing: -1.8, color: colors.text },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  heroCta: {
    marginTop: 16,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: veil(0.14),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  sticker: { height: 26, borderRadius: 13, paddingHorizontal: 10, justifyContent: 'center' },
  stickerText: { fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: -0.1 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: veil(0.2) },
  dotOn: { width: 18, backgroundColor: colors.text },
  square: { width: 150, height: 150, borderRadius: 32, overflow: 'hidden', backgroundColor: colors.card },
  dealTitle: { fontFamily: fonts.light, fontSize: 21, lineHeight: 25, letterSpacing: -0.9, color: colors.text, marginTop: 10 },
  grid: { flexDirection: 'row', gap: 12, paddingHorizontal: 16 },
  tile: { borderRadius: 28, overflow: 'hidden', backgroundColor: colors.card },
  tilePin: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(11,11,10,0.55)',
  },
  tileTitle: { fontFamily: fonts.bodyMed, fontSize: 16, lineHeight: 20, letterSpacing: -0.4, color: colors.text },
}));
