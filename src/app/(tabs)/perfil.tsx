import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Avatar, Money, Button, PressableScale, Sheet, T, Tag, useCountUp, type IconName } from '../../components/ui';
import { payoutSummary } from '../../lib/payout';
import { useAuth } from '../../lib/auth';
import { SUPPORT_EMAIL } from '../../lib/config';
import { conditionMeta } from '../../lib/catalog';
import { altMoney, ars, timeAgo } from '../../lib/format';
import { ME } from '../../lib/seed';
import { displayName, listingTitle, useCredit, useCurrency, useMyListings, useStore, useUser } from '../../lib/store';
import { colors, ease, fonts, radius, themed, veil } from '../../lib/theme';
import type { Listing } from '../../lib/types';
import { USD_ARS } from '../../lib/valuation';

export default function Profile() {
  const insets = useSafeAreaInsets();
  const me = useUser(ME)!;
  const credit = useCredit();
  const mine = useMyListings();
  const listings = useStore((s) => s.listings);
  useCurrency();
  const session = useAuth((s) => s.session);
  const setOnlyAffordable = useStore((s) => s.setOnlyAffordable);
  const shown = useCountUp(credit.available, 1100, 0);

  const reachable = useMemo(
    () =>
      listings
        .filter((l) => l.ownerId !== ME && l.status === 'activo' && l.mode !== 'venta' && l.price <= credit.available)
        .sort((a, b) => b.price - a.price),
    [listings, credit.available],
  );
  const locked = credit.total - credit.available;
  const tradeable = useMemo(
    () => mine.filter((l) => l.status === 'activo' && l.mode !== 'venta').sort((a, b) => b.valuation.ars - a.valuation.ars),
    [mine],
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 120, gap: 24 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale
            onPress={() => router.push({ pathname: '/user/[id]', params: { id: ME } })}
            hapticOnPress="light"
            accessibilityRole="button"
            accessibilityLabel="Ver mi perfil"
          >
            <Avatar name={session ? displayName(me, session.name) : 'Invitado'} color={me.avatar} size={48} verified={!!session && me.verified} photo={me.photo} />
          </PressableScale>
          <View>
            <T v="h2" style={{ fontFamily: fonts.light, fontSize: 26, letterSpacing: -1 }}>
              Mi <T v="serif" style={{ fontSize: 28 }}>saldo</T>
            </T>
            <T v="caption" color={colors.muted}>
              {session ? `${displayName(me, session.name)} · ★ ${me.rating.toFixed(1)} · ${me.trades} canjes` : 'Sin cuenta · mirando como invitado'}
            </T>
          </View>
        </View>
      </View>

      {/* Tarjeta de saldo */}
      <Animated.View entering={FadeInDown.duration(520).easing(ease.out)} style={{ paddingHorizontal: 20 }}>
        <View style={styles.wallet}>
          {/* degradé lima → verde agua → celeste, como una tarjeta de crédito */}
          <LinearGradient colors={['#D7FF3A', '#9FE3CF', '#BBD8FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="label" color="rgba(11,11,10,0.55)">
              Saldo de canje
            </T>
            <View style={styles.walletBtn}>
              <MaterialCommunityIcons name="swap-horizontal" size={18} color={colors.ink} />
            </View>
          </View>
          <Money value={shown} size={52} weight="semi" color={colors.ink} symbolColor="rgba(11,11,10,0.45)" style={{ marginTop: 10 }} numberOfLines={1} adjustsFontSizeToFit />
          <T v="caption" color="rgba(11,11,10,0.6)" style={{ fontSize: 11.5 }}>
            ≈ {altMoney(credit.available)} · {credit.count} {credit.count === 1 ? 'instrumento' : 'instrumentos'} para canje
          </T>
          {locked > 0 && (
            <View style={styles.lockedRow}>
              <T v="small" color={colors.ink} style={{ flex: 1 }}>
                {ars(locked)} comprometido en ofertas abiertas
              </T>
              <View style={styles.lockedDot}>
                <MaterialCommunityIcons name="lock-outline" size={15} color={colors.accentText} />
              </View>
            </View>
          )}
          <WalletBars items={tradeable} />
        </View>
      </Animated.View>

      <Movements />

      {/* Te alcanza para */}
      <View style={{ gap: 12 }}>
        <View style={styles.sectionHead}>
          <T v="label" color={colors.muted}>
            {reachable.length === 1 ? 'Te alcanza para 1 instrumento' : `Te alcanza para ${reachable.length} instrumentos`}
          </T>
          {reachable.length > 0 && (
            <PressableScale
              onPress={() => {
                setOnlyAffordable(true);
                router.navigate('/descubrir');
              }}
            >
              <T v="small" color={colors.accentText} style={{ fontFamily: fonts.bodySemi }}>
                Ver cuáles
              </T>
            </PressableScale>
          )}
        </View>
        {reachable.length === 0 ? (
          <View style={{ paddingHorizontal: 20 }}>
            <View style={styles.hint}>
              <T v="small" color={colors.textDim} style={{ flex: 1 }}>
                Publica un instrumento para canje y suma saldo al instante.
              </T>
              <Button title="Publicar" size="sm" icon="plus" onPress={() => router.push('/sell')} />
            </View>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>
            {reachable.map((l, i) => (
              <Animated.View key={l.id} entering={FadeInRight.delay(i * 60).duration(520).easing(ease.out)}>
                <PressableScale onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })} style={styles.reach}>
                  <View style={{ height: 110 }}>
                    <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={60} showBrand={false} />
                  </View>
                  <View style={{ padding: 10, gap: 2 }}>
                    <T v="small" numberOfLines={1} style={{ fontFamily: fonts.bodySemi }}>
                      {listingTitle(l)}
                    </T>
                    <T v="caption" color={colors.accentText}>
                      Te quedan {ars(credit.available - l.price)}
                    </T>
                  </View>
                </PressableScale>
              </Animated.View>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Mis instrumentos */}
      <View style={{ gap: 12, paddingHorizontal: 20 }}>
        <View style={[styles.sectionHead, { paddingHorizontal: 0 }]}>
          <T v="label" color={colors.muted}>
            Mis instrumentos · {mine.length}
          </T>
          <PressableScale onPress={() => router.push('/sell')}>
            <T v="small" color={colors.accentText} style={{ fontFamily: fonts.bodySemi }}>
              + Publicar
            </T>
          </PressableScale>
        </View>
        {mine.map((l, i) => (
          <Animated.View key={l.id} entering={FadeInDown.delay(i * 60).duration(520).easing(ease.out)}>
            <PressableScale onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })} scaleTo={0.98}>
              <View style={styles.mineRow}>
                <View style={styles.mineArt}>
                  <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={36} showBrand={false} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <T v="bodyStrong" numberOfLines={1}>
                    {listingTitle(l)}
                  </T>
                  <T v="caption" color={colors.muted}>
                    {l.year} · {conditionMeta(l.condition).label}
                  </T>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Tag
                      label={
                        l.status === 'coleccion' ? 'En colección' : l.status === 'reservado' ? 'Reservado' : l.mode === 'venta' ? 'En venta' : 'Publicado'
                      }
                      color={l.status === 'activo' ? colors.like : colors.textDim}
                      bg={l.status === 'activo' ? 'rgba(215,255,58,0.12)' : colors.cardHi}
                    />
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T v="caption" color={colors.muted}>
                    Tasación
                  </T>
                  <Money value={l.valuation.ars} size={16} />
                </View>
              </View>
            </PressableScale>
          </Animated.View>
        ))}
      </View>

      <Settings />
    </ScrollView>
  );
}

