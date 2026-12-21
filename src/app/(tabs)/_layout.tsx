import { MaterialCommunityIcons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Redirect, router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale, T, type IconName } from '../../components/ui';
import { useHydrated, useStore } from '../../lib/store';
import { colors, fonts, onTone, spring, themed, veil, scrim, getScheme } from '../../lib/theme';

/**
 * Barra de abajo: dos a cada lado del escáner.
 * Inicio (lo curado), Descubrir (el mazo) · Escanear · Explorar (catálogo y búsqueda), Canjes (chats y ofertas).
 * Tu saldo y tu perfil están arriba, en la foto y el saldo de la barra superior.
 */
const LEFT = ['index', 'descubrir'];
const RIGHT = ['explorar', 'canjes'];
const TABS: Record<string, { label: string; icon: IconName; iconActive: IconName }> = {
  index: { label: 'Inicio', icon: 'home-variant-outline', iconActive: 'home-variant' },
  descubrir: { label: 'Descubrir', icon: 'cards-outline', iconActive: 'cards' },
  explorar: { label: 'Explorar', icon: 'view-grid-outline', iconActive: 'view-grid' },
  canjes: { label: 'Canjes', icon: 'swap-horizontal', iconActive: 'swap-horizontal' },
};

export default function TabsLayout() {
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  // Primera vez: la bienvenida reemplaza a las pestañas, sin mostrar el mazo detrás.
  if (!hydrated) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="descubrir" />
      <Tabs.Screen name="explorar" />
      <Tabs.Screen name="canjes" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useStore((s) => s.conversations.reduce((a, c) => a + c.unread, 0));
  const routes = state.routes;

  const renderTab = (route: (typeof routes)[number]) => {
    const i = routes.indexOf(route);
    const focused = state.index === i;
    const meta = TABS[route.name] ?? { label: route.name, icon: 'circle', iconActive: 'circle' };
    return (
      <TabItem
        key={route.key}
        focused={focused}
        label={meta.label}
        icon={focused ? meta.iconActive : meta.icon}
        badge={route.name === 'canjes' ? unread : 0}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
      />
    );
  };

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {Platform.OS === 'ios' ? (
          <BlurView intensity={50} tint={getScheme()} style={StyleSheet.absoluteFill} />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: scrim(0.97) }]} />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scrim(0.55) }]} />
        {LEFT.map((n) => routes.find((r) => r.name === n)).filter((r) => r != null).map(renderTab)}
        <ScanButton />
        {RIGHT.map((n) => routes.find((r) => r.name === n)).filter((r) => r != null).map(renderTab)}
      </View>
    </View>
  );
}

/** Botón central: abre el escáner. Círculo blanco, sin adornos. */
function ScanButton() {
  return (
    <PressableScale
      onPress={() => router.push('/scan')}
      hapticOnPress="medium"
      scaleTo={0.88}
      accessibilityLabel="Escanear instrumento"
    >
      <View style={styles.scanWrap}>
        <View style={styles.scan}>
          <MaterialCommunityIcons name="line-scan" size={22} color={colors.bg} />
        </View>
      </View>
    </PressableScale>
  );
}

function TabItem({
  focused,
  label,
  icon,
  onPress,
  badge,
}: {
  focused: boolean;
  label: string;
  icon: IconName;
  onPress: () => void;
  badge: number;
}) {
  const f = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    f.value = withSpring(focused ? 1 : 0, spring.snappy);
  }, [focused, f]);
  const pill = useAnimatedStyle(() => ({ opacity: f.value, transform: [{ scale: 0.6 + f.value * 0.4 }] }));
  return (
    <PressableScale
      onPress={onPress}
      hapticOnPress="select"
      style={styles.tab}
      scaleTo={0.9}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={badge > 0 ? `${label}, ${badge} sin leer` : label}
    >
      <Animated.View style={[styles.pill, pill]} />
      <MaterialCommunityIcons name={icon} size={22} color={focused ? colors.ink : colors.textDim} />
      {badge > 0 && (
        <View style={styles.badge}>
          <T v="caption" color={onTone(colors.pass)} style={{ fontFamily: fonts.monoMed, fontSize: 9.5 }}>
            {badge}
          </T>
        </View>
      )}
    </PressableScale>
  );
}

const styles = themed(() => StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 22 },
  bar: {
    height: 70,
    borderRadius: 35,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.12),
  },
  tab: { alignItems: 'center', justifyContent: 'center', width: 52, height: 52 },
  pill: { position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent },
  scanWrap: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  scan: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text, // blanco en oscuro, tinta en claro
  },
  badge: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: colors.pass,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
