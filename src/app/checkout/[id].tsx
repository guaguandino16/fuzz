import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstrumentArt } from '../../components/InstrumentArt';
import { Button, haptic, IconButton, Money, PressableScale, T } from '../../components/ui';
import { SlideToConfirm } from '../../components/SlideToConfirm';
import { requireAuth } from '../../lib/auth';
import { conditionMeta } from '../../lib/catalog';
import { ars } from '../../lib/format';
import { Segmented } from '../../components/blocks';
import { quoteFees, quoteShipping } from '../../lib/fees';
import { paymentsAvailable, payWithMercadoPago, verifyPayment, type PayResult } from '../../lib/payments';
import type { Payer } from '../../lib/types';
import { ME } from '../../lib/seed';
import { useCurrency, useListing, useStore, useUser } from '../../lib/store';
import { colors, ease, fonts, themed, veil } from '../../lib/theme';

type Phase = 'loading' | 'ready' | 'off' | 'paying' | 'verifying' | 'done';

const STEPS = [
  { icon: 'credit-card-outline', title: 'Pagas con Mercado Pago', body: 'Tarjeta, dinero en cuenta o efectivo. FUZZ no ve los datos de tu tarjeta.' },
  { icon: 'shield-check-outline', title: 'Tu dinero queda protegido', body: 'FUZZ lo retiene mientras coordinan la entrega por el chat.' },
  { icon: 'guitar-electric', title: 'Lo recibes y lo pruebas', body: 'Cuando confirmas que está todo bien, se libera al vendedor.' },
] as const;

