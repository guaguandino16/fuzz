import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { conditionMeta } from '../lib/catalog';
import { ars, arsCompact, pct } from '../lib/format';
import { colors, fonts, radius, spring, themed, veil, ease } from '../lib/theme';
import type { Listing, Valuation } from '../lib/types';
import { InstrumentArt } from './InstrumentArt';
import { useCurrency, useStore } from '../lib/store';
import { haptic, IconButton, PressableScale, Sheet, T, Tag } from './ui';
import { ME } from '../lib/seed';

/* ---------- Tile para grillas ---------- */

export function ListingTile({
  item,
  credit,
  onPress,
  width,
  index = 0,
}: {
  item: Listing;
  credit: number;
  onPress: () => void;
  width: number;
  index?: number;
}) {
  useCurrency();
  const deal = item.price / item.valuation.ars - 1;
  const tradeable = item.mode !== 'venta';
  const affordable = tradeable && item.ownerId !== ME && item.price <= credit;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 45).duration(520).easing(ease.out)}>
      <PressableScale onPress={onPress} scaleTo={0.97} style={{ width }}>
        <View style={[styles.tileArt, { height: width * 1.18 }]}>
          <InstrumentArt category={item.category} brand={item.brand} photo={item.photos[0]} cutout={item.cutout} hue={item.hue} glyphSize={width * 0.52} />
          <View style={styles.tileTags}>
            {affordable && item.status !== 'reservado' && <Tag label="Te alcanza" icon="check-circle" color={colors.ink} bg={colors.accent} />}
            {item.status === 'reservado' && <Tag label="Reservado" icon="clock-outline" color="#F2F0EA" bg="rgba(11,11,10,0.72)" />}
            {!!item.boostRate && item.status === 'activo' && <Tag label="Destacado" icon="arrow-up-bold" color={colors.ink} bg={colors.accent} />}
          </View>
          {deal <= -0.04 && (
            <View style={styles.dealTag}>
              <MaterialCommunityIcons name="fire" size={12} color={colors.ink} />
              <T v="caption" color={colors.ink} style={{ fontFamily: fonts.monoMed }}>
                {pct(deal)}
              </T>
            </View>
          )}
        </View>
        <View style={{ paddingTop: 10, gap: 2 }}>
          <T v="bodyStrong" numberOfLines={1} style={{ letterSpacing: -0.3 }}>
            <T v="bodyStrong" color={colors.textDim}>{item.brand}</T> {item.model}
          </T>
          <T v="caption" color={colors.muted} numberOfLines={1}>
            {item.year} · {conditionMeta(item.condition).label} · {item.city}
          </T>
          <T style={{ fontFamily: fonts.monoMed, fontSize: 15, letterSpacing: -0.7, marginTop: 4 }} color={colors.accentText}>
            {ars(item.price)}
          </T>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/* ---------- Barra de rango de tasación ---------- */

export function ValueRange({ valuation, price, style }: { valuation: Valuation; price?: number; style?: StyleProp<ViewStyle> }) {
  useCurrency();
  const min = valuation.low * 0.85;
  const max = valuation.high * 1.15;
  const pos = (v: number) => Math.max(0, Math.min(1, (v - min) / (max - min)));
  const grow = useSharedValue(0);
  const marker = useSharedValue(0);
  useEffect(() => {
    grow.value = withDelay(150, withTiming(1, { duration: 700 }));
    marker.value = withDelay(500, withSpring(1, spring.bouncy));
  }, [grow, marker]);
  const bandStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  const markerStyle = useAnimatedStyle(() => ({ opacity: marker.value, transform: [{ scale: marker.value }] }));

  const verdict =
    price === undefined
      ? null
      : price < valuation.low
        ? { label: 'Oportunidad', color: colors.accentText, icon: 'fire' as const }
        : price > valuation.high
          ? { label: 'Por encima del mercado', color: colors.pass, icon: 'trending-up' as const }
          : { label: 'Precio justo', color: colors.info, icon: 'check-circle-outline' as const };

  return (
    <View style={[{ gap: 10 }, style]}>
      <View style={styles.rangeTrack}>
        <View style={styles.ticks} pointerEvents="none">
          {Array.from({ length: 41 }).map((_, i) => (
            <View key={i} style={[styles.tick, i % 5 === 0 && { height: 12, opacity: 0.5 }]} />
          ))}
        </View>
        <Animated.View
          style={[
            styles.rangeBand,
            { left: `${pos(valuation.low) * 100}%`, width: `${(pos(valuation.high) - pos(valuation.low)) * 100}%` },
            bandStyle,
          ]}
        />
        <View style={[styles.rangeMid, { left: `${pos(valuation.ars) * 100}%` }]} />
        {price !== undefined && (
          <Animated.View style={[styles.rangeMarker, { left: `${pos(price) * 100}%`, borderColor: verdict!.color }, markerStyle]} />
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="caption" color={colors.muted}>
          {arsCompact(valuation.low)}
        </T>
        <T v="caption" color={colors.text} style={{ fontFamily: fonts.monoMed }}>
          Tasación {arsCompact(valuation.ars)}
        </T>
        <T v="caption" color={colors.muted}>
          {arsCompact(valuation.high)}
        </T>
      </View>
      {verdict && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <MaterialCommunityIcons name={verdict.icon} size={16} color={verdict.color} />
          <T v="small" color={verdict.color} style={{ fontFamily: fonts.bodyMed }}>
            {verdict.label}
          </T>
        </View>
      )}
    </View>
  );
}

/* ---------- Factores de tasación ---------- */

export function FactorList({ valuation, animate = true }: { valuation: Valuation; animate?: boolean }) {
  return (
    <View>
      {valuation.factors.map((f, i) => (
        <Animated.View
          key={f.label}
          entering={animate ? FadeInDown.delay(250 + i * 90).duration(520).easing(ease.out) : undefined}
          style={styles.factor}
        >
          <T v="small" color={colors.textDim} style={{ flex: 1 }}>
            {f.label}
          </T>
          <T v="small" color={f.pct >= 0 ? colors.accentText : colors.pass} style={{ fontFamily: fonts.monoMed }}>
            {pct(f.pct)}
          </T>
        </Animated.View>
      ))}
    </View>
  );
}

/* ---------- Indicador "escribiendo..." ---------- */

export function TypingDots() {
  return (
    <View style={styles.typing}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={i * 160} />
      ))}
    </View>
  );
}

