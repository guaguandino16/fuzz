import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, memo, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  FadeIn,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { conditionMeta, EXTRAS } from '../lib/catalog';
import { altMoney, ars } from '../lib/format';
import { useCurrency, useUser } from '../lib/store';
import { colors, ease, fonts, getScheme, scrim, spring, themed, veil } from '../lib/theme';
import type { Listing, SwipeDir } from '../lib/types';
import { InstrumentArt } from './InstrumentArt';
import { haptic, Money, T, Tag } from './ui';

export type DeckHandle = { fling: (dir: SwipeDir) => void };

type Props = {
  items: Listing[];
  credit: number;
  onSwipe: (l: Listing, dir: SwipeDir) => void;
  onOpen: (l: Listing) => void;
  /** -1..1 del arrastre horizontal, para que la botonera reaccione */
  dragX?: SharedValue<number>;
  dragY?: SharedValue<number>;
};

const VISIBLE = 3;

export const SwipeDeck = forwardRef<DeckHandle, Props>(function SwipeDeck(
  { items, credit, onSwipe, onOpen, dragX, dragY },
  ref,
) {
  const progress = useSharedValue(0);
  const topRef = useRef<DeckHandle>(null);
  useImperativeHandle(ref, () => ({ fling: (d) => topRef.current?.fling(d) }), []);

  const visible = items.slice(0, VISIBLE);
  return (
    <View style={StyleSheet.absoluteFill}>
      {visible
        .map((item, i) => (
          <SwipeCard
            key={item.id}
            ref={i === 0 ? topRef : undefined}
            item={item}
            index={i}
            progress={progress}
            credit={credit}
            onSwipe={onSwipe}
            onOpen={onOpen}
            dragX={dragX}
            dragY={dragY}
          />
        ))
        .reverse()}
    </View>
  );
});

type CardProps = {
  item: Listing;
  index: number;
  progress: SharedValue<number>;
  credit: number;
  onSwipe: (l: Listing, dir: SwipeDir) => void;
  onOpen: (l: Listing) => void;
  dragX?: SharedValue<number>;
  dragY?: SharedValue<number>;
};

