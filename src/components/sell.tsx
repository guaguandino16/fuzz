import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { FEES_AR, quoteFees, SHIPPING_AR, shipSizeFor, type FeeQuote } from '../lib/fees';
import { pesos } from '../lib/format';
import { colors, ease, fonts, radius, themed, veil } from '../lib/theme';
import type { Category, Payer, ShippingPrefs } from '../lib/types';
import { Segmented } from './blocks';
import { haptic, PressableScale, T, type IconName } from './ui';

/* Los montos de comisiones siempre van en la moneda local: no se convierten. */

export const DEFAULT_SHIPPING: ShippingPrefs = { ships: false, shippingPaidBy: 'buyer', protection: false, protectionPaidBy: 'buyer' };

/** Envío de referencia para mostrar el neto: el del tamaño del instrumento a otra provincia (el peor caso). */
export function referenceShipping(category: Category) {
  return SHIPPING_AR[shipSizeFor(category)].nacional;
}

export function quoteForListing(price: number, category: Category, shipping: ShippingPrefs, boostRate: number): FeeQuote {
  return quoteFees({
    price,
    shipping: shipping.ships ? referenceShipping(category) : 0,
    shippingPaidBy: shipping.shippingPaidBy,
    protection: shipping.ships && shipping.protection,
    protectionPaidBy: shipping.protectionPaidBy,
    boostRate,
    channel: 'protected',
  });
}

/**
 * "Recibes $X" en vivo mientras el vendedor escribe el precio, con el detalle desplegable.
 * Deja claro que publicar es gratis y que las comisiones solo se cobran si se vende con Compra protegida.
 */
