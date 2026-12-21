import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ShaderBackdrop } from '../../components/ShaderBackdrop';
import { SwipeDeck, type DeckHandle } from '../../components/SwipeDeck';
import { glass, TopBar } from '../../components/TopBar';
import { Button, haptic, PressableScale, T, type IconName } from '../../components/ui';
import { CATEGORIES } from '../../lib/catalog';
import { useCredit, useCurrency, useDeck, useStore } from '../../lib/store';
import { colors, ease, fonts, themed, veil } from '../../lib/theme';
import type { Listing, SwipeDir } from '../../lib/types';

const enter = (d: number) => FadeInDown.delay(d).duration(900).easing(ease.out);

/** Descubrir: el mazo para deslizar, con sus filtros arriba y las tres acciones abajo. */
export default function Descubrir() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const deck = useDeck();
  const credit = useCredit();
  const swipe = useStore((s) => s.swipe);
  const undo = useStore((s) => s.undo);
  const canUndo = useStore((s) => s.history.length > 0);
  const filterCats = useStore((s) => s.filterCats);
  const toggleCat = useStore((s) => s.toggleCat);
  const clearCats = useStore((s) => s.clearCats);
  const onlyAffordable = useStore((s) => s.onlyAffordable);
  const setOnlyAffordable = useStore((s) => s.setOnlyAffordable);
  const deckRef = useRef<DeckHandle>(null);
  const matchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(matchTimer.current), []);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);

  const onSwipe = (l: Listing, dir: SwipeDir) => {
    const res = swipe(l.id, dir);
    if (dir === 'swap') {
      router.push({ pathname: '/offer/[id]', params: { id: l.id } });
    } else if (res.matchConvoId) {
      haptic.success();
      matchTimer.current = setTimeout(() => router.push({ pathname: '/match/[id]', params: { id: l.id } }), 120);
    }
  };

  const filtered = onlyAffordable || filterCats.length > 0;
  const clearAll = () => {
    clearCats();
    setOnlyAffordable(false);
  };
  const subtitle = deck.length === 1 ? '1 instrumento' : `${deck.length} instrumentos`;

  return (
    <View style={styles.screen}>
      <ShaderBackdrop dragX={dragX} dragY={dragY} amp={0.24} />

      <View style={{ paddingTop: insets.top + 10 }}>
        <Animated.View entering={enter(0)}>
          <TopBar
            extra={
              canUndo ? (
                <Animated.View entering={FadeIn.duration(420)} exiting={FadeOut.duration(220)}>
                  <PressableScale onPress={undo} scaleTo={0.88} hitSlop={6} accessibilityLabel="Deshacer el último" style={styles.glassBtn}>
                    <MaterialCommunityIcons name="undo-variant" size={18} color={colors.text} />
                  </PressableScale>
                </Animated.View>
              ) : null
            }
          />
          <View style={styles.titles}>
            <T style={styles.title} accessibilityRole="header" numberOfLines={1}>
              Descubrir
            </T>
            <T style={styles.title} color={colors.muted} numberOfLines={1}>
              {subtitle}
            </T>
          </View>
        </Animated.View>

        {/* Filtros del mazo */}
        <Animated.View entering={enter(80)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={{ flexGrow: 0 }}>
            <FilterTab label="Todo" active={!filtered} onPress={clearAll} />
            <FilterTab label="Me alcanza" dot active={onlyAffordable} onPress={() => setOnlyAffordable(!onlyAffordable)} />
            {CATEGORIES.map((c) => (
              <FilterTab key={c.key} label={c.plural} active={filterCats.includes(c.key)} onPress={() => toggleCat(c.key)} />
            ))}
          </ScrollView>
        </Animated.View>
      </View>

      <Animated.View entering={enter(160)} style={styles.deckArea}>
        {deck.length ? (
          <SwipeDeck
            ref={deckRef}
            items={deck}
            credit={credit.available}
            onSwipe={onSwipe}
            onOpen={(l) => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
            dragX={dragX}
            dragY={dragY}
          />
        ) : (
          <Animated.View entering={FadeIn.duration(600)} exiting={FadeOut.duration(200)} style={styles.empty}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons name="cards-outline" size={26} color={colors.text} />
            </View>
            <View style={{ alignItems: 'center' }}>
              <T style={styles.emptyTitle}>Ya viste todas las publicaciones.</T>
              <T style={styles.emptyTitle} color={colors.muted}>
                {filtered ? 'Quita algún filtro para ver más.' : 'Las nuevas aparecen aquí apenas se publican.'}
              </T>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              {filtered && <Button title="Quitar filtros" kind="secondary" size="md" onPress={clearAll} />}
              <Button title="Tasar el mío" icon="line-scan" size="md" onPress={() => router.push('/scan')} />
            </View>
          </Animated.View>
        )}
      </Animated.View>

      {/* Tres acciones */}
      <Animated.View entering={enter(260)} style={[styles.actions, { marginBottom: insets.bottom + 96 }]}>
        <ActionButton icon="close" label="Paso" size={62} color={colors.pass} drag={dragX} dir={-1} disabled={!deck.length} onPress={() => deckRef.current?.fling('pass')} />
        <ActionButton icon="swap-horizontal" label="Ofrecer canje" size={50} color={colors.swap} drag={dragY} dir={-1} disabled={!deck.length} onPress={() => deckRef.current?.fling('swap')} />
        <ActionButton icon="heart" label="Me gusta" size={62} color={colors.like} drag={dragX} dir={1} disabled={!deck.length} onPress={() => deckRef.current?.fling('like')} />
      </Animated.View>
    </View>
  );
}

/** Pestaña de texto: la activa lleva una pastilla de vidrio que aparece suave. */
function FilterTab({ label, active, onPress, dot }: { label: string; active: boolean; onPress: () => void; dot?: boolean }) {
  const p = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    p.set(withTiming(active ? 1 : 0, { duration: 420, easing: ease.out }));
  }, [active, p]);
  const pill = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.86 + p.value * 0.14 }] }));
  return (
    <PressableScale onPress={onPress} hapticOnPress="select" scaleTo={0.92} accessibilityRole="tab" accessibilityState={{ selected: active }} hitSlop={{ top: 6, bottom: 6 }}>
      <View style={styles.tab}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.tabPill, pill]} />
        {dot && <View style={[styles.tabDot, { backgroundColor: active ? colors.ink : colors.muted }]} />}
        <T style={[styles.tabText, active && { fontFamily: fonts.bodyMed }]} color={active ? colors.ink : colors.textDim}>
          {label}
        </T>
      </View>
    </PressableScale>
  );
}

