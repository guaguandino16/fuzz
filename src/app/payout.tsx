import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PayoutCard } from '../components/PayoutCard';
import { Button, IconButton, PressableScale, T, type IconName } from '../components/ui';
import { SlideToConfirm } from '../components/SlideToConfirm';
import { checkAccount } from '../lib/payout';
import { useStore } from '../lib/store';
import { colors, ease, fonts, getScheme, radius, themed, veil } from '../lib/theme';
import type { PayoutMethod } from '../lib/types';

const METHODS: { key: PayoutMethod; title: string; body: string; icon: IconName }[] = [
  { key: 'transfer', title: 'Transferencia', body: 'A tu cuenta bancaria o virtual, con alias, CBU o CVU.', icon: 'bank-outline' },
  { key: 'mp', title: 'Mercado Pago', body: 'Te transfieren a tu cuenta de Mercado Pago con tu alias o CVU.', icon: 'wallet-outline' },
  { key: 'cash', title: 'Efectivo en mano', body: 'Cobras cuando se encuentran y prueban el instrumento.', icon: 'cash' },
];

const TIPS = [
  'Entrega el instrumento solo cuando veas el dinero acreditado en tu cuenta, no con un comprobante.',
  'Nadie de FUZZ te va a pedir claves, códigos ni que pagues para cobrar.',
  'Si es en persona, queden en un lugar público y con buena luz.',
];

export default function Payout() {
  const insets = useSafeAreaInsets();
  const saved = useStore((s) => s.payout);
  const setPayout = useStore((s) => s.setPayout);
  const [method, setMethod] = useState<PayoutMethod>(saved?.method ?? 'transfer');
  const [account, setAccount] = useState(saved?.account ?? '');
  const [holder, setHolder] = useState(saved?.holder ?? '');
  const [touched, setTouched] = useState(false);

  const needsAccount = method !== 'cash';
  const check = checkAccount(account);
  const holderOk = holder.trim().split(/\s+/).length >= 2;
  const valid = !needsAccount || (check.ok && holderOk);
  const draft = { method, account: needsAccount ? check.normalized : undefined, holder: needsAccount ? holder.trim() : undefined, updatedAt: 0 };

  const save = () => {
    setTouched(true);
    if (!valid) return false; // el deslizable tiembla y vuelve; los errores ya se ven en los campos
    setPayout({ ...draft, updatedAt: Date.now() });
    setTimeout(() => router.back(), 450);
    return true;
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="chevron-left" onPress={() => router.back()} bg="transparent" accessibilityLabel="Volver" />
        <T v="label" color={colors.muted}>
          Cobros
        </T>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40, gap: 26 }} keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInDown.duration(800).easing(ease.out)} style={{ gap: 10 }}>
          <T style={styles.title}>¿Cómo quieres cobrar tus ventas?</T>
          <T v="body" color={colors.textDim}>
            FUZZ no toca tu dinero. Cuando cierras una venta, le envías estos datos al comprador desde el chat y te paga directamente a ti.
          </T>
        </Animated.View>

        <View style={{ gap: 10 }}>
          {METHODS.map((m) => {
            const on = method === m.key;
            return (
              <PressableScale key={m.key} onPress={() => setMethod(m.key)} hapticOnPress="select" scaleTo={0.98}>
                <View style={[styles.option, on && styles.optionOn]}>
                  <View style={[styles.optionIcon, on && { backgroundColor: colors.accent }]}>
                    <MaterialCommunityIcons name={m.icon} size={20} color={on ? colors.ink : colors.textDim} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="bodyStrong">{m.title}</T>
                    <T v="small" color={colors.muted}>
                      {m.body}
                    </T>
                  </View>
                  <View style={[styles.radio, on && { borderColor: colors.accent }]}>{on && <View style={styles.radioDot} />}</View>
                </View>
              </PressableScale>
            );
          })}
        </View>

        {needsAccount && (
          <Animated.View entering={FadeIn.duration(400)} layout={LinearTransition.duration(400)} style={{ gap: 14 }}>
            <Field
              label={method === 'mp' ? 'Alias o CVU de Mercado Pago' : 'Alias, CBU o CVU'}
              value={account}
              onChangeText={setAccount}
              placeholder="ej. guitarra.roja.fuzz"
              hint={account ? check.hint : 'El alias tiene entre 6 y 20 letras, números, puntos o guiones. CBU y CVU tienen 22 números.'}
              error={(touched || account.length > 5) && !check.ok ? check.hint : undefined}
              ok={check.ok}
              autoCapitalize="none"
            />
            <Field
              label="Titular de la cuenta"
              value={holder}
              onChangeText={setHolder}
              placeholder="Nombre y apellido"
              hint="Así el comprador confirma a quién le transfiere."
              error={touched && !holderOk ? 'Escribe nombre y apellido, como figuran en la cuenta.' : undefined}
              ok={holderOk}
              autoCapitalize="words"
            />
          </Animated.View>
        )}

        <View style={{ gap: 10 }}>
          <T v="label" color={colors.muted}>
            Así lo ve el comprador
          </T>
          <PayoutCard payout={draft} preview />
        </View>

        <View style={styles.privacy}>
          <MaterialCommunityIcons name="lock-outline" size={16} color={colors.textDim} />
          <T v="small" color={colors.textDim} style={{ flex: 1 }}>
            Se guarda solo en este teléfono. Nadie lo ve hasta que tú lo envías en un chat.
          </T>
        </View>

        <View style={{ gap: 10 }}>
          <T v="label" color={colors.muted}>
            Para cobrar sin sustos
          </T>
          {TIPS.map((t) => (
            <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
              <MaterialCommunityIcons name="check" size={16} color={colors.accentText} style={{ marginTop: 3 }} />
              <T v="small" color={colors.textDim} style={{ flex: 1, lineHeight: 20 }}>
                {t}
              </T>
            </View>
          ))}
        </View>

        <View style={{ gap: 10 }}>
          <SlideToConfirm
            label={saved ? 'Desliza para guardar cambios' : 'Desliza para guardar'}
            doneLabel="Guardado"
            icon="check-bold"
            onConfirm={save}
          />
          {saved && (
            <Button
              title="Borrar mis datos de cobro"
              kind="ghost"
              onPress={() => {
                setPayout(null);
                router.back();
              }}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  hint,
  error,
  ok,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string;
  ok?: boolean;
} & React.ComponentProps<typeof TextInput>) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="small" color={colors.textDim}>
        {label}
      </T>
      <View style={[styles.input, focus && { borderColor: colors.accent }, !!error && { borderColor: colors.pass }]}>
        <TextInput
          {...input}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          autoCorrect={false}
          style={styles.inputText}
        />
        {ok && <MaterialCommunityIcons name="check-circle" size={18} color={colors.accentText} />}
      </View>
      <T v="caption" color={error ? colors.pass : colors.muted} style={{ lineHeight: 16 }}>
        {error ?? hint}
      </T>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 6 },
  title: { fontFamily: fonts.light, fontSize: 34, lineHeight: 40, letterSpacing: -1.4, color: colors.text },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  // Seleccionado: tinte lima suave que funciona en los dos modos (antes era un fondo casi negro fijo)
  optionOn: { borderColor: getScheme() === 'light' ? colors.accentText : 'rgba(215,255,58,0.5)', backgroundColor: 'rgba(215,255,58,0.12)' },
  optionIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: veil(0.06), alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.lineHi, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inputText: { flex: 1, color: colors.text, fontFamily: fonts.monoMed, fontSize: 16, height: '100%' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: veil(0.04) },
}));
