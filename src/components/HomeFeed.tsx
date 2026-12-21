import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { InstrumentArt } from './InstrumentArt';
import { Chip, PressableScale, T, type IconName } from './ui';
import { arsCompact } from '../lib/format';
import { listingTitle } from '../lib/store';
import { colors, ease, fonts, palettes, themed, veil } from '../lib/theme';
import type { Category, Listing } from '../lib/types';

/**
 * Inicio: cuatro accesos grandes (cada uno dice qué hay y qué pasa al tocarlo, con un instrumento
 * recortado que sale de la tarjeta) y la lista de los mejores precios: publicaciones que piden menos
 * de lo que vale el instrumento, filtrables por tipo.
 */

// Recortes de las fotos del catálogo (Apple Vision, fondo transparente)
const HERO = {
  strat: require('../../assets/hero/strat.png'),
  bigsky: require('../../assets/hero/bigsky.png'),
  jazzbass: require('../../assets/hero/jazzbass.png'),
  mic: require('../../assets/hero/mic.png'),
};

type Art = { src: number; w: number; h: number; right: number; top: number; rotate: string };

type Card = {
  key: string;
  title: string;
  body: string;
  cta: string;
  ctaIcon: IconName;
  color: string;
  art: Art;
  onPress: () => void;
};

/** Grupos para filtrar la lista de precios: lo que un músico busca, no la categoría interna. */
const GROUPS: { key: string; label: string; cats: Category[] }[] = [
  { key: 'todo', label: 'Todo', cats: [] },
  { key: 'guitarras', label: 'Guitarras', cats: ['guitarra', 'acustica'] },
  { key: 'bajos', label: 'Bajos', cats: ['bajo'] },
  { key: 'teclados', label: 'Teclados', cats: ['teclado', 'midi', 'beats'] },
  { key: 'pedales', label: 'Pedales y amplis', cats: ['pedal', 'ampli'] },
  { key: 'estudio', label: 'Estudio', cats: ['interfaz', 'micro', 'monitor', 'audio', 'dj'] },
  { key: 'bateria', label: 'Batería', cats: ['bateria'] },
];

export const STUDIO: Category[] = ['interfaz', 'micro', 'monitor', 'midi'];

/** Qué tan por debajo de su valor está una publicación (0,18 = 18 % menos). */
const discount = (l: Listing) => (l.valuation.ars > 0 ? 1 - l.price / l.valuation.ars : 0);

