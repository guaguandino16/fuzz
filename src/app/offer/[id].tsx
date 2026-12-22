import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Segmented } from '../../components/blocks';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Money, Button, Chip, haptic, IconButton, PressableScale, T, useCountUp } from '../../components/ui';
import { SlideToConfirm } from '../../components/SlideToConfirm';
import { conditionMeta } from '../../lib/catalog';
import { ars } from '../../lib/format';
import { ME } from '../../lib/seed';
import { requireAuth } from '../../lib/auth';
import { useCurrency, listingTitle, lockedIds, useListing, useStore, useUser } from '../../lib/store';
import { colors, fonts, radius, spring, themed, ease } from '../../lib/theme';
import type { Listing } from '../../lib/types';
import { roundArs, tradeBalance } from '../../lib/valuation';

const STEP = 50_000;

export default function OfferScreen() {
  useCurrency();
  const params = useLocalSearchParams<{ id: string; kind?: 'canje' | 'compra' }>();
  const l = useListing(params.id);
  const owner = useUser(l?.ownerId ?? '');
  const insets = useSafeAreaInsets();
  const listings = useStore((s) => s.listings);
  const offers = useStore((s) => s.offers);
  const makeOffer = useStore((s) => s.makeOffer);

  const canTrade = l ? l.mode !== 'venta' : false;
  const canBuy = l ? l.mode !== 'canje' : false;
  const [kind, setKind] = useState<'canje' | 'compra'>(
    params.kind === 'compra' && canBuy ? 'compra' : canTrade ? 'canje' : 'compra',
  );

  const locked = useMemo(() => lockedIds({ offers } as never), [offers]);
  const mine = useMemo(
    () =>
      listings.filter(
        (x) => x.ownerId === ME && (x.status === 'activo' || x.status === 'coleccion') && x.mode !== 'venta' && !locked.has(x.id),
      ),
    [listings, locked],
  );

  // Preselección inteligente: el instrumento que más se acerca al valor
  const [give, setGive] = useState<string[]>(() => {
    if (!l) return [];
    const sorted = [...mine].sort((a, b) => Math.abs(a.valuation.ars - l.price) - Math.abs(b.valuation.ars - l.price));
    return sorted[0] ? [sorted[0].id] : [];
  });
  const giveValue = mine.filter((m) => give.includes(m.id)).reduce((a, m) => a + m.valuation.ars, 0);
  const [cash, setCash] = useState(() => (l ? Math.max(0, roundArs(l.price - giveValue)) : 0));
  const [buyPrice, setBuyPrice] = useState(l?.price ?? 0);

  if (!l || !owner) return null;

  const bal = tradeBalance(giveValue, cash, l.price);

  const send = () => {
    haptic.success();
    const o = makeOffer({
      listingId: l.id,
      give: kind === 'canje' ? give : [],
      cash: kind === 'canje' ? cash : buyPrice,
      kind,
    });
    router.dismiss();
    setTimeout(() => router.push({ pathname: '/chat/[id]', params: { id: o.convoId } }), 250);
  };

  return (
    <View style={[styles.screen, { paddingTop: 12 }]}>
      <View style={styles.grabber} />
      <View style={styles.header}>
        <T v="h2">{kind === 'canje' ? 'Proponer canje' : 'Ofertar compra'}</T>
        <IconButton icon="close" size={38} onPress={() => router.back()} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 140, gap: 20 }} showsVerticalScrollIndicator={false}>
        {canTrade && canBuy && (
          <Segmented
            options={[
              { key: 'canje', label: 'Canje' },
              { key: 'compra', label: 'Compra' },
            ]}
            value={kind}
            onChange={setKind}
          />
        )}

        {/* Lo que recibo */}
        <View style={styles.target}>
          <View style={styles.targetArt}>
            <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={52} showBrand={false} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={colors.muted}>
              Recibes de {owner.name.split(' ')[0]}
            </T>
            <T v="bodyStrong" numberOfLines={1}>
              {listingTitle(l)}
            </T>
            <T style={{ fontFamily: fonts.monoMed, fontSize: 16, letterSpacing: -0.8 }} color={colors.accentText}>
              {ars(l.price)}
            </T>
          </View>
        </View>

        {kind === 'canje' ? (
          <>
            <View style={{ gap: 12 }}>
              <T v="label" color={colors.muted}>
                Ofreces de tu colección
              </T>
              {mine.length === 0 ? (
                <View style={styles.emptyBox}>
                  <T v="body" color={colors.textDim}>
                    No tienes instrumentos disponibles para canje.
                  </T>
                  <Button title="Publicar uno" size="sm" icon="plus" onPress={() => router.push('/sell')} />
                </View>
              ) : (
                mine.map((m, i) => (
                  <GiveRow
                    key={m.id}
                    item={m}
                    index={i}
                    selected={give.includes(m.id)}
                    onToggle={() => {
                      const nextGive = give.includes(m.id) ? give.filter((g) => g !== m.id) : [...give, m.id];
                      setGive(nextGive);
                      const nv = mine.filter((x) => nextGive.includes(x.id)).reduce((a, x) => a + x.valuation.ars, 0);
                      setCash(Math.max(0, roundArs(l.price - nv)));
                    }}
                  />
                ))
              )}
            </View>

            <View style={{ gap: 12 }}>
              <T v="label" color={colors.muted}>
                {cash >= 0 ? 'Sumas en efectivo' : 'Te pagan la diferencia'}
              </T>
              <View style={styles.cashRow}>
                <IconButton icon="minus" onPress={() => setCash((c) => c - STEP)} bg={colors.cardHi} />
                <Animated.View layout={LinearTransition.duration(320).easing(ease.out)} style={{ alignItems: 'center', flex: 1 }}>
                  <Money value={Math.abs(cash)} size={30} />
                </Animated.View>
                <IconButton icon="plus" onPress={() => setCash((c) => c + STEP)} bg={colors.cardHi} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Chip label="Sin efectivo" active={cash === 0} onPress={() => setCash(0)} />
                <Chip
                  label="Igualar diferencia"
                  icon="scale-balance"
                  active={cash === roundArs(l.price - giveValue)}
                  onPress={() => setCash(roundArs(l.price - giveValue))}
                />
              </View>
            </View>

            <BalanceMeter ratio={bal.ratio} giveValue={giveValue} cash={cash} target={l.price} />
          </>
        ) : (
          <View style={{ gap: 14 }}>
            <T v="label" color={colors.muted}>
              Tu oferta
            </T>
            <View style={styles.cashRow}>
              <IconButton icon="minus" onPress={() => setBuyPrice((c) => Math.max(STEP, c - STEP))} bg={colors.cardHi} />
              <View style={{ alignItems: 'center', flex: 1 }}>
                <Money value={buyPrice} size={32} color={colors.accentText} />
              </View>
              <IconButton icon="plus" onPress={() => setBuyPrice((c) => c + STEP)} bg={colors.cardHi} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              {[0, -0.05, -0.1].map((d) => {
                const v = roundArs(l.price * (1 + d));
                return <Chip key={d} label={d === 0 ? 'Precio pedido' : `${Math.round(d * 100)}%`} active={buyPrice === v} onPress={() => setBuyPrice(v)} />;
              })}
            </View>
            <BalanceMeter ratio={buyPrice / l.price} giveValue={0} cash={buyPrice} target={l.price} />
            <View style={styles.protect}>
              <MaterialCommunityIcons name="shield-check-outline" size={22} color={colors.like} />
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong">Pago a coordinar</T>
                <T v="caption" color={colors.textDim}>
                  Si te aceptan, arreglan pago y entrega por el chat. Prueba el instrumento antes de pagar.
                </T>
              </View>
            </View>
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <SlideToConfirm
          label={kind === 'canje' ? 'Desliza para proponer el canje' : 'Desliza para enviar la oferta'}
          doneLabel={kind === 'canje' ? 'Propuesta enviada' : 'Oferta enviada'}
          icon={kind === 'canje' ? 'swap-horizontal-bold' : 'send'}
          color={kind === 'canje' ? colors.swap : colors.accent}
          disabled={kind === 'canje' ? give.length === 0 && cash <= 0 : buyPrice <= 0}
          onConfirm={() => requireAuth(send, 'para mandar tu propuesta')}
        />
      </View>
    </View>
  );
}

