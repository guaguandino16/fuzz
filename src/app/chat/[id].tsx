import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInUp, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModerationMenu, TypingDots } from '../../components/blocks';
import { PayoutCard } from '../../components/PayoutCard';
import { Confetti } from '../../components/fx';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Avatar, Button, haptic, IconButton, PressableScale, T } from '../../components/ui';
import { SlideToConfirm } from '../../components/SlideToConfirm';
import { ars, clock } from '../../lib/format';
import { ME } from '../../lib/seed';
import { requireAuth } from '../../lib/auth';
import { useCurrency, listingTitle, useStore } from '../../lib/store';
import { colors, fonts, radius, themed, veil, ease } from '../../lib/theme';
import type { Message, Offer } from '../../lib/types';

export default function Chat() {
  useCurrency();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const convo = useStore((s) => s.conversations.find((c) => c.id === id));
  const listing = useStore((s) => s.listings.find((l) => l.id === convo?.listingId));
  const other = useStore((s) => s.users.find((u) => u.id === convo?.withUserId));
  const typing = useStore((s) => !!s.typing[id]);
  const offers = useStore((s) => s.offers);
  const sendMessage = useStore((s) => s.sendMessage);
  const sendPayout = useStore((s) => s.sendPayout);
  const hasPayout = useStore((s) => !!s.payout);
  const markRead = useStore((s) => s.markRead);
  const [text, setText] = useState('');
  const [celebrate, setCelebrate] = useState(0);
  const listRef = useRef<FlatList<Message>>(null);

  const count = convo?.messages.length ?? 0;
  useEffect(() => {
    if (convo?.unread) markRead(convo.id);
  }, [convo?.unread, convo?.id, markRead]);
  useEffect(() => {
    const t = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [count, typing]);

  if (!convo || !listing || !other) {
    return (
      <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <T v="h3">Esta conversación ya no está disponible</T>
      </View>
    );
  }

  const send = () => {
    if (!text.trim()) return;
    haptic.light();
    sendMessage(convo.id, text);
    setText('');
  };

  const quick = ['¿Sigue disponible?', '¿Haces envíos?', '¿Lo puedo probar?', '¿Aceptas canje?'];

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="chevron-left" onPress={() => router.back()} bg="transparent" />
        <PressableScale
          onPress={() => router.push({ pathname: '/user/[id]', params: { id: other.id } })}
          scaleTo={0.98}
          containerStyle={{ flex: 1 }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
          accessibilityRole="button"
          accessibilityLabel={`Ver el perfil de ${other.name}`}
        >
          <Avatar name={other.name} color={other.avatar} size={38} verified={other.verified} photo={other.photo} />
          <View style={{ flex: 1 }}>
            <T v="bodyStrong" numberOfLines={1}>
              {other.name}
            </T>
            <T v="caption" color={typing ? colors.like : colors.muted}>
              {typing ? 'escribiendo…' : `★ ${other.rating.toFixed(1)} · ${other.city}`}
            </T>
          </View>
        </PressableScale>
        <ModerationMenu listingId={listing.ownerId === other.id ? listing.id : undefined} userId={other.id} userName={other.name} bg="transparent" />
      </View>
      <PressableScale onPress={() => router.push({ pathname: '/listing/[id]', params: { id: listing.id } })} scaleTo={0.98}>
        <View style={styles.listingBar}>
          <View style={styles.listingArt}>
            <InstrumentArt category={listing.category} brand={listing.brand} photo={listing.photos[0]} cutout={listing.cutout} hue={listing.hue} glyphSize={26} showBrand={false} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="small" numberOfLines={1}>
              {listingTitle(listing)}
            </T>
            <T v="caption" color={colors.accentText}>
              {ars(listing.price)}
              {listing.status === 'reservado' ? ' · Reservado para ti' : ''}
            </T>
          </View>
          {listing.ownerId !== ME && listing.status === 'activo' && listing.mode !== 'venta' && (
            <Button
              title="Ofertar"
              size="sm"
              kind="swap"
              icon="swap-horizontal"
              onPress={() => router.push({ pathname: '/offer/[id]', params: { id: listing.id } })}
            />
          )}
        </View>
      </PressableScale>

      <FlatList
        ref={listRef}
        data={convo.messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          <Animated.View entering={FadeIn.delay(200)} style={{ alignItems: 'center', gap: 8, paddingTop: 60 }}>
            <MaterialCommunityIcons name="message-text-outline" size={34} color={colors.muted} />
            <T v="body" color={colors.muted} style={{ textAlign: 'center', maxWidth: 280 }}>
              Escríbele a {other.name.split(' ')[0]}: pregunta por el estado, envíos o si se puede probar.
            </T>
          </Animated.View>
        }
        ListFooterComponent={typing ? <Animated.View entering={FadeInUp}><TypingDots /></Animated.View> : undefined}
        renderItem={({ item }) => (
          <Bubble
            m={item}
            offer={item.offerId ? offers.find((o) => o.id === item.offerId) : undefined}
            onCelebrate={() => setCelebrate((c) => c + 1)}
          />
        )}
      />

      {convo.messages.length < 2 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
          {quick.map((q) => (
            <PressableScale key={q} onPress={() => requireAuth(() => sendMessage(convo.id, q), 'para chatear')} hapticOnPress="select">
              <View style={styles.quick}>
                <T v="small" color={colors.textDim}>
                  {q}
                </T>
              </View>
            </PressableScale>
          ))}
        </View>
      )}

      <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
        <PressableScale
          onPress={() =>
            requireAuth(() => {
              if (!hasPayout) return router.push('/payout');
              sendPayout(convo.id);
            }, 'para mandar tus datos de cobro')
          }
          scaleTo={0.85}
          accessibilityRole="button"
          accessibilityLabel="Mandar mis datos de cobro"
        >
          <View style={styles.payBtn}>
            <MaterialCommunityIcons name="cash-fast" size={20} color={colors.textDim} />
          </View>
        </PressableScale>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Escribe un mensaje…"
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          style={styles.input}
          onSubmitEditing={send}
          returnKeyType="send"
        />
        <PressableScale onPress={() => requireAuth(send, 'para chatear')} disabled={!text.trim()} scaleTo={0.85} accessibilityRole="button" accessibilityLabel="Enviar mensaje" hitSlop={6}>
          <View style={[styles.sendBtn, !text.trim() && { backgroundColor: colors.cardHi }]}>
            <MaterialCommunityIcons name="send" size={20} color={text.trim() ? colors.ink : colors.muted} />
          </View>
        </PressableScale>
      </View>
      {celebrate > 0 && <Confetti key={celebrate} origin={0.45} />}
    </KeyboardAvoidingView>
  );
}