export default function CheckoutScreen() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = useListing(id);
  const seller = useUser(l?.ownerId ?? '');
  const me = useUser(ME);
  const ships = !!l?.shipping?.ships;
  const [delivery, setDelivery] = useState<'envio' | 'retiro'>(ships ? 'envio' : 'retiro');
  const recordPurchase = useStore((s) => s.recordPurchase);
  const paid = useStore((s) => s.purchases.find((p) => p.listingId === id && p.status === 'approved'));
  const [phase, setPhase] = useState<Phase>('loading');
  const [result, setResult] = useState<PayResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRef = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    paymentsAvailable().then((ok) => alive && setPhase(ok ? 'ready' : 'off'));
    return () => {
      alive = false;
    };
  }, []);

  if (!l) return null;
  const cond = conditionMeta(l.condition);
  // Mismo cálculo que el servidor (src/lib/fees.ts): lo que ves es lo que cobra Mercado Pago.
  const ship = delivery === 'envio' && ships ? quoteShipping(l.category, l.city, me?.city || l.city) : null;
  // Vista previa local; el servidor vuelve a calcular todo con la publicación que tiene guardada.
  const order: { shipping: number; shippingPaidBy: Payer; protection: boolean; protectionPaidBy: Payer; boostRate: number } = {
    shipping: ship?.amount ?? 0,
    shippingPaidBy: l.shipping?.shippingPaidBy ?? 'buyer',
    protection: !!ship && !!l.shipping?.protection,
    protectionPaidBy: l.shipping?.protectionPaidBy ?? 'buyer',
    boostRate: l.boostRate ?? 0,
  };
  const quote = quoteFees({ price: l.price, ...order, channel: 'protected' });
  const shipLine = quote.lines.find((x) => x.kind === 'shipping');
  const protLine = quote.lines.find((x) => x.kind === 'protection');

  const settle = (r: PayResult) => {
    setResult(r);
    setPhase('done');
    if ((r.status === 'approved' || r.status === 'pending') && r.paymentId) {
      recordPurchase({ listingId: l.id, ref: r.ref, paymentId: r.paymentId, amount: r.amount ?? quote.buyerTotal, status: r.status });
    }
    if (r.status === 'approved') haptic.success();
    else if (r.status === 'rejected') haptic.warn();
  };

  const verify = async (ref: string) => {
    setPhase('verifying');
    try {
      settle(await verifyPayment(ref));
    } catch {
      setError('No pudimos confirmar el pago. Si pagaste, toca "Verificar de nuevo".');
      setResult({ status: 'none', ref });
      setPhase('done');
    }
  };

  const pay = () =>
    requireAuth(async () => {
      setError(null);
      setPhase('paying');
      try {
        const { ref } = await payWithMercadoPago(l, { delivery: ship ? 'envio' : 'retiro', buyerCity: me?.city });
        lastRef.current = ref;
        await verify(ref);
      } catch (e) {
        // Los mensajes del servidor (publicación no disponible, solo canje) se muestran tal cual.
        const msg = e instanceof Error ? e.message : '';
        setError(/Mercado Pago|publicación/.test(msg) ? msg : 'No pudimos abrir Mercado Pago. Revisa tu conexión y prueba de nuevo.');
        setPhase('ready');
      }
    }, 'para comprar');

  const goChat = () => {
    const convoId = useStore.getState().ensureConversation(l.id);
    router.dismiss();
    setTimeout(() => router.push({ pathname: '/chat/[id]', params: { id: convoId } }), 250);
  };

  const enter = (d: number) => FadeInDown.delay(d).duration(800).easing(ease.out);

  if (phase === 'done' && result) {
    return <ResultView result={result} price={l.price} error={error} onChat={goChat} onRetry={() => setPhase('ready')} onVerify={() => verify(result.ref)} />;
  }

  return (
    <View style={[styles.screen, { paddingTop: 12 }]}>
      <View style={styles.grabber} />
      <View style={styles.header}>
        <T v="h2">Comprar</T>
        <IconButton icon="close" size={38} onPress={() => router.back()} accessibilityLabel="Cerrar" />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 170, gap: 22 }} showsVerticalScrollIndicator={false}>
        {/* Producto */}
        <Animated.View entering={enter(0)} style={styles.product}>
          <View style={styles.thumb}>
            <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={36} showBrand={false} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={styles.brand} numberOfLines={1}>
              {l.brand}
            </T>
            <T style={styles.model} numberOfLines={2}>
              {l.model}
            </T>
            <T v="caption" color={colors.muted} numberOfLines={1} style={{ marginTop: 4 }}>
              {l.year} · {cond.label} · {l.city}
            </T>
          </View>
        </Animated.View>

        {/* Total */}
        <Animated.View entering={enter(80)} style={{ gap: 4 }}>
          <T v="label" color={colors.muted}>
            Total a pagar
          </T>
          <Money value={quote.buyerTotal} size={52} numberOfLines={1} adjustsFontSizeToFit />
          {ships && (
            <View style={{ marginTop: 10, marginBottom: 4 }}>
              <Segmented
                options={[
                  { key: 'envio' as const, label: 'Envío a domicilio' },
                  { key: 'retiro' as const, label: 'Retiro en persona' },
                ]}
                value={delivery}
                onChange={setDelivery}
              />
            </View>
          )}
          <View style={styles.lines}>
            <Line label="Precio" value={ars(l.price)} />
            {ship ? (
              <Line
                label={`Envío ${ship.zone === 'local' ? 'en tu ciudad' : ship.zone === 'region' ? 'en AMBA' : 'nacional'}`}
                value={shipLine?.payer === 'buyer' ? ars(shipLine.amount) : 'Gratis'}
                accent={shipLine?.payer !== 'buyer'}
              />
            ) : (
              <Line label="Entrega" value={ships ? 'Retiro en persona' : 'En persona, a coordinar'} />
            )}
            {protLine && <Line label="Protección del envío" value={protLine.payer === 'buyer' ? ars(protLine.amount) : 'Incluida'} accent={protLine.payer !== 'buyer'} />}
            <Line label="Comisión FUZZ" value="Sin cargo para ti" accent />
          </View>
        </Animated.View>

        {/* Compra protegida */}
        <Animated.View entering={enter(160)} style={styles.protect}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons name="shield-check" size={18} color={colors.accentText} />
            <T style={styles.sectionTitle}>Compra protegida</T>
          </View>
          {STEPS.map((s, i) => (
            <View key={s.title} style={styles.step}>
              <View style={styles.stepNum}>
                <T style={styles.stepNumText}>{i + 1}</T>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="bodyStrong" style={{ fontFamily: fonts.bodySemi }}>
                  {s.title}
                </T>
                <T v="small" color={colors.textDim}>
                  {s.body}
                </T>
              </View>
            </View>
          ))}
          {seller && (
            <T v="caption" color={colors.muted} style={{ marginTop: 2 }}>
              Vende {seller.name} · {seller.rating.toFixed(1)} ★ · {seller.trades} operaciones
            </T>
          )}
        </Animated.View>

        {phase === 'off' && (
          <Animated.View entering={FadeIn.duration(500)} style={styles.notice} accessibilityRole="alert">
            <MaterialCommunityIcons name="information-outline" size={18} color={colors.textDim} />
            <T v="small" color={colors.textDim} style={{ flex: 1 }}>
              El pago con Mercado Pago todavía no está activo en esta versión. Puedes ofertar y coordinar el pago por el chat.
            </T>
          </Animated.View>
        )}
        {!!error && (
          <T v="small" color={colors.pass} accessibilityRole="alert">
            {error}
          </T>
        )}
      </ScrollView>

      <View style={[styles.cta, { paddingBottom: insets.bottom + 14 }]}>
        {paid ? (
          <Button title="Ya lo pagaste · ir al chat" icon="message-text-outline" onPress={goChat} />
        ) : phase === 'ready' || phase === 'off' ? (
          <SlideToConfirm
            label={`Desliza para pagar ${ars(quote.buyerTotal)}`}
            doneLabel="Abriendo Mercado Pago…"
            icon="lock-outline"
            disabled={phase === 'off'}
            onConfirm={pay}
          />
        ) : (
          <Button
            title={phase === 'verifying' ? 'Verificando el pago…' : phase === 'paying' ? 'Abriendo Mercado Pago…' : 'Preparando el pago…'}
            loading
            disabled
          />
        )}
        <PressableScale
          onPress={() => router.replace({ pathname: '/offer/[id]', params: { id: l.id, kind: 'compra' } })}
          scaleTo={0.97}
          accessibilityRole="link"
          style={styles.link}
        >
          <T v="small" color={colors.textDim} style={{ fontFamily: fonts.bodyMed }}>
            Prefiero ofertar otro precio
          </T>
        </PressableScale>
        <View style={styles.mpRow}>
          <MaterialCommunityIcons name="lock-outline" size={12} color={colors.muted} />
          <T v="caption" color={colors.muted}>
            Pago procesado por Mercado Pago
          </T>
        </View>
      </View>
    </View>
  );
}