const SwipeCard = memo(
  forwardRef<DeckHandle, CardProps>(function SwipeCard(
    { item, index, progress, credit, onSwipe, onOpen, dragX, dragY },
    ref,
  ) {
    const { width, height } = useWindowDimensions();
    const x = useSharedValue(0);
    const y = useSharedValue(0);
    const slot = useSharedValue(index + 0.6);
    const armed = useSharedValue(0);
    const moved = useSharedValue(0);
    const grip = useSharedValue(1); // 1 si lo tomas de arriba, -1 de abajo: cambia hacia dónde gira
    const nudge = useSharedValue(0);
    const [page, setPage] = useState(0);
    const pressRef = useRef<React.ComponentRef<typeof View>>(null);
    const isTop = index === 0;
    useCurrency();
    const TX = width * 0.28;
    const TY = height * 0.16;

    useEffect(() => {
      slot.value = withSpring(index, spring.soft);
      if (index === 0) progress.value = 0;
    }, [index, slot, progress]);

    const commit = (dir: SwipeDir) => {
      if (dragX) dragX.value = withTiming(0);
      if (dragY) dragY.value = withTiming(0);
      onSwipe(item, dir);
    };

    const flingTo = (dir: SwipeDir, v = 0) => {
      'worklet';
      // Sale en la dirección del gesto; cuanto más rápido el dedo, más rápido se va.
      const speed = Math.min(1, Math.abs(v) / 2400);
      const dur = 300 - speed * 120;
      const out = Easing.out(Easing.cubic);
      if (dir === 'swap') {
        y.value = withTiming(-height * 1.2, { duration: dur, easing: out });
        x.value = withTiming(x.value * 0.6, { duration: dur, easing: out });
      } else {
        const sign = dir === 'like' ? 1 : -1;
        x.value = withTiming(sign * width * 1.4, { duration: dur, easing: out });
        y.value = withTiming(y.value + 30, { duration: dur, easing: out });
      }
      progress.value = withTiming(1, { duration: dur, easing: out }, (done) => {
        if (done) scheduleOnRN(commit, dir);
      });
    };

    useImperativeHandle(ref, () => ({
      fling: (dir) => {
        haptic.medium();
        // pequeño "anticipo" antes de salir volando
        const sign = dir === 'like' ? 1 : dir === 'pass' ? -1 : 0;
        const pre = { duration: 110, easing: Easing.out(Easing.quad) };
        if (dir === 'swap') y.value = withTiming(-24, pre);
        // La salida arranca en el hilo de UI cuando termina el anticipo. flingTo es un worklet:
        // se llama directo (pasarlo a scheduleOnRN cerraba la app).
        x.value = withTiming(sign * 24, pre, (f) => {
          'worklet';
          if (f) flingTo(dir);
        });
      },
    }));

    const pan = usePanGesture({
      enabled: isTop,
      minDistance: 6,
      onBegin: (e) => {
        'worklet';
        moved.value = 0;
        grip.value = e.y < height * 0.32 ? 1 : -1;
      },
      onUpdate: (e) => {
        'worklet';
        if (Math.abs(e.translationX) + Math.abs(e.translationY) > 6) moved.value = 1;
        x.value = e.translationX;
        // hacia abajo no hay acción: se estira con resistencia
        y.value = e.translationY > 0 ? e.translationY * 0.3 : e.translationY;
        const p = Math.min(1, Math.max(Math.abs(e.translationX) / TX, -e.translationY / TY, 0));
        progress.value = p * 0.4;
        if (dragX) dragX.value = Math.max(-1, Math.min(1, e.translationX / TX));
        if (dragY) dragY.value = Math.max(-1, Math.min(0, e.translationY / TY));
        const nowArmed = Math.abs(e.translationX) > TX || -e.translationY > TY ? 1 : 0;
        if (nowArmed !== armed.value) {
          armed.value = nowArmed;
          scheduleOnRN(haptic.select);
        }
      },
      onDeactivate: (e) => {
        'worklet';
        armed.value = 0;
        if (e.translationX > TX || e.velocityX > 900) return flingTo('like', e.velocityX);
        if (e.translationX < -TX || e.velocityX < -900) return flingTo('pass', e.velocityX);
        if (e.translationY < -TY || e.velocityY < -1100) return flingTo('swap', e.velocityY);
        x.value = withSpring(0, spring.soft);
        y.value = withSpring(0, spring.soft);
        progress.value = withSpring(0, spring.soft);
        if (dragX) dragX.value = withTiming(0, { duration: 500, easing: ease.out });
        if (dragY) dragY.value = withTiming(0, { duration: 500, easing: ease.out });
      },
    });

    const cardStyle = useAnimatedStyle(() => {
      const lift = index > 0 ? progress.value * 0.9 : 0;
      const s = Math.max(0, slot.value - lift);
      return {
        transform: [
          { translateX: x.value + nudge.value },
          // las de atrás asoman por arriba, más chicas (mazo apilado)
          { translateY: y.value - s * 34 },
          { rotate: `${(interpolate(x.value, [-width, 0, width], [-12, 0, 12]) * grip.value).toFixed(3)}deg` },
          { scale: 1 - s * 0.07 },
        ],
        opacity: interpolate(s, [1.6, 2.4], [1, 0], Extrapolation.CLAMP),
      };
    });
    const shade = useAnimatedStyle(() => {
      const lift = index > 0 ? progress.value * 0.9 : 0;
      const s = Math.max(0, slot.value - lift);
      return { opacity: interpolate(s, [0, 1, 2], [0, 0.55, 0.78], Extrapolation.CLAMP) };
    });

    const likeStyle = useAnimatedStyle(() => ({
      opacity: interpolate(x.value, [10, TX], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(x.value, [10, TX], [0.6, 1], Extrapolation.CLAMP) }, { rotate: '-14deg' }],
    }));
    const passStyle = useAnimatedStyle(() => ({
      opacity: interpolate(x.value, [-TX, -10], [1, 0], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(x.value, [-TX, -10], [1, 0.6], Extrapolation.CLAMP) }, { rotate: '14deg' }],
    }));
    const swapStyle = useAnimatedStyle(() => ({
      opacity: interpolate(y.value, [-TY, -10], [1, 0], Extrapolation.CLAMP) * interpolate(Math.abs(x.value), [0, TX], [1, 0.2], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(y.value, [-TY, -10], [1, 0.6], Extrapolation.CLAMP) }],
    }));
    const tintStyle = useAnimatedStyle(() => ({
      backgroundColor:
        // toFixed: cerca de 0 el número sale como "4.3e-9" y ese rgba no es un color válido (en Release cierra la app).
        x.value > 0
          ? `rgba(215,255,58,${interpolate(x.value, [0, TX], [0, 0.18], Extrapolation.CLAMP).toFixed(3)})`
          : `rgba(255,90,54,${interpolate(-x.value, [0, TX], [0, 0.2], Extrapolation.CLAMP).toFixed(3)})`,
    }));

    // Tocar los costados pasa entre foto, descripción y tasación; el centro abre la publicación.
    const onZone = (zone: number) => {
      if (zone === 0) return onOpen(item);
      const nextPage = page + zone;
      if (nextPage < 0 || nextPage >= PAGES) {
        haptic.light();
        nudge.value = withSequence(withTiming(zone * 10, { duration: 90 }), withSpring(0, spring.soft));
        return;
      }
      haptic.select();
      setPage(nextPage);
    };

    const owner = useUser(item.ownerId);
    const tradeable = item.mode !== 'venta';
    const affordable = tradeable && item.price <= credit;
    const missing = item.price - credit;

    return (
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.card, cardStyle]} pointerEvents={isTop ? 'auto' : 'none'}>
          <Pressable
            style={StyleSheet.absoluteFill}
            ref={pressRef}
            onPress={(e) => {
              if (moved.value) {
                moved.value = 0;
                return;
              }
              const px = e.nativeEvent.pageX;
              pressRef.current?.measureInWindow((left: number, _top: number, w: number) => onZone(px - left < w * 0.3 ? -1 : px - left > w * 0.7 ? 1 : 0));
            }}
            accessibilityLabel={`${item.brand} ${item.model}, ${ars(item.price)}${item.city ? `, ${item.city}` : ''}`}
            accessibilityHint="Toca los costados para ver descripción y tasación; el centro abre la publicación. Usa las acciones para Me gusta, Paso o Canje."
            accessibilityActions={[
              { name: 'like', label: 'Me gusta' },
              { name: 'pass', label: 'Paso' },
              { name: 'swap', label: 'Proponer canje' },
            ]}
            onAccessibilityAction={(e) => flingTo(e.nativeEvent.actionName as SwipeDir)}
          >
            <InstrumentArt category={item.category} brand={item.brand} photo={item.photos[0]} cutout={item.cutout} hue={item.hue} glyphSize={190} />
            <Animated.View style={[StyleSheet.absoluteFill, tintStyle]} pointerEvents="none" />

            <View style={styles.segments} pointerEvents="none">
              {Array.from({ length: PAGES }).map((_, i) => (
                <View key={i} style={[styles.segment, i === page && styles.segmentOn]} />
              ))}
            </View>
            {page > 0 && <Animated.View entering={FadeIn.duration(300)} style={styles.dim} pointerEvents="none" />}

            <View style={styles.topRow} pointerEvents="none">
              {tradeable && (
                <Tag
                  icon={affordable ? 'check-circle' : 'scale-balance'}
                  label={affordable ? 'Te alcanza' : `Te faltan ${ars(missing)}`}
                  color={affordable ? colors.ink : '#F2F0EA'}
                  bg={affordable ? colors.accent : 'rgba(11,11,10,0.62)'}
                />
              )}
            </View>

            <LinearGradient colors={[scrim(0), scrim(0.82), colors.bg]} locations={[0, 0.5, 1]} style={styles.info} pointerEvents="box-none">
              {page === 0 && (
                <Animated.View key="p0" entering={FadeIn.duration(280)}>
                  <T style={styles.brand} color={colors.textDim}>
                    {item.brand}
                  </T>
                  <T v="h1" numberOfLines={2} style={{ fontFamily: fonts.light, fontSize: 32, lineHeight: 38, letterSpacing: -1.4 }}>
                    {item.model}
                  </T>
                </Animated.View>
              )}
              {page === 1 && (
                <Animated.View key="p1" entering={FadeIn.duration(280)} style={{ gap: 10 }}>
                  <T v="label" color={colors.accentText}>
                    Descripción
                  </T>
                  <T v="body" numberOfLines={6} style={{ fontSize: 17, lineHeight: 24, letterSpacing: -0.2 }}>
                    {item.description || 'El vendedor no agregó descripción.'}
                  </T>
                  {item.extras.length > 0 && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {item.extras.map((x) => (
                        <Tag key={x} label={EXTRAS.find((e) => e.key === x)?.label ?? x} />
                      ))}
                    </View>
                  )}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <MaterialCommunityIcons name="map-marker-outline" size={13} color={colors.textDim} />
                    <T v="small" color={colors.textDim}>
                      {item.city}
                    </T>
                    {owner && (
                      <>
                        <T v="small" color={colors.muted}>·</T>
                        {owner.verified && <MaterialCommunityIcons name="check-decagram" size={13} color={colors.accentText} />}
                        <T v="small" color={colors.textDim}>
                          {owner.name.split(' ')[0]} · {owner.rating.toFixed(1)}★
                        </T>
                      </>
                    )}
                  </View>
                </Animated.View>
              )}
              {page === 2 && (
                <Animated.View key="p2" entering={FadeIn.duration(280)} style={{ gap: 10 }}>
                  <T v="label" color={colors.accentText}>
                    Tasación FUZZ
                  </T>
                  <View style={styles.compare}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T v="caption" color={colors.muted}>Vale aprox.</T>
                      <Money value={item.valuation.ars} size={21} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T v="caption" color={colors.muted}>Pide</T>
                      <Money value={item.price} size={21} color={colors.accentText} />
                    </View>
                  </View>
                  <T v="small" color={colors.textDim}>
                    {verdictText(item)} · rango {ars(item.valuation.low)} a {ars(item.valuation.high)}
                  </T>
                  {owner && (
                    <T v="caption" color={colors.muted}>
                      {owner.name} responde en ~{owner.responseMins} min · {owner.trades} canjes
                    </T>
                  )}
                </Animated.View>
              )}
              <View style={styles.bottomRow}>
                <View style={{ gap: 2 }}>
                  <T v="label" color={colors.muted}>
                    {item.year} · {conditionMeta(item.condition).label} · {item.mode === 'venta' ? 'Venta' : item.mode === 'canje' ? 'Canje' : 'Venta o canje'}
                  </T>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                    <Money value={item.price} size={28} color={colors.accentText} />
                    <T v="caption" color={colors.muted}>
                      ≈ {altMoney(item.price)}
                    </T>
                  </View>
                </View>
                {/* La flecha abre la publicación (antes la tapaban las zonas de toque y pasaba de página) */}
                <Pressable
                  onPress={() => {
                    haptic.select();
                    onOpen(item);
                  }}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`Ver publicación de ${item.brand} ${item.model}`}
                  style={styles.infoBtn}
                >
                  <MaterialCommunityIcons name="arrow-top-right" size={20} color={colors.ink} />
                </Pressable>
              </View>
            </LinearGradient>
          </Pressable>
          <Animated.View style={[StyleSheet.absoluteFill, styles.shade, shade]} pointerEvents="none" />

          <Animated.View style={[styles.stamp, styles.stampLike, likeStyle]} pointerEvents="none">
            <T style={styles.stampText} color={colors.ink}>Me gusta</T>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampPass, passStyle]} pointerEvents="none">
            <T style={styles.stampText} color={colors.ink}>Paso</T>
          </Animated.View>
          <Animated.View style={[styles.stamp, styles.stampSwap, swapStyle]} pointerEvents="none">
            <MaterialCommunityIcons name="swap-horizontal" size={22} color={colors.ink} />
            <T style={styles.stampText} color={colors.ink}>Canje</T>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    );
  }),
);