function GiveRow({ item, selected, onToggle, index }: { item: Listing; selected: boolean; onToggle: () => void; index: number }) {
  useCurrency();
  const s = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    s.value = withSpring(selected ? 1 : 0, spring.snappy);
  }, [selected, s]);
  const { line, swap, card } = colors; // valores, no el objeto del tema, dentro del worklet
  const a = useAnimatedStyle(() => ({
    borderColor: interpolateColor(s.value, [0, 1], [line, swap]),
    backgroundColor: interpolateColor(s.value, [0, 1], [card, 'rgba(196,162,255,0.10)']),
  }));
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).duration(520).easing(ease.out)}>
      <PressableScale onPress={onToggle} hapticOnPress="select" scaleTo={0.98}>
        <Animated.View style={[styles.giveRow, a]}>
          <View style={styles.giveArt}>
            <InstrumentArt category={item.category} brand={item.brand} photo={item.photos[0]} cutout={item.cutout} hue={item.hue} glyphSize={34} showBrand={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="bodyStrong" numberOfLines={1}>
              {listingTitle(item)}
            </T>
            <T v="caption" color={colors.muted}>
              {item.year} · {conditionMeta(item.condition).label}
            </T>
          </View>
          <T style={{ fontFamily: fonts.displayMed, fontSize: 15 }}>{ars(item.valuation.ars)}</T>
          <View style={[styles.check, selected && { backgroundColor: colors.swap, borderColor: colors.swap }]}>
            {selected && (
              <Animated.View entering={FadeIn.duration(360)}>
                <MaterialCommunityIcons name="check-bold" size={14} color="#fff" />
              </Animated.View>
            )}
          </View>
        </Animated.View>
      </PressableScale>
    </Animated.View>
  );
}