/** Movimientos recientes: compras pagadas y ofertas de canje, lo último primero. */
function Movements() {
  const purchases = useStore((s) => s.purchases);
  const offers = useStore((s) => s.offers);
  const listings = useStore((s) => s.listings);
  const items = useMemo(() => {
    const byId = new Map(listings.map((l) => [l.id, l]));
    const OFFER_TEXT: Record<string, string> = {
      pendiente: 'Oferta enviada',
      aceptada: 'Oferta aceptada',
      rechazada: 'Oferta rechazada',
      contraoferta: 'Te contraofertaron',
      completada: 'Canje completado',
    };
    const rows = [
      ...purchases.map((p) => ({
        key: `p${p.ref}`,
        l: byId.get(p.listingId),
        label: p.status === 'approved' ? 'Compra pagada' : 'Pago pendiente',
        icon: 'shopping-outline' as IconName,
        amount: -p.amount,
        at: p.at,
      })),
      ...offers.map((o) => ({
        key: `o${o.id}`,
        l: byId.get(o.listingId),
        label: `${OFFER_TEXT[o.status] ?? 'Oferta'}${o.kind === 'canje' ? ' · canje' : ''}`,
        icon: (o.kind === 'canje' ? 'swap-horizontal' : 'tag-outline') as IconName,
        amount: -(o.counterCash ?? o.cash),
        at: o.createdAt,
      })),
    ];
    return rows.filter((r) => r.l).sort((a, b) => b.at - a.at).slice(0, 5);
  }, [purchases, offers, listings]);
  if (!items.length) return null;
  return (
    <View style={{ gap: 4, paddingHorizontal: 20 }}>
      <T v="label" color={colors.muted} style={{ marginBottom: 6 }}>
        Movimientos recientes
      </T>
      {items.map((r) => (
        <PressableScale key={r.key} onPress={() => r.l && router.push({ pathname: '/listing/[id]', params: { id: r.l.id } })} scaleTo={0.98} hapticOnPress="select">
          <View style={styles.move}>
            <View style={styles.moveIcon}>
              <MaterialCommunityIcons name={r.icon} size={18} color={colors.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="bodyStrong" numberOfLines={1}>
                {r.l ? listingTitle(r.l) : ''}
              </T>
              <T v="caption" color={colors.muted} numberOfLines={1}>
                {r.label} · {timeAgo(r.at)}
              </T>
            </View>
            {r.amount !== 0 && <Money value={Math.abs(r.amount)} size={15} color={r.amount < 0 ? colors.text : colors.accentText} />}
          </View>
        </PressableScale>
      ))}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wallet: { borderRadius: radius.xl, padding: 20, gap: 4, overflow: 'hidden', backgroundColor: colors.sage },
  move: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 },
  moveIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: veil(0.07) },
  walletBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    backgroundColor: colors.accent,
    paddingLeft: 18,
    paddingRight: 5,
    height: 50,
    borderRadius: 999,
  },
  lockedDot: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 150, marginTop: 16 },
  bar: { flex: 1, borderRadius: 22, paddingHorizontal: 12, paddingTop: 12, overflow: 'hidden' },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  reach: { width: 150, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.08) },
  mineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingRight: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.08),
  },
  group: { borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, overflow: 'hidden' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  seg: { flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: veil(0.06) },
  segItem: { paddingHorizontal: 12, height: 30, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  mineArt: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden' },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
}));