function Dot({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 300 }), withTiming(0, { duration: 300 })), -1));
  }, [v, delay]);
  const a = useAnimatedStyle(() => ({ opacity: 0.35 + v.value * 0.65, transform: [{ translateY: -v.value * 3 }] }));
  return <Animated.View style={[styles.dot, a]} />;
}

/* ---------- Segmented control ---------- */

export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useSharedValue(idx);
  const w = useSharedValue(0);
  useEffect(() => {
    x.value = withSpring(idx, spring.snappy);
  }, [idx, x]);
  const n = options.length;
  const pill = useAnimatedStyle(() => {
    const seg = Math.max(0, (w.value - 8) / n);
    return { width: seg, transform: [{ translateX: 4 + x.value * seg }] };
  });
  return (
    <View style={styles.seg} onLayout={(e) => (w.value = e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.segPill, pill]} />
      {options.map((o) => (
        <PressableScale
          key={o.key}
          onPress={() => onChange(o.key)}
          hapticOnPress="select"
          containerStyle={{ flex: 1 }}
          style={styles.segItem}
          scaleTo={0.95}
        >
          <T v="small" color={o.key === value ? colors.ink : colors.textDim} style={{ fontFamily: fonts.bodyMed }}>
            {o.label}
            {o.count ? ` · ${o.count}` : ''}
          </T>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  tileArt: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card },
  tileTags: { position: 'absolute', top: 10, left: 10, gap: 6 },
  dealTag: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.accent,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  rangeTrack: { height: 22, justifyContent: 'center' },
  ticks: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tick: { width: StyleSheet.hairlineWidth, height: 7, backgroundColor: colors.text, opacity: 0.22 },
  rangeBand: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: colors.accent, opacity: 0.9 },
  rangeMid: { position: 'absolute', width: 2, height: 22, marginLeft: -1, backgroundColor: colors.text, borderRadius: 1 },
  rangeMarker: {
    position: 'absolute',
    width: 18,
    height: 18,
    marginLeft: -9,
    borderRadius: 9,
    borderWidth: 4,
    backgroundColor: colors.ink,
  },
  factor: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    // Línea continua: iOS no dibuja bordes punteados en un solo lado y avisaba en cada fotograma
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: veil(0.16),
  },
  typing: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.cardHi,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    alignSelf: 'flex-start',
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textDim },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 999,
    padding: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.09),
  },
  segPill: { position: 'absolute', top: 4, bottom: 4, left: 0, borderRadius: 999, backgroundColor: colors.accent },
  segItem: { alignItems: 'center', justifyContent: 'center', height: 36 },
}));

/* ---------- Denunciar y bloquear ---------- */

const REPORT_REASONS = ['Parece una estafa', 'Instrumento robado o falso', 'Contenido ofensivo', 'Precio o datos engañosos'];

/** Botón ··· con denunciar publicación y bloquear usuario. Lo exige la guía de contenido de usuarios. */
export function ModerationMenu({
  listingId,
  userId,
  userName,
  bg = 'rgba(0,0,0,0.45)',
  color,
}: {
  listingId?: string;
  userId: string;
  userName: string;
  bg?: string;
  color?: string;
}) {
  const [menu, setMenu] = useState(false);
  const [reasons, setReasons] = useState(false);
  const report = useStore((s) => s.reportListing);
  const block = useStore((s) => s.blockUser);
  const first = userName.split(' ')[0];
  const leave = () => {
    haptic.success();
    if (router.canGoBack()) router.back();
  };
  return (
    <>
      <IconButton icon="dots-horizontal" bg={bg} color={color} onPress={() => setMenu(true)} accessibilityLabel="Más opciones" />
      <Sheet
        visible={menu}
        onClose={() => setMenu(false)}
        title="Opciones"
        options={[
          ...(listingId ? [{ label: 'Denunciar publicación', icon: 'flag-outline' as const, onPress: () => setReasons(true) }] : []),
          {
            label: `Bloquear a ${first}`,
            icon: 'account-cancel-outline' as const,
            tone: colors.pass,
            onPress: () => {
              block(userId);
              leave();
            },
          },
        ]}
      />
      <Sheet
        visible={reasons}
        onClose={() => setReasons(false)}
        title="¿Qué pasa con esta publicación?"
        body="La ocultamos ya mismo y nuestro equipo la revisa en menos de 24 horas."
        options={REPORT_REASONS.map((r) => ({
          label: r,
          onPress: () => {
            if (listingId) report(listingId, r);
            leave();
          },
        }))}
      />
    </>
  );
}
