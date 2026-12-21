import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Aura, DotField } from '../../components/mesh';
import { SlideToConfirm } from '../../components/SlideToConfirm';
import { Button, haptic, IconButton, T } from '../../components/ui';
import { ars } from '../../lib/format';
import { ME } from '../../lib/seed';
import { useCurrency, useStore } from '../../lib/store';
import { colors, ease, fonts, radius, themed, veil, scrim } from '../../lib/theme';
import type { Listing } from '../../lib/types';

const enter = (d: number) => FadeInDown.delay(d).duration(900).easing(ease.out);

export default function Match() {
  useCurrency();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const l = useStore((s) => s.listings.find((x) => x.id === id));
  const convo = useStore((s) => s.conversations.find((c) => c.listingId === id));
  const owner = useStore((s) => s.users.find((u) => u.id === l?.ownerId));
  const myPick = useStore((s) => s.listings.find((x) => x.ownerId === ME && x.mode !== 'venta' && (x.status === 'activo' || x.status === 'coleccion')));

  const intro = useSharedValue(0);
  const progress = useSharedValue(0);
  useEffect(() => {
    intro.value = withDelay(120, withTiming(1, { duration: 1200, easing: ease.out }));
    haptic.success();
  }, [intro]);

  if (!l || !owner) return null;
  const first = owner.name.split(' ')[0];
  const close = () => router.back();
  const diff = myPick ? l.price - myPick.valuation.ars : 0;
  const cardW = Math.min(158, width * 0.4);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 18 }]}>
      <Aura
        blobs={[
          { color: colors.swap, x: 50, y: 48, r: 50, opacity: 0.3 },
          { color: colors.accent, x: 85, y: 8, r: 30, opacity: 0.1 },
        ]}
      />
      <DotField opacity={0.1} gap={7} r={0.9} cy="48%" spread="50%" />

      <View style={styles.top}>
        <IconButton icon="close" onPress={close} accessibilityLabel="Seguir mirando" />
      </View>

      <Animated.View entering={enter(0)} style={{ alignItems: 'center', gap: 8, paddingHorizontal: 8 }}>
        <T v="label" color={colors.swap}>
          Interés mutuo
        </T>
        <T style={styles.title}>¡Hay match!</T>
        <T v="body" color={colors.textDim} style={{ textAlign: 'center', maxWidth: 320 }}>
          {myPick
            ? `A ${first} también le interesa tu ${myPick.brand} ${myPick.model}. Desliza para armar la propuesta.`
            : `A ${first} le interesa canjear. Publica un instrumento para armar la propuesta.`}
        </T>
      </Animated.View>

      <View style={[styles.stage, { height: cardW * 1.5 }]}>
        <MatchCard l={myPick} who="Tuyo" side={-1} intro={intro} progress={progress} w={cardW} />
        <MatchCard l={l} who={`De ${first}`} side={1} intro={intro} progress={progress} w={cardW} />
        <SwapBadge intro={intro} progress={progress} />
      </View>

      {myPick && (
        <Animated.View entering={enter(300)} style={styles.balance}>
          <MaterialCommunityIcons name="scale-balance" size={16} color={colors.textDim} />
          <T v="small" color={colors.textDim}>
            {Math.abs(diff) < l.price * 0.04
              ? 'Canje parejo: no hace falta poner dinero'
              : diff > 0
                ? `Pones ${ars(diff)} de diferencia`
                : `Te dan ${ars(-diff)} de diferencia`}
          </T>
        </Animated.View>
      )}

      <Animated.View entering={enter(420)} style={{ gap: 12, alignSelf: 'stretch' }}>
        {myPick ? (
          <SlideToConfirm
            label="Desliza para proponer canje"
            doneLabel="Armando la propuesta…"
            color={colors.swap}
            icon="swap-horizontal-bold"
            progress={progress}
            onConfirm={() => router.replace({ pathname: '/offer/[id]', params: { id: l.id, kind: 'canje' } })}
          />
        ) : (
          <Button title="Publicar un instrumento" icon="plus" onPress={() => router.replace('/sell')} />
        )}
        {convo && (
          <Button
            title={`Escribirle a ${first}`}
            kind="secondary"
            icon="message-text-outline"
            onPress={() => router.replace({ pathname: '/chat/[id]', params: { id: convo.id } })}
          />
        )}
      </Animated.View>
    </View>
  );
}

/** Las dos tarjetas entran desde los costados y se juntan mientras deslizas. */
function MatchCard({
  l,
  who,
  side,
  intro,
  progress,
  w,
}: {
  l?: Listing;
  who: string;
  side: -1 | 1;
  intro: SharedValue<number>;
  progress: SharedValue<number>;
  w: number;
}) {
  const a = useAnimatedStyle(() => {
    const e = intro.value;
    const p = progress.value;
    return {
      opacity: interpolate(e, [0, 0.35], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateX: side * (w * 0.5 + 6) + side * (1 - e) * 160 - side * p * w * 0.32 },
        { translateY: (1 - e) * 30 },
        { rotate: `${side * (7 - p * 5) * e}deg` },
        { scale: 1 + p * 0.04 },
      ],
    };
  });
  return (
    <Animated.View style={[styles.card, { width: w, height: w * 1.36, zIndex: side === 1 ? 2 : 1 }, a]}>
      {l ? (
        <>
          <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={80} showBrand={false} />
          <View style={styles.cardLabel}>
            <T v="caption" color={colors.muted}>
              {who}
            </T>
            <T v="small" numberOfLines={1} style={{ fontFamily: fonts.bodyMed }}>
              {l.brand} {l.model}
            </T>
            <T v="caption" color={colors.textDim}>
              {ars(l.ownerId === ME ? l.valuation.ars : l.price)}
            </T>
          </View>
        </>
      ) : (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="plus" size={28} color={colors.muted} />
          <T v="small" color={colors.muted}>
            Tu instrumento
          </T>
        </View>
      )}
    </Animated.View>
  );
}

function SwapBadge({ intro, progress }: { intro: SharedValue<number>; progress: SharedValue<number> }) {
  const a = useAnimatedStyle(() => ({
    opacity: interpolate(intro.value, [0.5, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { scale: interpolate(intro.value, [0.5, 1], [0.6, 1], Extrapolation.CLAMP) * (1 + progress.value * 0.18) },
      { rotate: `${progress.value * 180}deg` },
    ],
  }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.15 + progress.value * 0.5, transform: [{ scale: 1 + progress.value * 0.8 }] }));
  return (
    <View style={styles.badgeWrap} pointerEvents="none">
      <Animated.View style={[styles.glow, glow]} />
      <Animated.View style={[styles.badge, a]}>
        <MaterialCommunityIcons name="swap-horizontal-bold" size={28} color={colors.ink} />
      </Animated.View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'space-between' },
  top: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'flex-end' },
  title: { fontFamily: fonts.light, fontSize: 56, lineHeight: 66, letterSpacing: -2.6, color: colors.text, textAlign: 'center' },
  stage: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  card: {
    position: 'absolute',
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: veil(0.16),
    backgroundColor: colors.card,
  },
  cardLabel: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: scrim(0.82), gap: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderStyle: 'dashed', borderWidth: 1, borderColor: colors.lineHi, borderRadius: radius.lg },
  badgeWrap: { position: 'absolute', alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  glow: { position: 'absolute', width: 70, height: 70, borderRadius: 35, backgroundColor: colors.swap },
  badge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.swap,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.bg,
  },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    backgroundColor: veil(0.05),
    borderWidth: 1,
    borderColor: colors.line,
  },
}));
