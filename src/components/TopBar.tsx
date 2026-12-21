import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { arsCompact } from '../lib/format';
import { ME } from '../lib/seed';
import { displayName, useCredit, useStore, useUser, useZones } from '../lib/store';
import { colors, fonts, themed, veil } from '../lib/theme';
import { Avatar, Money, PressableScale, Sheet, T, useCountUp, type IconName } from './ui';

/**
 * Barra de arriba de Inicio y Descubrir: tu foto, la zona, buscar y el saldo.
 * Es la misma en las dos pestañas, así nada cambia de lugar al pasar de una a otra.
 */
export function TopBar({ extra }: { extra?: ReactNode }) {
  const credit = useCredit();
  const shownCredit = useCountUp(credit.available);
  const zone = useStore((s) => s.zone);
  const setZone = useStore((s) => s.setZone);
  const zones = useZones();
  const me = useUser(ME);
  const session = useAuth((s) => s.session);
  const name = me ? displayName(me, session?.name) : '';
  const [zoneOpen, setZoneOpen] = useState(false);

  return (
    <View style={styles.row}>
      {me && (
        <PressableScale
          onPress={() => router.push({ pathname: '/user/[id]', params: { id: ME } })}
          scaleTo={0.92}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Ver tu perfil"
        >
          <Avatar name={name || 'Tú'} color={me.avatar} size={40} photo={me.photo} />
        </PressableScale>
      )}
      <PressableScale
        onPress={() => setZoneOpen(true)}
        scaleTo={0.96}
        hapticOnPress="select"
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Zona: ${zone ?? 'todo el país'}. Toca para cambiarla`}
        style={[styles.zone, { flexShrink: 1 }]}
      >
        <MaterialCommunityIcons name="map-marker" size={14} color={colors.accentText} />
        <T style={styles.zoneText} numberOfLines={1} maxFontSizeMultiplier={1.25}>
          {zone ?? 'Todo el país'}
        </T>
        <MaterialCommunityIcons name="chevron-down" size={16} color={colors.textDim} />
      </PressableScale>

      <View style={{ flexGrow: 1 }} />
      {extra}
      <PressableScale
        onPress={() => router.navigate('/explorar')}
        scaleTo={0.88}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Buscar"
        style={styles.glassBtn}
      >
        <MaterialCommunityIcons name="magnify" size={20} color={colors.text} />
      </PressableScale>
      <PressableScale
        onPress={() => router.navigate('/perfil')}
        scaleTo={0.94}
        hitSlop={4}
        accessibilityLabel={`Saldo de canje: ${arsCompact(credit.available)}. Ver detalle`}
      >
        <View style={styles.credit}>
          <View style={styles.creditDot} />
          <Money value={shownCredit} compact size={15} maxFontSizeMultiplier={1.25} />
        </View>
      </PressableScale>

      <Sheet
        visible={zoneOpen}
        onClose={() => setZoneOpen(false)}
        title="¿Dónde buscas?"
        body="Mostramos lo publicado en esa zona. Puedes cambiarla cuando quieras."
        options={[
          { label: 'Todo el país', icon: 'map-outline', selected: !zone, tone: zone ? undefined : colors.accentText, onPress: () => setZone(null) },
          ...zones.map((z) => ({
            label: `${z.name} · ${z.count}`,
            selected: zone === z.name,
            icon: 'map-marker-outline' as IconName,
            tone: zone === z.name ? colors.accent : undefined,
            onPress: () => setZone(z.name),
          })),
        ]}
      />
    </View>
  );
}

export const glass = () => ({
  backgroundColor: veil(0.07),
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: veil(0.14),
});

const styles = themed(() =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22 },
    zone: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingLeft: 9, paddingRight: 7, borderRadius: 15, marginLeft: 2, ...glass() },
    zoneText: { fontFamily: fonts.bodyMed, fontSize: 13.5, letterSpacing: -0.1, color: colors.text, maxWidth: 130, flexShrink: 1 },
    glassBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', ...glass() },
    credit: { height: 40, borderRadius: 20, paddingLeft: 12, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 8, ...glass() },
    creditDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  }),
);