export function HomeFeed({
  deck,
  catalog,
  affordable,
  credit,
  bottomInset,
  onDeck,
  onAffordable,
  onCategories,
  onSeeAll,
}: {
  deck: Listing[];
  catalog: Listing[];
  affordable: Listing[];
  credit: number;
  bottomInset: number;
  onDeck: () => void;
  onAffordable: () => void;
  onCategories: (c: Category[]) => void;
  onSeeAll: () => void;
}) {
  const { width } = useWindowDimensions();
  const cardW = Math.min(340, width - 64);
  const studioCount = catalog.filter((l) => STUDIO.includes(l.category)).length;
  const [group, setGroup] = useState('todo');

  const cards: Card[] = [
    {
      key: 'deck',
      title: 'Descubre deslizando',
      body: deck.length
        ? `${deck.length} publicaciones que todavía no viste. Derecha guarda, izquierda pasa.`
        : 'Ya viste todas. Las nuevas aparecen aquí apenas se publican.',
      cta: 'Empezar',
      ctaIcon: 'play',
      color: palettes.dark.swap, // pastel fijo: el texto de la tarjeta es tinta en los dos modos
      art: { src: HERO.strat, w: 106, h: 187, right: 12, top: -36, rotate: '16deg' },
      onPress: onDeck,
    },
    credit > 0
      ? {
          key: 'reach',
          title: 'Te alcanza con tu saldo',
          body: `${affordable.length} instrumentos cuestan menos que tus ${arsCompact(credit)} de saldo.`,
          cta: 'Ver cuáles',
          ctaIcon: 'arrow-right',
          color: colors.accent,
          art: { src: HERO.bigsky, w: 132, h: 127, right: 12, top: -18, rotate: '-12deg' },
          onPress: onAffordable,
        }
      : {
          key: 'reach',
          title: 'Canjea sin poner dinero',
          body: 'Publica lo que ya no usas: lo que vale queda como saldo para canjear.',
          cta: 'Publicar',
          ctaIcon: 'plus',
          color: colors.accent,
          art: { src: HERO.bigsky, w: 132, h: 127, right: 12, top: -18, rotate: '-12deg' },
          onPress: () => router.push('/sell'),
        },
    {
      key: 'scan',
      title: '¿Cuánto vale el tuyo?',
      body: 'Apúntale con la cámara y te damos un precio de referencia en segundos.',
      cta: 'Tasar',
      ctaIcon: 'line-scan',
      color: '#9FE3CF',
      art: { src: HERO.jazzbass, w: 150, h: 110, right: 2, top: -18, rotate: '-34deg' },
      onPress: () => router.push('/scan'),
    },
    {
      key: 'studio',
      title: 'Para grabar en casa',
      body: `Interfaces, micrófonos, monitores y MIDI. ${studioCount} publicaciones.`,
      cta: 'Ver equipos',
      ctaIcon: 'arrow-right',
      color: '#BBD8FF',
      art: { src: HERO.mic, w: 150, h: 222, right: 18, top: -34, rotate: '-8deg' },
      onPress: () => onCategories(STUDIO),
    },
  ];

  // Mejores precios: ordenados por cuánto piden menos de lo que vale el instrumento
  const deals = useMemo(() => {
    const cats = GROUPS.find((g) => g.key === group)?.cats ?? [];
    return catalog
        .filter((l) => !cats.length || cats.includes(l.category))
        .sort((a, b) => discount(b) - discount(a))
        .slice(0, 6);
  }, [catalog, group]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottomInset }} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.delay(120).duration(800).easing(ease.out)}>
        <T style={styles.section} accessibilityRole="header">
          Para ti
        </T>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + 12}
          decelerationRate="fast"
          // el espacio de arriba deja que los instrumentos salgan de la tarjeta sin cortarse
          contentContainerStyle={{ paddingHorizontal: 22, paddingTop: ART_OUT, gap: 12 }}
        >
          {cards.map((c) => (
            <FeatureCard key={c.key} c={c} width={cardW} />
          ))}
        </ScrollView>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(220).duration(800).easing(ease.out)} style={{ marginTop: 30 }}>
        <View style={styles.sectionRow}>
          <View style={{ flex: 1 }}>
            <T style={[styles.section, { marginBottom: 2, paddingHorizontal: 0 }]} accessibilityRole="header">
              Buenos precios
            </T>
            <T v="caption" color={colors.muted}>
              Ordenados por cuánto piden menos de lo que vale
            </T>
          </View>
          <PressableScale onPress={onSeeAll} hitSlop={10} accessibilityRole="button" accessibilityLabel="Ver todo el catálogo">
            <T v="small" color={colors.textDim}>
              Ver todo
            </T>
          </PressableScale>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 22, gap: 8, paddingBottom: 8 }}>
          {GROUPS.map((g) => (
            <Chip key={g.key} label={g.label} active={group === g.key} onPress={() => setGroup(g.key)} />
          ))}
        </ScrollView>
        <View style={{ paddingHorizontal: 22, gap: 2, marginTop: 4 }}>
          {deals.map((l) => (
            <Row key={l.id} l={l} />
          ))}
          {!deals.length && (
            <T v="small" color={colors.muted} style={{ paddingVertical: 20 }}>
              Todavía no hay publicaciones de {GROUPS.find((g) => g.key === group)?.label.toLowerCase()}.
            </T>
          )}
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const CARD_H = 186;
/** Cuánto puede salir un instrumento por arriba de la tarjeta. */
const ART_OUT = 40;

/**
 * Tarjeta de acceso: título, una línea que dice qué hay, y un botón con el verbo de lo que pasa al
 * tocar. El instrumento recortado sale por arriba, como en una portada.
 */