export function NetPayout({ quote, compact }: { quote: FeeQuote; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const sellerLines = quote.lines.filter((l) => l.payer === 'seller');
  const buyerLines = quote.lines.filter((l) => l.payer === 'buyer');
  return (
    <Animated.View layout={LinearTransition.duration(320).easing(ease.out)} style={styles.payout}>
      <PressableScale
        onPress={() => {
          haptic.select();
          setOpen((o) => !o);
        }}
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Recibes ${pesos(quote.sellerNet)} si lo vendes con Compra protegida. ${open ? 'Ocultar' : 'Ver'} detalle`}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="caption" color={colors.muted}>
              Recibes si se vende con Compra protegida
            </T>
            <T style={{ fontFamily: fonts.bodySemi, fontSize: compact ? 22 : 28, lineHeight: compact ? 27 : 34, letterSpacing: -0.8, fontVariant: ['tabular-nums'] }} color={colors.text}>
              {pesos(quote.sellerNet)}
            </T>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <T v="caption" color={colors.muted}>
              Comisiones
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T v="bodyStrong" color={colors.textDim}>
                −{pesos(quote.sellerFees)}
              </T>
              <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
            </View>
          </View>
        </View>
      </PressableScale>
      {open && (
        <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(140)} style={{ gap: 2, marginTop: 10 }}>
          <Row label="Precio" value={pesos(quote.price)} strong />
          {sellerLines.map((l) => (
            <Row
              key={l.kind}
              label={`${l.label}${l.rate ? ` · ${fmtRate(l.rate)}` : ''}${l.clamped === 'min' ? ' (mínimo)' : l.clamped === 'max' ? ' (tope)' : ''}`}
              value={`−${pesos(l.amount)}`}
            />
          ))}
          <View style={styles.rule} />
          <Row label="Recibes" value={pesos(quote.sellerNet)} strong />
          {buyerLines.length > 0 && (
            <T v="caption" color={colors.muted} style={{ marginTop: 6 }}>
              El comprador paga aparte {buyerLines.map((l) => `${l.label.toLowerCase()} (${pesos(l.amount)})`).join(' y ')}.
            </T>
          )}
          <T v="caption" color={colors.muted} style={{ marginTop: 6 }}>
            Publicar es gratis. Si arreglas el pago directo por el chat, FUZZ no cobra comisión, pero tampoco hay protección ni etiqueta de envío.
          </T>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const fmtRate = (r: number) => `${(Math.round(r * 1000) / 10).toString().replace('.', ',')} %`;

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}>
      <T v="small" color={strong ? colors.text : colors.textDim} style={{ flex: 1 }}>
        {label}
      </T>
      <T v="small" color={strong ? colors.text : colors.textDim} style={{ fontFamily: strong ? fonts.bodySemi : fonts.body, fontVariant: ['tabular-nums'] }}>
        {value}
      </T>
    </View>
  );
}

/** Destacado: el vendedor ofrece un % para subir en las búsquedas. Solo se cobra si se vende. */
export function BoostPicker({ value, onChange, price }: { value: number; onChange: (v: number) => void; price: number }) {
  const opts = FEES_AR.boost.options;
  const labels = ['Sin destacar', 'Destacado', 'Más visible', 'Primero'];
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {opts.map((o, i) => {
          const on = value === o;
          return (
            <PressableScale
              key={o}
              onPress={() => onChange(o)}
              hapticOnPress="select"
              scaleTo={0.96}
              containerStyle={{ flex: 1 }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o === 0 ? labels[0] : `${labels[i]}, ${fmtRate(o)} solo si se vende`}
            >
              <View style={[styles.boost, on && styles.boostOn]}>
                <MaterialCommunityIcons
                  name={(o === 0 ? 'minus' : i === 1 ? 'arrow-up' : i === 2 ? 'arrow-up-bold' : 'rocket-launch') as IconName}
                  size={18}
                  color={on ? colors.ink : colors.textDim}
                />
                <T v="caption" color={on ? colors.ink : colors.text} style={{ fontFamily: fonts.bodyMed }} numberOfLines={1}>
                  {o === 0 ? 'No' : `+${fmtRate(o)}`}
                </T>
              </View>
            </PressableScale>
          );
        })}
      </View>
      <T v="caption" color={colors.muted}>
        {value === 0
          ? 'Aparece en el orden normal de las búsquedas.'
          : `${labels[opts.indexOf(value)] ?? 'Destacado'}: aparece antes en Explorar, con la etiqueta Destacado. Solo se descuenta si se vende (${pesos(Math.min(price * value, FEES_AR.boost.maxAmount))}); si no se vende, no pagas nada.`}
      </T>
    </View>
  );
}

/** Envío y protección: si hace envíos, quién los paga, y el seguro contra daño o pérdida. */
export function ShippingOptions({
  value,
  onChange,
  category,
}: {
  value: ShippingPrefs;
  onChange: (v: ShippingPrefs) => void;
  category: Category;
}) {
  const size = shipSizeFor(category);
  const rates = SHIPPING_AR[size];
  const set = (patch: Partial<ShippingPrefs>) => onChange({ ...value, ...patch });
  const payerOpts: { key: Payer; label: string }[] = [
    { key: 'buyer', label: 'El comprador' },
    { key: 'seller', label: 'Yo' },
  ];
  return (
    <View style={{ gap: 12 }}>
      <ToggleRow
        icon="truck-fast-outline"
        title="Hago envíos"
        hint={`Etiqueta incluida en Compra protegida. Paquete ${size}: ${pesos(rates.local)} a ${pesos(rates.nacional)} según destino.`}
        on={value.ships}
        onToggle={() => set({ ships: !value.ships })}
      />
      {value.ships && (
        <Animated.View entering={FadeIn.duration(260)} style={{ gap: 12 }}>
          <View style={{ gap: 6 }}>
            <T v="caption" color={colors.muted}>
              ¿Quién paga el envío?
            </T>
            <Segmented options={payerOpts} value={value.shippingPaidBy} onChange={(k) => set({ shippingPaidBy: k })} />
          </View>
          <ToggleRow
            icon="shield-check-outline"
            title="Protección del envío"
            hint={`Cubre daño o pérdida en el viaje. ${fmtRate(FEES_AR.protection.rate)} del precio (mínimo ${pesos(FEES_AR.protection.min)}).`}
            on={value.protection}
            onToggle={() => set({ protection: !value.protection })}
          />
          {value.protection && (
            <View style={{ gap: 6 }}>
              <T v="caption" color={colors.muted}>
                ¿Quién paga la protección?
              </T>
              <Segmented options={payerOpts} value={value.protectionPaidBy} onChange={(k) => set({ protectionPaidBy: k })} />
            </View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

export function ToggleRow({ icon, title, hint, on, onToggle }: { icon: IconName; title: string; hint?: string; on: boolean; onToggle: () => void }) {
  return (
    <PressableScale onPress={onToggle} hapticOnPress="select" scaleTo={0.98} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={title}>
      <View style={[styles.toggle, on && styles.toggleOn]}>
        <MaterialCommunityIcons name={icon} size={22} color={on ? colors.accentText : colors.muted} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="bodyStrong">{title}</T>
          {!!hint && (
            <T v="caption" color={colors.muted}>
              {hint}
            </T>
          )}
        </View>
        <View style={[styles.switch, on && styles.switchOn]}>
          <View style={[styles.knob, on && styles.knobOn]} />
        </View>
      </View>
    </PressableScale>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    payout: {
      padding: 16,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    rule: { height: StyleSheet.hairlineWidth, backgroundColor: veil(0.14), marginVertical: 4 },
    boost: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      paddingVertical: 12,
      borderRadius: radius.md,
      backgroundColor: veil(0.05),
      borderWidth: 1,
      borderColor: veil(0.09),
    },
    boostOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    toggle: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: radius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
    },
    toggleOn: { borderColor: colors.accentText },
    switch: { width: 44, height: 26, borderRadius: 13, backgroundColor: veil(0.14), padding: 3 },
    switchOn: { backgroundColor: colors.accent },
    knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
    knobOn: { transform: [{ translateX: 18 }], backgroundColor: colors.ink },
  }),
);