const PAGES = 3;

function verdictText(l: Listing) {
  if (l.price < l.valuation.low) return 'Oportunidad: pide menos de lo que vale';
  if (l.price > l.valuation.high) return 'Pide más que el mercado';
  return 'Precio justo';
}

const styles = themed(() => StyleSheet.create({
  segments: { position: 'absolute', top: 10, left: 18, right: 18, flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.28)' },
  segmentOn: { backgroundColor: colors.text },
  // Velo detrás de descripción y tasación: oscuro en modo oscuro, claro en modo claro (el texto sigue legible)
  dim: { ...StyleSheet.absoluteFill, backgroundColor: scrim(0.62) },
  shade: { backgroundColor: colors.bg },
  brand: { fontFamily: fonts.bodyMed, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  compare: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: veil(0.06) },
  money: { fontFamily: fonts.monoMed, fontSize: 20, letterSpacing: -1 },
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 34,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.14),
  },
  topRow: { position: 'absolute', top: 24, left: 16, right: 16, flexDirection: 'row', justifyContent: 'flex-end' },
  info: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 70, paddingBottom: 20 },
  bottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 },
  infoBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: getScheme() === 'light' ? colors.accent : colors.cream, // crema sobre crema no se veía
    alignItems: 'center',
    justifyContent: 'center',
  },
  stamp: {
    position: 'absolute',
    top: 64,
    borderRadius: 999,
    paddingHorizontal: 20,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stampLike: { left: 22, backgroundColor: colors.like },
  stampPass: { right: 22, backgroundColor: colors.pass },
  stampSwap: { alignSelf: 'center', top: '36%', backgroundColor: colors.swap },
  stampText: { fontFamily: fonts.bodySemi, fontSize: 20, letterSpacing: -0.3 },
}));