/* ---------- Ajustes y cuenta ---------- */

function Settings() {
  const me = useUser(ME)!;
  const session = useAuth((s) => s.session);
  const signOut = useAuth((s) => s.signOut);
  const reset = useStore((s) => s.reset);
  const currency = useStore((s) => s.currency);
  const setCurrency = useStore((s) => s.setCurrency);
  const blocked = useStore((s) => s.blocked);
  const unblock = useStore((s) => s.unblockUser);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const payout = useStore((s) => s.payout);
  const replayOnboarding = useStore((s) => s.replayOnboarding);
  const themePref = useStore((s) => s.themePref);
  const setThemePref = useStore((s) => s.setThemePref);

  return (
    <View style={{ paddingHorizontal: 20, gap: 10 }}>
      <T v="label" color={colors.muted}>
        Ajustes
      </T>

      <View style={styles.group}>
        <View style={styles.setRow}>
          <MaterialCommunityIcons name="currency-usd" size={20} color={colors.textDim} />
          <T v="body" style={{ flex: 1 }}>
            Ver precios en
          </T>
          <View style={styles.seg}>
            {(['ARS', 'USD'] as const).map((c) => (
              <PressableScale key={c} onPress={() => setCurrency(c)} hapticOnPress="select" scaleTo={0.94}>
                <View style={[styles.segItem, currency === c && { backgroundColor: colors.accent }]}>
                  <T style={{ fontFamily: fonts.monoMed, fontSize: 12 }} color={currency === c ? colors.ink : colors.textDim}>
                    {c === 'ARS' ? '$ ARS' : 'US$'}
                  </T>
                </View>
              </PressableScale>
            ))}
          </View>
        </View>
        <View style={styles.setRow}>
          <MaterialCommunityIcons name="theme-light-dark" size={20} color={colors.textDim} />
          <T v="body" style={{ flex: 1 }}>
            Apariencia
          </T>
          <View style={styles.seg} accessibilityRole="radiogroup">
            {(
              [
                ['system', 'Auto'],
                ['light', 'Claro'],
                ['dark', 'Oscuro'],
              ] as const
            ).map(([k, label]) => (
              <PressableScale
                key={k}
                onPress={() => setThemePref(k)}
                hapticOnPress="select"
                scaleTo={0.94}
                accessibilityRole="radio"
                accessibilityState={{ checked: themePref === k }}
                accessibilityLabel={k === 'system' ? 'Igual que el teléfono' : label}
              >
                <View style={[styles.segItem, themePref === k && { backgroundColor: colors.accent }]}>
                  <T style={{ fontFamily: fonts.bodyMed, fontSize: 12 }} color={themePref === k ? colors.ink : colors.textDim}>
                    {label}
                  </T>
                </View>
              </PressableScale>
            ))}
          </View>
        </View>
        <SetRow icon="account-circle-outline" label="Mi perfil" value={me.handle === '@tu' ? 'Complétalo' : me.handle} onPress={() => router.push({ pathname: '/user/[id]', params: { id: ME } })} />
        <SetRow icon="cash-fast" label="Cobros" value={payoutSummary(payout)} onPress={() => router.push('/payout')} />
        <SetRow icon="play-circle-outline" label="Ver la introducción" onPress={replayOnboarding} />
        <SetRow icon="shield-lock-outline" label="Privacidad y términos" onPress={() => router.push('/legal')} />
        <SetRow icon="image-multiple-outline" label="Créditos de fotos" onPress={() => router.push('/credits')} />
        <SetRow icon="email-outline" label="Ayuda y soporte" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
        {blocked.length > 0 && (
          <SetRow icon="account-cancel-outline" label={`Desbloquear usuarios (${blocked.length})`} onPress={() => blocked.forEach(unblock)} />
        )}
      </View>

      <View style={styles.hint}>
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.muted} />
        <T v="caption" color={colors.muted} style={{ flex: 1 }}>
          Los dólares se calculan con una cotización de referencia de $ {USD_ARS}. Las tasaciones son orientativas.
        </T>
      </View>

      {session ? (
        <View style={styles.group}>
          <SetRow icon="logout" label="Cerrar sesión" onPress={signOut} />
          <SetRow icon="delete-outline" label="Eliminar cuenta" tone={colors.pass} onPress={() => setConfirmDelete(true)} />
        </View>
      ) : (
        <Button title="Entrar con Apple o Google" icon="login" onPress={() => router.push('/login')} />
      )}

      {__DEV__ && <Button title="Reiniciar demo" kind="ghost" size="md" icon="restart" onPress={reset} />}

      <Sheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="¿Eliminar tu cuenta?"
        body="Se borran tu perfil, tus publicaciones, tu saldo de canje, tus conversaciones y tus ofertas. No se puede deshacer."
        options={[
          {
            label: 'Eliminar cuenta para siempre',
            icon: 'delete-forever-outline',
            tone: colors.pass,
            onPress: () => {
              // En producción: DELETE /account en el backend, que además revoca el token de Apple.
              reset();
              signOut();
            },
          },
        ]}
      />
    </View>
  );
}