function BalanceMeter({ ratio, giveValue, cash, target }: { ratio: number; giveValue: number; cash: number; target: number }) {
  useCurrency();
  const r = useSharedValue(ratio);
  useEffect(() => {
    r.value = withSpring(ratio, spring.soft);
  }, [ratio, r]);
  const { pass, accent, like } = colors;
  const fill = useAnimatedStyle(() => ({
    width: `${Math.min(1.25, Math.max(0, r.value)) * 80}%`,
    backgroundColor: interpolateColor(r.value, [0.6, 0.8, 0.97, 1.15], [pass, accent, like, like]),
  }));
  const offered = useCountUp(giveValue + cash, 500);
  const verdict =
    ratio >= 0.97
      ? { t: 'Muy probable que acepten', c: colors.like, i: 'emoticon-happy-outline' as const }
      : ratio >= 0.78
        ? { t: 'Puede haber contraoferta', c: colors.accentText, i: 'emoticon-neutral-outline' as const }
        : { t: 'Difícil que acepten', c: colors.pass, i: 'emoticon-sad-outline' as const };
  return (
    <View style={styles.meter}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View>
          <T v="caption" color={colors.muted}>
            Ofreces en total
          </T>
          <Money value={offered} size={20} />
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="caption" color={colors.muted}>
            Valor pedido
          </T>
          <T style={{ fontFamily: fonts.monoMed, fontSize: 18, letterSpacing: -1 }} color={colors.textDim}>
            {ars(target)}
          </T>
        </View>
      </View>
      <View style={styles.meterTrack}>
        <Animated.View style={[styles.meterFill, fill]} />
        <View style={styles.meterGoal} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <MaterialCommunityIcons name={verdict.i} size={18} color={verdict.c} />
        <T v="small" color={verdict.c} style={{ fontFamily: fonts.bodySemi }}>
          {verdict.t}
        </T>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgElevated },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.lineHi, marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 6 },
  target: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  targetArt: { width: 76, height: 76, borderRadius: radius.md, overflow: 'hidden' },
  giveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingRight: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  giveArt: { width: 52, height: 52, borderRadius: 12, overflow: 'hidden' },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.lineHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  meter: { gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  meterTrack: { height: 12, borderRadius: 6, backgroundColor: colors.line, overflow: 'hidden', justifyContent: 'center' },
  meterFill: { height: 12, borderRadius: 6 },
  meterGoal: { position: 'absolute', left: '80%', width: 2, height: 12, backgroundColor: colors.text },
  emptyBox: { gap: 12, padding: 16, borderRadius: radius.lg, backgroundColor: colors.card, alignItems: 'flex-start' },
  protect: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(215,255,58,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(215,255,58,0.2)',
  },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bgElevated },
}));