function FeatureCard({ c, width }: { c: Card; width: number }) {
  const { fontScale } = useWindowDimensions();
  const height = Math.round(CARD_H * Math.min(1.25, Math.max(1, fontScale)));
  return (
    <PressableScale onPress={c.onPress} scaleTo={0.97} hapticOnPress="light" accessibilityRole="button" accessibilityLabel={`${c.title}. ${c.body} ${c.cta}`}>
      <View style={{ width, height }}>
        <View style={[styles.cardBg, { backgroundColor: c.color }]}>
          {/* una luz suave detrás del instrumento */}
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id={`glow-${c.key}`} cx="80%" cy="30%" rx="55%" ry="75%">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#glow-${c.key})`} />
          </Svg>
        </View>
        {/* el instrumento sale por arriba y se recorta en el borde de abajo: parece que sale de la tarjeta */}
        <View style={styles.artClip} pointerEvents="none">
          <Image
            source={c.art.src}
            contentFit="contain"
            style={[
              styles.art,
              { width: c.art.w, height: c.art.h, right: c.art.right, top: c.art.top + ART_OUT, transform: [{ rotate: c.art.rotate }] },
            ]}
          />
        </View>
        <View style={styles.cardText}>
          <View style={{ gap: 5 }}>
            <T style={styles.cardTitle} numberOfLines={2} maxFontSizeMultiplier={1.2}>
              {c.title}
            </T>
            <T style={styles.cardBody} numberOfLines={3} maxFontSizeMultiplier={1.2}>
              {c.body}
            </T>
          </View>
          <View style={styles.cta}>
            <MaterialCommunityIcons name={c.ctaIcon} size={16} color={c.color} />
            <T style={[styles.ctaText, { color: c.color }]} maxFontSizeMultiplier={1.2}>
              {c.cta}
            </T>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

function Row({ l }: { l: Listing }) {
  const pct = Math.round(discount(l) * 100);
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
      scaleTo={0.98}
      hapticOnPress="select"
      accessibilityRole="button"
      accessibilityLabel={`${listingTitle(l)}, ${arsCompact(l.price)}, ${pct >= 3 ? `${pct} por ciento menos de lo que vale` : 'precio de mercado'}, en ${l.city}`}
    >
      <View style={styles.row}>
        <View style={styles.thumb}>
          <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={24} showBrand={false} grid={false} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <T style={styles.rowTitle} numberOfLines={1}>
            {listingTitle(l)}
          </T>
          <T v="caption" color={colors.muted} numberOfLines={1}>
            {l.city}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <T style={styles.rowPrice}>{arsCompact(l.price)}</T>
          {pct >= 3 ? (
            <View style={styles.deal}>
              <T style={styles.dealText}>{pct} % menos</T>
            </View>
          ) : (
            <T v="caption" color={colors.muted}>
              Precio de mercado
            </T>
          )}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    section: { fontFamily: fonts.displayMed, fontSize: 21, letterSpacing: -0.6, color: colors.text, paddingHorizontal: 22, marginBottom: 2 },
    sectionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 22, marginBottom: 12, gap: 12 },
    cardBg: { position: 'absolute', left: 0, top: 0, bottom: 0, right: 0, borderRadius: 26, overflow: 'hidden' },
    artClip: { position: 'absolute', top: -ART_OUT, bottom: 0, right: 0, left: '40%', overflow: 'hidden', borderBottomRightRadius: 26 },
    art: { position: 'absolute' },
    // el texto ocupa el 58 % izquierdo; el resto es del instrumento
    cardText: { position: 'absolute', left: 0, top: 0, bottom: 0, right: '42%', paddingLeft: 18, paddingRight: 4, paddingTop: 18, paddingBottom: 16, justifyContent: 'space-between' },
    cardTitle: { fontFamily: fonts.bodySemi, fontSize: 18.5, lineHeight: 22, letterSpacing: -0.5, color: colors.ink },
    cardBody: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 16.5, color: 'rgba(11,11,10,0.72)' },
    cta: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      height: 36,
      paddingLeft: 12,
      paddingRight: 15,
      borderRadius: 18,
      backgroundColor: '#0B0B0A',
    },
    ctaText: { fontFamily: fonts.bodySemi, fontSize: 13.5 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 9 },
    thumb: { width: 56, height: 56, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card },
    rowTitle: { fontFamily: fonts.bodyMed, fontSize: 15.5, letterSpacing: -0.2, color: colors.text },
    rowPrice: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.3, color: colors.text, fontVariant: ['tabular-nums'] },
    deal: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: veil(0.07) },
    dealText: { fontFamily: fonts.bodyMed, fontSize: 11.5, color: colors.accentText },
  }),
);