function Bubble({ m, offer, onCelebrate }: { m: Message; offer?: Offer; onCelebrate: () => void }) {
  const mine = m.from === ME;
  if (m.kind === 'system') {
    return (
      <Animated.View entering={FadeIn.duration(360)} style={styles.system}>
        <MaterialCommunityIcons name="lightning-bolt" size={14} color={colors.accentText} />
        <T v="small" color={colors.accentText} style={{ flexShrink: 1, textAlign: 'center' }}>
          {m.text}
        </T>
      </Animated.View>
    );
  }
  if (m.kind === 'offer' && offer) return <OfferCard m={m} offer={offer} onCelebrate={onCelebrate} />;
  if (m.kind === 'payout' && m.payout) {
    return (
      <Animated.View entering={FadeInUp.duration(500)} layout={LinearTransition}>
        <PayoutCard payout={m.payout} mine={mine} />
      </Animated.View>
    );
  }
  return (
    <Animated.View
      entering={FadeInUp.duration(520).easing(ease.out)}
      layout={LinearTransition}
      style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}
    >
      <T v="body" color={mine ? colors.ink : colors.text}>
        {m.text}
      </T>
      <T v="caption" color={mine ? 'rgba(26,18,6,0.55)' : colors.muted} style={{ alignSelf: 'flex-end', fontSize: 10 }}>
        {clock(m.at)}
      </T>
    </Animated.View>
  );
}

