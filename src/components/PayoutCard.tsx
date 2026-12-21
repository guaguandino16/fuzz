import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { METHOD_LABEL, prettyAccount } from '../lib/payout';
import { colors, fonts, getScheme, radius, themed } from '../lib/theme';
import type { Payout } from '../lib/types';
import { haptic, PressableScale, T } from './ui';

/** Tarjeta con los datos de cobro: en el chat se puede copiar el alias o la CBU/CVU con un toque. */
export function PayoutCard({ payout, preview, mine = true }: { payout: Payout; preview?: boolean; mine?: boolean }) {
  const [copied, setCopied] = useState(false);
  const cash = payout.method === 'cash';
  const copy = async () => {
    if (!payout.account) return;
    await Clipboard.setStringAsync(payout.account);
    haptic.success();
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <View style={[styles.card, mine ? styles.mine : styles.other]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MaterialCommunityIcons name={cash ? 'cash' : payout.method === 'mp' ? 'wallet-outline' : 'bank-outline'} size={16} color={colors.accentText} />
        <T v="label" color={colors.accentText}>
          {cash ? 'Pago en efectivo' : `Datos para pagar · ${METHOD_LABEL[payout.method]}`}
        </T>
      </View>
      {cash ? (
        <T v="body" color={colors.text}>
          Prefiero cobrar en efectivo cuando nos encontremos y lo pruebes.
        </T>
      ) : (
        <>
          <View style={{ gap: 2 }}>
            <T v="caption" color={colors.muted}>
              {payout.account && /^\d{22}$/.test(payout.account) ? (payout.account.startsWith('000') ? 'CVU' : 'CBU') : 'Alias'}
            </T>
            <T style={{ fontFamily: fonts.monoMed, fontSize: 17, letterSpacing: -0.4 }} color={payout.account ? colors.text : colors.muted} selectable>
              {prettyAccount(payout.account) || 'tu.alias'}
            </T>
          </View>
          <View style={{ gap: 2 }}>
            <T v="caption" color={colors.muted}>
              Titular
            </T>
            <T v="bodyStrong">{payout.holder || 'Nombre y apellido'}</T>
          </View>
          {!preview && (
            <PressableScale onPress={copy} hapticOnPress={null} scaleTo={0.96}>
              <View style={styles.copy}>
                <MaterialCommunityIcons name={copied ? 'check' : 'content-copy'} size={15} color={colors.ink} />
                {copied ? (
                  <Animated.Text entering={FadeIn.duration(200)} style={styles.copyText}>
                    Copiado
                  </Animated.Text>
                ) : (
                  <T style={styles.copyText}>Copiar {payout.account && /^\d{22}$/.test(payout.account) ? 'número' : 'alias'}</T>
                )}
              </View>
            </PressableScale>
          )}
        </>
      )}
      <T v="caption" color={colors.muted} style={{ lineHeight: 16 }}>
        {cash ? 'Queden en un lugar público y revisen el instrumento antes de pagar.' : 'Confirma que el titular coincida antes de transferir.'}
      </T>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: radius.lg, borderWidth: 1, maxWidth: 320 },
  mine: { alignSelf: 'flex-end', backgroundColor: 'rgba(215,255,58,0.12)', borderColor: getScheme() === 'light' ? colors.accentText : 'rgba(215,255,58,0.35)' },
  other: { alignSelf: 'flex-start', backgroundColor: colors.card, borderColor: colors.lineHi },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accent,
  },
  copyText: { fontFamily: fonts.bodyMed, fontSize: 14, color: colors.ink },
}));