function ActionButton({
  icon,
  label,
  size,
  color,
  onPress,
  disabled,
  drag,
  dir = 1,
}: {
  icon: IconName;
  label: string;
  size: number;
  color: string;
  onPress: () => void;
  disabled?: boolean;
  drag: SharedValue<number>;
  dir?: 1 | -1;
}) {
  // Mientras arrastras la tarjeta, el botón de esa dirección se llena con su color.
  const fill = useAnimatedStyle(() => {
    const p = interpolate(drag.value * dir, [0, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ scale: 0.5 + p * 0.5 }] };
  });
  const grow = useAnimatedStyle(() => {
    const p = interpolate(drag.value * dir, [0, 1], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ scale: 1 + p * 0.14 }] };
  });
  const iconOn = useAnimatedStyle(() => ({
    opacity: interpolate(drag.value * dir, [0.4, 1], [0, 1], Extrapolation.CLAMP),
  }));
  return (
    <PressableScale onPress={onPress} disabled={disabled} scaleTo={0.86} hapticOnPress={null} accessibilityLabel={label}>
      <Animated.View style={[styles.action, { width: size, height: size, borderRadius: size / 2 }, grow]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, borderRadius: size / 2 }, fill]} />
        <MaterialCommunityIcons name={icon} size={size * 0.4} color={color} />
        <Animated.View style={[StyleSheet.absoluteFill, styles.center, iconOn]}>
          <MaterialCommunityIcons name={icon} size={size * 0.4} color={colors.ink} />
        </Animated.View>
      </Animated.View>
    </PressableScale>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  titles: { paddingHorizontal: 22, marginTop: 14 },
  title: { fontFamily: fonts.displayMed, fontSize: 30, lineHeight: 35, letterSpacing: -1.2, color: colors.text },
  glassBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', ...glass() },
  tabs: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14, gap: 8 },
  tab: { height: 36, paddingHorizontal: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 7, ...glass() },
  tabPill: { borderRadius: 18, backgroundColor: colors.accent },
  tabDot: { width: 6, height: 6, borderRadius: 3 },
  tabText: { fontFamily: fonts.body, fontSize: 15, letterSpacing: -0.2 },
  deckArea: { flex: 1, marginHorizontal: 16, marginTop: 34 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...glass() },
  emptyTitle: { fontFamily: fonts.displayMed, fontSize: 26, lineHeight: 30, letterSpacing: -1, color: colors.text, textAlign: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 18 },
  action: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...glass(), borderColor: veil(0.16) },
  center: { alignItems: 'center', justifyContent: 'center' },
}));