type StatusMeta = { label: string; color: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] };
// themed: los colores se recalculan al cambiar entre claro y oscuro
const STATUS = themed<Record<Offer['status'], StatusMeta>>(() => ({
  pendiente: { label: 'Esperando respuesta', color: colors.muted, icon: 'clock-outline' },
  aceptada: { label: 'Aceptada', color: colors.like, icon: 'check-circle' },
  rechazada: { label: 'Rechazada', color: colors.pass, icon: 'close-circle' },
  contraoferta: { label: 'Contraoferta', color: colors.accentText, icon: 'swap-horizontal' },
  completada: { label: 'Completada', color: colors.like, icon: 'handshake' },
}));

function OfferCard({ m, offer, onCelebrate }: { m: Message; offer: Offer; onCelebrate: () => void }) {
  useCurrency();
  const respondCounter = useStore((s) => s.respondCounter);
  const completeOffer = useStore((s) => s.completeOffer);
  const st = STATUS[offer.status];
  return (
    <Animated.View entering={FadeInUp.duration(520).easing(ease.out)} layout={LinearTransition} style={styles.offerCard}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MaterialCommunityIcons name={offer.kind === 'canje' ? 'swap-horizontal-bold' : 'cash'} size={18} color={colors.swap} />
        <T v="label" color={colors.swap}>
          {offer.kind === 'canje' ? 'Propuesta de canje' : 'Oferta de compra'}
        </T>
      </View>
      <T v="bodyStrong">{m.text}</T>
      {offer.counterCash !== undefined && offer.status !== 'contraoferta' && offer.status !== 'rechazada' && (
        <T v="small" color={colors.textDim}>
          Precio acordado: {ars(offer.counterCash)}
        </T>
      )}
      <Animated.View key={offer.status} entering={FadeIn.duration(360)} style={[styles.status, { borderColor: st.color }]}>
        <MaterialCommunityIcons name={st.icon} size={14} color={st.color} />
        <T v="caption" color={st.color} style={{ fontFamily: fonts.bodySemi }}>
          {st.label}
          {offer.status === 'contraoferta' && offer.counterCash !== undefined ? ` · ${ars(offer.counterCash)}` : ''}
        </T>
      </Animated.View>
      {offer.status === 'contraoferta' && (
        <View style={{ gap: 6 }}>
          <SlideToConfirm
            size="sm"
            label="Desliza para aceptar"
            doneLabel="Aceptada"
            icon="check-bold"
            color={colors.like}
            onConfirm={() => respondCounter(offer.id, true)}
          />
          <Button title="Rechazar" kind="ghost" size="sm" onPress={() => respondCounter(offer.id, false)} />
        </View>
      )}
      {offer.status === 'aceptada' && (
        <SlideToConfirm
          size="sm"
          label="Desliza si ya lo recibiste"
          doneLabel="¡Trato cerrado!"
          icon="handshake"
          color={colors.like}
          onConfirm={() => {
            completeOffer(offer.id);
            onCelebrate();
          }}
        />
      )}
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
  listingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 12,
    padding: 8,
    paddingRight: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  listingArt: { width: 44, height: 44, borderRadius: 10, overflow: 'hidden' },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, gap: 2 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: colors.accent, borderBottomRightRadius: 6 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: colors.cardHi, borderBottomLeftRadius: 6 },
  system: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(215,255,58,0.1)',
    marginVertical: 8,
    maxWidth: '92%',
  },
  offerCard: {
    alignSelf: 'flex-end',
    width: '86%',
    gap: 10,
    padding: 14,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: 'rgba(196,162,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(196,162,255,0.35)',
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  payBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: veil(0.06),
    borderWidth: 1,
    borderColor: colors.line,
  },
  quick: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.card,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 18,
    backgroundColor: colors.card,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
