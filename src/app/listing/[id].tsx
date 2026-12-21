import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FactorList, ModerationMenu, ValueRange } from '../../components/blocks';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Money, Avatar, Button, Card, haptic, IconButton, PressableScale, T, Tag } from '../../components/ui';
import { categoryMeta, conditionMeta, EXTRAS } from '../../lib/catalog';
import { ars, timeAgo } from '../../lib/format';
import { ME } from '../../lib/seed';
import { useCurrency, listingTitle, useCredit, useListing, useStore, useUser } from '../../lib/store';
import { DEFAULT_SHIPPING, NetPayout, quoteForListing } from '../../components/sell';
import { colors, fonts, radius, themed, veil, scrim, ease } from '../../lib/theme';

// Íconos sobre la foto: siempre claros, en modo claro y oscuro
const ON_PHOTO = '#F2F0EA';

export default function ListingDetail() {
  useCurrency();
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = useListing(id);
  const owner = useUser(l?.ownerId ?? '');
  const credit = useCredit();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const decision = useStore((s) => (l ? s.decisions[l.id] : undefined));
  const swipe = useStore((s) => s.swipe);
  const ensureConversation = useStore((s) => s.ensureConversation);
  const removeListing = useStore((s) => s.removeListing);
  const updateListing = useStore((s) => s.updateListing);
  const scrollY = useSharedValue(0);
  const HERO = width * 1.05;

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const heroStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [-200, 0, HERO], [-100, 0, HERO * 0.45], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [-200, 0], [1.35, 1], Extrapolation.CLAMP) },
    ],
  }));
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [HERO * 0.6, HERO * 0.85], [0, 1], Extrapolation.CLAMP),
  }));

  if (!l || !owner) {
    return (
      <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
        <T v="h2">Esta publicación ya no existe</T>
        <Button title="Volver" kind="secondary" size="md" onPress={() => router.back()} />
      </View>
    );
  }

  const mine = l.ownerId === ME;
  const tradeable = l.mode !== 'venta';
  const sellable = l.mode !== 'canje';
  const affordable = tradeable && l.price <= credit.available;
  const meta = categoryMeta(l.category);
  const available = l.status === 'activo';

  const openChat = () => {
    const cid = ensureConversation(l.id);
    router.push({ pathname: '/chat/[id]', params: { id: cid } });
  };

  return (
    <View style={styles.screen}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}>
        <Animated.View style={[{ height: HERO }, heroStyle]}>
          <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={width * 0.5} />
          <LinearGradient colors={[scrim(0), colors.bg]} style={[StyleSheet.absoluteFill, { top: '60%' }]} />
        </Animated.View>

        <View style={styles.body}>
          <Animated.View entering={FadeInDown.duration(520).easing(ease.out)} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Tag label={meta.label} icon={meta.glyph as never} />
              <Tag label={conditionMeta(l.condition).label} icon="star-four-points-outline" />
              {l.status === 'reservado' && <Tag label="Reservado" color={colors.ink} bg={colors.accent} />}
              {l.status === 'coleccion' && <Tag label="En tu colección" color={colors.ink} bg={colors.accent} />}
              {!!l.boostRate && <Tag label="Destacado" icon="arrow-up-bold" color={colors.ink} bg={colors.accent} />}
              {l.shipping?.ships && <Tag label={l.shipping.shippingPaidBy === 'seller' ? 'Envío gratis' : 'Hace envíos'} icon="truck-fast-outline" />}
            </View>
            <View>
              <T color={colors.textDim} style={{ fontFamily: fonts.bodyMed, fontSize: 19, lineHeight: 24, letterSpacing: -0.3 }}>
                {l.brand}
              </T>
              <T v="hero" style={{ fontSize: 38, lineHeight: 45, letterSpacing: -1.6 }}>
                {l.model}
              </T>
              {!!l.title && l.title !== `${l.brand} ${l.model}` && (
                <T v="small" color={colors.muted} style={{ marginTop: 4 }}>
                  {l.title}
                </T>
              )}
            </View>
            <View style={{ gap: 10 }}>
              <View>
                <T v="label" color={colors.muted}>
                  {l.mode === 'canje' ? 'Valor para canje' : 'Precio'}
                </T>
                <Money value={l.price} size={34} color={colors.accentText} />
              </View>
              {!mine && tradeable && (
                <Tag
                  icon={affordable ? 'check-circle' : 'scale-balance'}
                  label={affordable ? 'Te alcanza con tu saldo de canje' : `Te faltan ${ars(l.price - credit.available)}`}
                  color={affordable ? colors.ink : colors.textDim}
                  bg={affordable ? colors.like : colors.cardHi}
                />
              )}
            </View>
          </Animated.View>

          {mine && sellable && available && (
            <Animated.View entering={FadeInDown.delay(40).duration(520).easing(ease.out)}>
              <NetPayout quote={quoteForListing(l.price, l.category, l.shipping ?? DEFAULT_SHIPPING, l.boostRate ?? 0)} compact />
            </Animated.View>
          )}

          {/* Tasación */}
          <Animated.View entering={FadeInDown.delay(80).duration(520).easing(ease.out)}>
            <Card style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.aiBadge}>
                  <MaterialCommunityIcons name="creation" size={18} color={colors.ink} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="h3">Tasación FUZZ</T>
                  <T v="caption" color={colors.muted}>
                    {l.valuation.reference} · confianza {Math.round(l.valuation.confidence * 100)}%
                  </T>
                </View>
              </View>
              <ValueRange valuation={l.valuation} price={l.price} />
              <FactorList valuation={l.valuation} />
            </Card>
          </Animated.View>

          {/* Vendedor */}
          <Animated.View entering={FadeInDown.delay(140).duration(520).easing(ease.out)}>
            <PressableScale
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: l.ownerId } })}
              scaleTo={0.98}
              hapticOnPress="light"
              accessibilityRole="button"
              accessibilityLabel={mine ? 'Ver tu perfil' : `Ver el perfil de ${owner.name}`}
            >
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={owner.name} color={owner.avatar} size={48} verified={owner.verified} />
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong">{mine ? 'Publicado por ti' : owner.name}</T>
                <T v="caption" color={colors.muted}>
                  ★ {owner.rating.toFixed(1)} · {owner.trades} canjes · responde en ~{owner.responseMins} min
                </T>
                <T v="caption" color={colors.muted}>
                  <MaterialCommunityIcons name="map-marker-outline" size={11} /> {l.city} · publicado {timeAgo(l.createdAt)}
                </T>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
            </Card>
            </PressableScale>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(200).duration(520).easing(ease.out)} style={{ gap: 10 }}>
            <T v="label" color={colors.muted}>
              Descripción
            </T>
            <T v="body" color={colors.textDim}>
              {l.description || 'Sin descripción.'}
            </T>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(240).duration(520).easing(ease.out)} style={styles.specs}>
            <Spec label="Marca" value={l.brand} />
            <Spec label="Modelo" value={l.model} />
            <Spec label="Año" value={String(l.year)} />
            {!!l.finish && <Spec label="Acabado" value={l.finish} />}
            <Spec label="Estado" value={conditionMeta(l.condition).label} />
            <Spec label="Modalidad" value={l.mode === 'ambos' ? 'Venta o canje' : l.mode === 'canje' ? 'Solo canje' : 'Solo venta'} />
            <Spec label="Ubicación" value={l.city} />
          </Animated.View>

          {!!l.defects?.length && (
            <View style={{ gap: 10 }}>
              <T v="label" color={colors.muted}>
                Detalles de estado
              </T>
              {l.defects.map((d) => (
                <View key={d.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.severity === 'importante' ? colors.pass : d.severity === 'moderado' ? '#E8A23A' : colors.info }} />
                  <T v="small" color={colors.textDim} style={{ flex: 1 }}>
                    {d.label}
                  </T>
                </View>
              ))}
            </View>
          )}

          {l.extras.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {l.extras.map((e) => (
                <Tag key={e} label={EXTRAS.find((x) => x.key === e)?.label ?? e} icon="plus-circle-outline" />
              ))}
            </View>
          )}

          <View style={styles.trust}>
            <MaterialCommunityIcons name="shield-check-outline" size={22} color={colors.like} />
            <T v="small" color={colors.textDim} style={{ flex: 1 }}>
              Coordina pago y entrega por el chat. Conviene verse en un lugar público y probar el instrumento antes de pagar.
            </T>
          </View>
        </View>
      </Animated.ScrollView>

      {/* Barra superior */}
      <Animated.View style={[styles.topBar, { height: insets.top + 56 }, barStyle]}>
        <T v="h3" numberOfLines={1} style={{ marginTop: insets.top + 16, marginHorizontal: 70, textAlign: 'center' }}>
          {listingTitle(l)}
        </T>
      </Animated.View>
      <View style={[styles.topButtons, { top: insets.top + 8 }]}>
        <IconButton icon="chevron-down" onPress={() => router.back()} bg="rgba(0,0,0,0.45)" color={ON_PHOTO} accessibilityLabel="Cerrar" />
        {!mine && (
          <IconButton
            icon={decision === 'like' || decision === 'swap' ? 'heart' : 'heart-outline'}
            color={decision === 'like' || decision === 'swap' ? colors.accent : ON_PHOTO}
            bg="rgba(0,0,0,0.45)"
            onPress={() => {
              haptic.success();
              swipe(l.id, 'like');
            }}
          />
        )}
        {!mine && owner && <ModerationMenu listingId={l.id} userId={l.ownerId} userName={owner.name} color={ON_PHOTO} />}
      </View>

      {/* CTA */}
      <LinearGradient colors={[scrim(0), colors.bg, colors.bg]} style={[styles.cta, { paddingBottom: insets.bottom + 12 }]}>
        {mine ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              title="Eliminar"
              kind="ghost"
              icon="trash-can-outline"
              style={{ flex: 1 }}
              onPress={() => {
                const doIt = () => {
                  removeListing(l.id);
                  router.back();
                };
                if (Platform.OS === 'web') doIt();
                else
                  Alert.alert('¿Eliminar publicación?', 'Se va a descontar de tu saldo de canje.', [
                    { text: 'Cancelar', style: 'cancel' },
                    { text: 'Eliminar', style: 'destructive', onPress: doIt },
                  ]);
              }}
            />
            <Button
              title={l.status === 'coleccion' ? 'Publicar' : 'Pausar'}
              icon={l.status === 'coleccion' ? 'rocket-launch-outline' : 'pause'}
              style={{ flex: 1.4 }}
              onPress={() => updateListing(l.id, { status: l.status === 'coleccion' ? 'activo' : 'coleccion' })}
            />
          </View>
        ) : !available ? (
          <Button title="Abrir chat" icon="message-text-outline" kind="secondary" onPress={openChat} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PressableScale onPress={openChat} scaleTo={0.9} accessibilityRole="button" accessibilityLabel="Abrir chat con el vendedor">
              <View style={styles.chatBtn}>
                <MaterialCommunityIcons name="message-text-outline" size={22} color={colors.text} />
              </View>
            </PressableScale>
            {tradeable && (
              <Button
                title="Canjear"
                icon={sellable ? undefined : 'swap-horizontal'}
                kind="swap"
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/offer/[id]', params: { id: l.id, kind: 'canje' } })}
              />
            )}
            {sellable && (
              <Button
                title="Comprar"
                icon={tradeable ? undefined : 'arrow-top-right'}
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/checkout/[id]', params: { id: l.id } })}
              />
            )}
          </View>
        )}
      </LinearGradient>
    </View>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.spec}>
      <T v="caption" color={colors.muted}>
        {label}
      </T>
      <T v="bodyStrong" numberOfLines={1}>
        {value}
      </T>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, gap: 22, marginTop: -40, backgroundColor: 'transparent' },
  aiBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  spec: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 14,
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  trust: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(215,255,58,0.07)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(215,255,58,0.25)',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: scrim(0.96),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  topButtons: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 30 },
  chatBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: veil(0.07),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.12),
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
