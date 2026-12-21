import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeFeed } from '../../components/HomeFeed';
import { ShaderBackdrop } from '../../components/ShaderBackdrop';
import { TopBar } from '../../components/TopBar';
import { T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { ME } from '../../lib/seed';
import { displayName, useCatalog, useCredit, useCurrency, useDeck, useUser } from '../../lib/store';
import { colors, ease, fonts, themed } from '../../lib/theme';

const enter = (d: number) => FadeInDown.delay(d).duration(900).easing(ease.out);

/** Saludo según la hora, como se dice en Argentina. */
function greeting(h = new Date().getHours()) {
  if (h >= 6 && h < 13) return 'Buen día';
  if (h >= 13 && h < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/**
 * Inicio: saludo y accesos para ti. Las otras formas de ver (mazo y catálogo)
 * tienen su propio botón en la barra de abajo: Descubrir y Explorar.
 */
export default function Inicio() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const deck = useDeck();
  const credit = useCredit();
  const catalog = useCatalog();
  const affordable = catalog.filter((l) => l.mode !== 'venta' && l.price <= credit.available);
  const me = useUser(ME);
  const session = useAuth((s) => s.session);
  const name = me ? displayName(me, session?.name) : '';
  const firstName = name && name !== 'Tú' ? name.split(' ')[0] : '';

  return (
    <View style={styles.screen}>
      <ShaderBackdrop amp={0.24} />
      <View style={{ paddingTop: insets.top + 10 }}>
        <Animated.View entering={enter(0)}>
          <TopBar />
          <T style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {firstName ? `${greeting()}, ${firstName}` : greeting()}
          </T>
        </Animated.View>
      </View>

      <HomeFeed
        deck={deck}
        catalog={catalog}
        affordable={affordable}
        credit={credit.available}
        bottomInset={insets.bottom + 120}
        onDeck={() => router.navigate('/descubrir')}
        onAffordable={() => router.navigate({ pathname: '/explorar', params: { affordable: '1', t: String(Date.now()) } })}
        onCategories={(cats) =>
          router.navigate({ pathname: '/explorar', params: { cats: cats.join(','), label: 'Para grabar en casa', t: String(Date.now()) } })
        }
        onSeeAll={() => router.navigate({ pathname: '/explorar', params: { t: String(Date.now()) } })}
      />
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    title: {
      fontFamily: fonts.displayMed,
      fontSize: 30,
      lineHeight: 35,
      letterSpacing: -1.2,
      color: colors.text,
      paddingHorizontal: 22,
      marginTop: 16,
      marginBottom: 18,
    },
  }),
);