function SetRow({ icon, label, onPress, tone, value }: { icon: IconName; label: string; onPress: () => void; tone?: string; value?: string }) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.985} hapticOnPress="light">
      <View style={styles.setRow}>
        <MaterialCommunityIcons name={icon} size={20} color={tone ?? colors.textDim} />
        <T v="body" color={tone ?? colors.text} style={{ flex: 1 }}>
          {label}
        </T>
        {value && (
          <T v="small" color={colors.muted} numberOfLines={1} style={{ maxWidth: 160 }}>
            {value}
          </T>
        )}
        <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
      </View>
    </PressableScale>
  );
}

/** Barras de composición del saldo: cuánto aporta cada instrumento. */
function WalletBars({ items }: { items: Listing[] }) {
  if (!items.length) return null;
  const top = items.slice(0, 4);
  const max = Math.max(...top.map((l) => l.valuation.ars));
  return (
    <View style={styles.bars}>
      {top.map((l, i) => (
        <Bar key={l.id} l={l} i={i} k={0.34 + (0.66 * l.valuation.ars) / max} />
      ))}
    </View>
  );
}

function Bar({ l, i, k }: { l: Listing; i: number; k: number }) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withDelay(180 + i * 110, withTiming(k, { duration: 1200, easing: ease.out }));
  }, [k, i, h]);
  const a = useAnimatedStyle(() => ({ height: `${h.value * 100}%` }));
  const lead = i === 0;
  return (
    <Animated.View style={[styles.bar, { backgroundColor: lead ? colors.accent : '#B4BDAE' }, a]}>
      <Money value={l.valuation.ars} compact size={17} color={colors.ink} numberOfLines={1} />
      <T v="small" color="rgba(11,11,10,0.55)" numberOfLines={1} style={{ fontSize: 11 }}>
        {l.model}
      </T>
    </Animated.View>
  );
}
