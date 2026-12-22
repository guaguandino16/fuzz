import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListingTile, Segmented } from '../../components/blocks';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Avatar, Button, PressableScale, T } from '../../components/ui';
import { ars, timeAgo } from '../../lib/format';
import { ME } from '../../lib/seed';
import { useCurrency, listingTitle, useCredit, useStore } from '../../lib/store';
import { colors, fonts, radius, themed, ease } from '../../lib/theme';
import type { Offer } from '../../lib/types';

type Tab = 'chats' | 'favoritos' | 'ofertas';

// themed: los colores se recalculan al cambiar entre claro y oscuro
const STATUS_COLOR = themed<Record<Offer['status'], string>>(() => ({
  pendiente: colors.muted,
  aceptada: colors.like,
  rechazada: colors.pass,
  contraoferta: colors.accentText,
  completada: colors.like,
}));
const STATUS_LABEL: Record<Offer['status'], string> = {
  pendiente: 'Esperando respuesta',
  aceptada: 'Aceptada · coordina la entrega',
  rechazada: 'Rechazada',
  contraoferta: 'Te hicieron una contraoferta',
  completada: 'Completada',
};

export default function Trades() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('chats');
  const conversations = useStore((s) => s.conversations);
  const listings = useStore((s) => s.listings);
  const users = useStore((s) => s.users);
  const decisions = useStore((s) => s.decisions);
  const offers = useStore((s) => s.offers);
  const typing = useStore((s) => s.typing);
  const credit = useCredit();

  const convos = useMemo(() => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt), [conversations]);
  const matches = convos.filter((c) => c.matched);
  const liked = useMemo(
    () => listings.filter((l) => (decisions[l.id] === 'like' || decisions[l.id] === 'swap') && l.ownerId !== ME),
    [listings, decisions],
  );
  const tileW = (width - 20 * 2 - 14) / 2;

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View style={{ paddingHorizontal: 20, gap: 14, paddingBottom: 14 }}>
        <T v="h1">Canjes</T>
        <Segmented
          options={[
            { key: 'chats', label: 'Chats', count: convos.reduce((a, c) => a + c.unread, 0) },
            { key: 'favoritos', label: 'Me gustan', count: liked.length },
            { key: 'ofertas', label: 'Ofertas', count: offers.filter((o) => o.status === 'contraoferta' || o.status === 'aceptada').length },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        {tab === 'chats' && (
          <Animated.View key="chats" entering={FadeIn.duration(220)}>
            {matches.length > 0 && (
              <View style={{ gap: 12, paddingBottom: 18 }}>
                <T v="label" color={colors.muted} style={{ paddingHorizontal: 20 }}>
                  Matches
                </T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }}>
                  {matches.map((c, i) => {
                    const l = listings.find((x) => x.id === c.listingId);
                    if (!l) return null;
                    return (
                      <Animated.View key={c.id} entering={FadeInDown.delay(i * 60).duration(520).easing(ease.out)}>
                        <PressableScale onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })} style={{ alignItems: 'center', gap: 6, width: 76 }}>
                          <View style={styles.matchRing}>
                            <View style={styles.matchArt}>
                              <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={34} showBrand={false} />
                            </View>
                          </View>
                          <T v="caption" numberOfLines={1} color={colors.textDim}>
                            {l.brand}
                          </T>
                        </PressableScale>
                      </Animated.View>
                    );
                  })}
                </ScrollView>
              </View>
            )}
            {convos.length === 0 ? (
              <Empty
                icon="message-text-outline"
                title="Todavía no tienes conversaciones"
                body="Guarda lo que te guste en Descubrir. Cuando el vendedor también se interese en algo tuyo, pueden escribirse aquí."
                cta="Ir a descubrir"
                onPress={() => router.navigate('/descubrir')}
              />
            ) : (
              convos.map((c, i) => {
                const l = listings.find((x) => x.id === c.listingId);
                const u = users.find((x) => x.id === c.withUserId);
                if (!l || !u) return null;
                const last = c.messages[c.messages.length - 1];
                return (
                  <Animated.View key={c.id} entering={FadeInDown.delay(i * 40).duration(520).easing(ease.out)} layout={LinearTransition}>
                    <PressableScale onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.id } })} scaleTo={0.98}>
                      <View style={styles.row}>
                        <View>
                          <Avatar name={u.name} color={u.avatar} size={52} />
                          <View style={styles.miniArt}>
                            <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={14} showBrand={false} />
                          </View>
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <T v="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                              {u.name}
                            </T>
                            <T v="caption" color={colors.muted}>
                              {timeAgo(c.updatedAt)}
                            </T>
                          </View>
                          <T v="caption" color={colors.accentText} numberOfLines={1}>
                            {listingTitle(l)}
                          </T>
                          <T v="small" color={c.unread ? colors.text : colors.muted} numberOfLines={1} style={c.unread ? { fontFamily: fonts.bodySemi } : undefined}>
                            {typing[c.id] ? 'escribiendo…' : last ? `${last.from === ME ? 'Tú: ' : ''}${last.text}` : 'Le interesa tu canje · escríbele'}
                          </T>
                        </View>
                        {c.unread > 0 && (
                          <View style={styles.unread}>
                            <T v="caption" color={colors.ink} style={{ fontFamily: fonts.bodyBold }}>
                              {c.unread}
                            </T>
                          </View>
                        )}
                      </View>
                    </PressableScale>
                  </Animated.View>
                );
              })
            )}
          </Animated.View>
        )}

        {tab === 'favoritos' && (
          <Animated.View key="fav" entering={FadeIn.duration(220)}>
            {liked.length === 0 ? (
              <Empty icon="heart-outline" title="Sin favoritos aún" body="Todo lo que deslices a la derecha queda guardado aquí." cta="Ir a descubrir" onPress={() => router.navigate('/descubrir')} />
            ) : (
              <View style={styles.grid}>
                {liked.map((l, i) => (
                  <ListingTile key={l.id} item={l} index={i} width={tileW} credit={credit.available} onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })} />
                ))}
              </View>
            )}
          </Animated.View>
        )}

        {tab === 'ofertas' && (
          <Animated.View key="ofe" entering={FadeIn.duration(220)} style={{ gap: 12, paddingHorizontal: 20 }}>
            {offers.length === 0 ? (
              <Empty icon="swap-horizontal" title="No hiciste ofertas" body="Desliza hacia arriba una tarjeta para proponer un canje." cta="Ir a descubrir" onPress={() => router.navigate('/descubrir')} />
            ) : (
              offers.map((o, i) => {
                const l = listings.find((x) => x.id === o.listingId);
                if (!l) return null;
                const gives = o.give.map((g) => listings.find((x) => x.id === g)).filter(Boolean);
                return (
                  <Animated.View key={o.id} entering={FadeInDown.delay(i * 50).duration(520).easing(ease.out)}>
                    <PressableScale onPress={() => router.push({ pathname: '/chat/[id]', params: { id: o.convoId } })} scaleTo={0.98}>
                      <View style={styles.offer}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                          <View style={styles.offerArt}>
                            <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={28} showBrand={false} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <T v="bodyStrong" numberOfLines={1}>
                              {listingTitle(l)}
                            </T>
                            <T v="caption" color={colors.muted} numberOfLines={1}>
                              {o.kind === 'compra'
                                ? `Compra por ${ars(o.cash)}`
                                : `${gives.map((g) => g!.brand).join(' + ')}${o.cash > 0 ? ` + ${ars(o.cash)}` : ''}`}
                            </T>
                          </View>
                          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted} />
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLOR[o.status]}1F` }]}>
                          <View style={[styles.statusDot, { backgroundColor: STATUS_COLOR[o.status] }]} />
                          <T v="caption" color={STATUS_COLOR[o.status]} style={{ fontFamily: fonts.bodySemi }}>
                            {STATUS_LABEL[o.status]}
                          </T>
                        </View>
                      </View>
                    </PressableScale>
                  </Animated.View>
                );
              })
            )}
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

function Empty({ icon, title, body, cta, onPress }: { icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; title: string; body: string; cta: string; onPress: () => void }) {
  return (
    <Animated.View entering={FadeIn.delay(100)} style={{ alignItems: 'center', gap: 10, paddingTop: 70, paddingHorizontal: 40 }}>
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name={icon} size={34} color={colors.accentText} />
      </View>
      <T v="h3">{title}</T>
      <T v="small" color={colors.muted} style={{ textAlign: 'center' }}>
        {body}
      </T>
      <Button title={cta} size="md" kind="secondary" onPress={onPress} style={{ marginTop: 8 }} />
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  matchRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: colors.accent },
  matchArt: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  miniArt: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  unread: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: 20, rowGap: 22 },
  offer: { gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  offerArt: { width: 48, height: 48, borderRadius: 12, overflow: 'hidden' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(215,255,58,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
}));