function Line({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.line}>
      <T v="small" color={colors.textDim}>
        {label}
      </T>
      <T v="small" color={accent ? colors.accentText : colors.text} style={{ fontFamily: fonts.bodySemi, fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
    </View>
  );
}

function ResultView({
  result,
  price,
  error,
  onChat,
  onRetry,
  onVerify,
}: {
  result: PayResult;
  price: number;
  error: string | null;
  onChat: () => void;
  onRetry: () => void;
  onVerify: () => void;
}) {
  const insets = useSafeAreaInsets();
  const ui = {
    approved: { icon: 'check', tone: colors.accent, title: '¡Pagado!', body: 'Tu dinero quedó protegido en FUZZ. Coordina la entrega con el vendedor por el chat.' },
    pending: { icon: 'clock-outline', tone: colors.info, title: 'Pago en proceso', body: 'Mercado Pago está terminando de acreditarlo. Te avisamos en el chat cuando se confirme.' },
    rejected:
      result.detail === 'amount_mismatch'
        ? { icon: 'alert-outline', tone: colors.pass, title: 'Revisamos tu pago', body: 'El monto que llegó no coincide con el de la compra, así que todavía no la damos por pagada. Escríbenos a soporte con el número de operación.' }
        : { icon: 'close', tone: colors.pass, title: 'No se pudo pagar', body: 'Mercado Pago rechazó el pago. No se te cobró nada. Prueba con otro medio.' },
    none: { icon: 'help', tone: colors.lineHi, title: 'No vimos el pago', body: error ?? 'Si cerraste Mercado Pago sin pagar, no se te cobró nada. Si pagaste, puede tardar unos segundos.' },
  }[result.status];
  return (
    <View style={[styles.screen, styles.result, { paddingBottom: insets.bottom + 20 }]}>
      <View style={{ flex: 1, justifyContent: 'center', gap: 16 }}>
        <Animated.View entering={FadeIn.duration(600)} style={[styles.resultIcon, { backgroundColor: ui.tone }]}>
          <MaterialCommunityIcons name={ui.icon as 'check'} size={40} color={colors.ink} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(150).duration(800).easing(ease.out)} style={{ gap: 10 }}>
          <T style={styles.resultTitle} accessibilityRole="header">
            {ui.title}
          </T>
          {(result.status === 'approved' || result.status === 'pending') && <Money value={result.amount ?? price} size={34} />}
          <T v="body" color={colors.textDim}>
            {ui.body}
          </T>
          {result.paymentId && (
            <T v="caption" color={colors.muted}>
              Operación de Mercado Pago {result.paymentId}
            </T>
          )}
        </Animated.View>
      </View>
      <View style={{ gap: 10 }}>
        {result.status === 'approved' || result.status === 'pending' ? (
          <Button title="Ir al chat" icon="message-text-outline" onPress={onChat} />
        ) : result.status === 'none' ? (
          <>
            <Button title="Verificar de nuevo" icon="refresh" onPress={onVerify} />
            <Button title="Volver" kind="ghost" size="md" onPress={onRetry} />
          </>
        ) : (
          <Button title="Probar de nuevo" icon="refresh" onPress={onRetry} />
        )}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    grabber: { alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.lineHi, marginBottom: 6 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 6 },
    product: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 28, backgroundColor: veil(0.05), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
    thumb: { width: 76, height: 76, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card },
    brand: { fontFamily: fonts.bodyBold, fontSize: 15, letterSpacing: -0.3, color: colors.text },
    model: { fontFamily: fonts.light, fontSize: 21, lineHeight: 24, letterSpacing: -0.7, color: colors.text },
    lines: { marginTop: 12, borderRadius: 22, paddingHorizontal: 16, backgroundColor: veil(0.04) },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 46, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: veil(0.08) },
    protect: { gap: 14, padding: 18, borderRadius: 28, backgroundColor: veil(0.05), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
    sectionTitle: { fontFamily: fonts.displayMed, fontSize: 19, letterSpacing: -0.6, color: colors.text },
    step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    stepNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
    stepNumText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink },
    notice: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: 20, backgroundColor: veil(0.06) },
    cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, gap: 4, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: veil(0.08) },
    link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    mpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    result: { paddingHorizontal: 24, paddingTop: 40 },
    resultIcon: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
    resultTitle: { fontFamily: fonts.light, fontSize: 40, lineHeight: 47, letterSpacing: -1.8, color: colors.text },
  }),
);
