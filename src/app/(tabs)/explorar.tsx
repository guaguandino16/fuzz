import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListingTile } from '../../components/blocks';
import { Button, Chip, Money, PressableScale, T, type IconName } from '../../components/ui';
import { brandsFor, CATEGORIES, categoryMeta, matchesTokens, queryTokens, searchCatalog, searchText, subLabel, subOf, type CatalogModel } from '../../lib/catalog';
import { ME } from '../../lib/seed';
import { useCredit, useCurrency, useHidden, useStore } from '../../lib/store';
import { colors, fonts, radius, themed } from '../../lib/theme';
import type { Category, Listing } from '../../lib/types';
import { USD_ARS } from '../../lib/valuation';

type Sort = 'recientes' | 'oportunidad' | 'precio_asc' | 'precio_desc';

export default function Explore() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const listings = useStore((s) => s.listings);
  const credit = useCredit();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('recientes');
  const [affordable, setAffordable] = useState(false);
  const [focused, setFocused] = useState(false);
  const [brand, setBrand] = useState<string | null>(null);
  // Grupo de categorías que llega desde Inicio (por ejemplo, "Para producir en casa").
  const [group, setGroup] = useState<{ label: string; cats: Category[] } | null>(null);
  const hidden = useHidden();
  useCurrency();

  const pickCat = (c: Category | null) => {
    setCat(c);
    setSub(null);
    setBrand(null);
    setGroup(null);
  };

  // Las tarjetas de Inicio abren Explorar ya filtrado; `t` cambia en cada toque, así se aplica de nuevo.
  // Se aplica durante el render (estado derivado), sin un efecto que vuelva a renderizar todo.
  const params = useLocalSearchParams<{ cats?: string; label?: string; affordable?: string; t?: string }>();
  const [seenT, setSeenT] = useState<string | undefined>(undefined);
  if (params.t && params.t !== seenT) {
    setSeenT(params.t);
    const cats = (params.cats ?? '').split(',').filter(Boolean) as Category[];
    setQ('');
    setSub(null);
    setBrand(null);
    setAffordable(params.affordable === '1');
    setCat(cats.length === 1 ? cats[0] : null);
    setGroup(cats.length > 1 ? { label: params.label ?? 'Selección', cats } : null);
  }

  // Lo que está a la venta (sin lo tuyo ni lo oculto), con su subcategoría y el texto de búsqueda ya armados.
  const pool = useMemo(
    () =>
      listings
        .filter((l) => l.ownerId !== ME && !hidden(l) && (l.status === 'activo' || l.status === 'reservado'))
        .map((l) => {
          const s = subOf(l);
          return { l, sub: s, text: searchText({ ...l, sub: s, extra: `${l.title ?? ''} ${l.finish ?? ''} ${l.city}` }) };
        }),
    [listings, hidden],
  );

  const countByCat = useMemo(() => {
    const m = new Map<Category, number>();
    pool.forEach(({ l }) => m.set(l.category, (m.get(l.category) ?? 0) + 1));
    return m;
  }, [pool]);

  const tokens = useMemo(() => queryTokens(q), [q]);

  const data = useMemo(() => {
    const out = pool
      .filter(
        ({ l, sub: s, text }) =>
          (!cat || l.category === cat) &&
          (!group || group.cats.includes(l.category)) &&
          (!sub || s === sub) &&
          (!brand || l.brand === brand) &&
          (!affordable || (l.mode !== 'venta' && l.price <= credit.available)) &&
          (!tokens.length || matchesTokens(text, tokens)),
      )
      .map((x) => x.l);
    return out.sort((a, b) => {
      if (sort === 'precio_asc') return a.price - b.price;
      if (sort === 'precio_desc') return b.price - a.price;
      if (sort === 'oportunidad') return a.price / a.valuation.ars - b.price / b.valuation.ars;
      // Recientes: el destacado suma hasta ~3 días de "frescura" por cada 8 %. Nunca tapa lo nuevo de verdad.
      return relevance(b) - relevance(a);
    });
  }, [pool, cat, group, sub, brand, affordable, credit.available, tokens, sort]);

  // Marcas: con categoría elegida salen del catálogo (aunque nadie haya publicado todavía); si no, las más publicadas.
  const brands = useMemo(() => {
    const count = new Map<string, number>();
    pool
      .filter(
        ({ l, sub: s, text }) =>
          (!cat || l.category === cat) && (!group || group.cats.includes(l.category)) && (!sub || s === sub) && (!tokens.length || matchesTokens(text, tokens)),
      )
      .forEach(({ l }) => count.set(l.brand, (count.get(l.brand) ?? 0) + 1));
    const names = cat && !tokens.length ? [...new Set([...count.keys(), ...brandsFor(cat, sub ?? undefined)])] : [...count.keys()];
    return names
      .map((b) => [b, count.get(b) ?? 0] as const)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, cat ? 30 : 12);
  }, [pool, cat, group, sub, tokens]);

  // Modelos del catálogo que coinciden con la búsqueda, con cuántas publicaciones hay de cada uno.
  const models = useMemo(() => {
    if (!tokens.length) return [];
    // Primero los que tienen publicaciones; después el resto en el orden de relevancia del catálogo.
    return searchCatalog(q, { category: cat, sub, brand, limit: 24 })
      .map((m, i) => ({ m, i, n: pool.filter(({ l }) => l.brand === m.brand && l.model === m.model).length }))
      .sort((a, b) => Number(b.n > 0) - Number(a.n > 0) || a.i - b.i)
      .slice(0, 6);
  }, [q, tokens, cat, sub, brand, pool]);

  const tileW = (width - 20 * 2 - 14) / 2;
  const meta = cat ? categoryMeta(cat) : null;
  const browsing = !cat && !group && !tokens.length && !brand;

  const sellThis = (m?: CatalogModel) =>
    router.push({
      pathname: '/sell',
      params: m ? { category: m.category, brand: m.brand, model: m.model } : cat ? { category: cat, ...(brand ? { brand } : {}) } : {},
    });

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 6 }]}>
      <View style={{ paddingHorizontal: 20, gap: 14 }}>
        <T v="h1">Explorar</T>
        <View style={[styles.search, focused && { borderColor: colors.accent }]}>
          <MaterialCommunityIcons name="magnify" size={20} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Busca marca, modelo, tipo o ciudad"
            placeholderTextColor={colors.muted}
            selectionColor={colors.accent}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {!!q && <MaterialCommunityIcons name="close-circle" size={18} color={colors.muted} onPress={() => setQ('')} accessibilityLabel="Borrar búsqueda" />}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.chips}>
        <Chip label="Todo" active={!cat && !group} onPress={() => pickCat(null)} />
        {group && <Chip label={group.label} icon="close" active onPress={() => setGroup(null)} />}
        {CATEGORIES.map((c) => (
          <Chip key={c.key} label={c.plural} active={cat === c.key} onPress={() => pickCat(cat === c.key ? null : c.key)} />
        ))}
      </ScrollView>
      {meta && (
        <Animated.View entering={FadeIn.duration(300)}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowSm} contentContainerStyle={[styles.chips, { paddingTop: 0 }]}>
            {meta.subs.map((s) => (
              <Chip
                key={s.key}
                label={s.label}
                tone={colors.info}
                active={sub === s.key}
                onPress={() => {
                  setSub(sub === s.key ? null : s.key);
                  setBrand(null);
                }}
              />
            ))}
          </ScrollView>
        </Animated.View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowSm} contentContainerStyle={[styles.chips, { paddingTop: 0 }]}>
        <Chip label="Me alcanza" icon="scale-balance" tone={colors.like} active={affordable} onPress={() => setAffordable(!affordable)} />
        <Chip label="Recientes" icon="clock-outline" active={sort === 'recientes'} onPress={() => setSort('recientes')} tone={colors.info} />
        <Chip label="Oportunidades" icon="fire" active={sort === 'oportunidad'} onPress={() => setSort('oportunidad')} tone={colors.info} />
        <Chip label="Menor precio" icon="sort-ascending" active={sort === 'precio_asc'} onPress={() => setSort('precio_asc')} tone={colors.info} />
        <Chip label="Mayor precio" icon="sort-descending" active={sort === 'precio_desc'} onPress={() => setSort('precio_desc')} tone={colors.info} />
      </ScrollView>

      <FlatList
        data={data}
        key={`${cat}-${sub}-${sort}-${affordable}-${brand}`}
        numColumns={2}
        keyExtractor={(l) => l.id}
        columnWrapperStyle={{ gap: 14, paddingHorizontal: 20 }}
        contentContainerStyle={{ gap: 22, paddingTop: 4, paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 18 }}>
            {browsing && (
              <View style={{ gap: 10 }}>
                <T v="label" color={colors.muted} style={{ paddingHorizontal: 20 }}>
                  Categorías
                </T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
                  {CATEGORIES.map((c) => (
                    <CategoryTile key={c.key} glyph={c.glyph as IconName} label={c.plural} gradient={c.gradient} count={countByCat.get(c.key) ?? 0} onPress={() => pickCat(c.key)} />
                  ))}
                </ScrollView>
              </View>
            )}

            {brands.length > 1 && (
              <View style={{ gap: 10 }}>
                <T v="label" color={colors.muted} style={{ paddingHorizontal: 20 }}>
                  {cat ? 'Marcas' : 'Marcas sugeridas'}
                </T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
                  {brands.map(([b, n]) => {
                    const on = brand === b;
                    return (
                      <PressableScale key={b} onPress={() => setBrand(on ? null : b)} hapticOnPress="select" scaleTo={0.94} accessibilityRole="button" accessibilityState={{ selected: on }}>
                        <View style={[styles.brand, on && { backgroundColor: colors.text, borderColor: colors.text }]}>
                          <T style={styles.brandName} color={on ? colors.ink : n ? colors.text : colors.textDim}>
                            {b}
                          </T>
                          {n > 0 && (
                            <T v="caption" color={on ? colors.ink : colors.muted}>
                              {n}
                            </T>
                          )}
                        </View>
                      </PressableScale>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {models.length > 0 && (
              <View style={{ gap: 10, paddingHorizontal: 20 }}>
                <T v="label" color={colors.muted}>
                  Modelos
                </T>
                <View style={styles.models}>
                  {models.map(({ m, n }, i) => (
                    <PressableScale
                      key={`${m.brand}|${m.model}`}
                      onPress={() => (n ? setQ(`${m.brand} ${m.model}`) : sellThis(m))}
                      hapticOnPress="select"
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.brand} ${m.model}. ${n ? `${n} publicados` : 'Nadie lo publicó todavía. Toca para publicar el tuyo'}`}
                    >
                      <View style={[styles.modelRow, i > 0 && styles.modelLine]}>
                        <View style={styles.modelIcon}>
                          <MaterialCommunityIcons name={categoryMeta(m.category).glyph as IconName} size={18} color={colors.text} />
                        </View>
                        <View style={{ flex: 1, gap: 1 }}>
                          <T v="caption" color={colors.muted} numberOfLines={1}>
                            {m.brand}
                          </T>
                          <T v="bodyStrong" numberOfLines={1}>
                            {m.model}
                          </T>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <T v="caption" color={colors.muted} numberOfLines={1}>
                              {subLabel(m.category, m.sub)} · nuevo ≈
                            </T>
                            <Money value={m.usd * USD_ARS} compact size={12} color={colors.muted} weight="light" />
                          </View>
                        </View>
                        <T v="caption" color={n ? colors.accentText : colors.textDim}>
                          {n ? `${n} en venta` : 'Publicar'}
                        </T>
                      </View>
                    </PressableScale>
                  ))}
                </View>
              </View>
            )}

            <T v="caption" color={colors.muted} style={{ paddingHorizontal: 20 }}>
              {data.length} {data.length === 1 ? 'publicación' : 'publicaciones'}
              {meta ? ` · ${sub ? subLabel(meta.key, sub) : meta.plural}` : ''}
              {brand ? ` · ${brand}` : ''}
            </T>
          </View>
        }
        ListEmptyComponent={
          <Animated.View entering={FadeIn} style={styles.empty}>
            <MaterialCommunityIcons name="text-search" size={36} color={colors.muted} />
            <T v="bodyStrong" style={{ textAlign: 'center' }}>
              Todavía nadie publicó esto.
            </T>
            <T v="small" color={colors.muted} style={{ textAlign: 'center' }}>
              Prueba con menos filtros u otra palabra. Si tienes uno, publícalo: es gratis y te tasamos el precio.
            </T>
            <Button title="Publicar el mío" icon="plus" kind="secondary" size="md" onPress={() => sellThis(models[0]?.m)} />
          </Animated.View>
        }
        renderItem={({ item, index }) => (
          <ListingTile
            item={item}
            index={index}
            width={tileW}
            credit={credit.available}
            onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id } })}
          />
        )}
      />
    </View>
  );
}

function CategoryTile({ glyph, label, gradient, count, onPress }: { glyph: IconName; label: string; gradient: [string, string, string]; count: number; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} hapticOnPress="select" scaleTo={0.95} accessibilityRole="button" accessibilityLabel={`${label}, ${count} publicaciones`}>
      <LinearGradient colors={[gradient[1], gradient[2]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
        <View style={[styles.tileGlow, { backgroundColor: gradient[0] }]} />
        <MaterialCommunityIcons name={glyph} size={22} color="#FFFFFF" />
        <View>
          <T style={styles.tileLabel} color="#FFFFFF" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {label}
          </T>
          <T v="caption" color="rgba(255,255,255,0.72)">
            {count ? `${count} en venta` : 'Explorar'}
          </T>
        </View>
      </LinearGradient>
    </PressableScale>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.bodyMed, fontSize: 15, height: '100%' },
  row: { flexGrow: 0, flexShrink: 0, height: 60 },
  rowSm: { flexGrow: 0, flexShrink: 0, height: 48 },
  brand: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  brandName: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.3 },
  chips: { paddingHorizontal: 20, gap: 8, paddingVertical: 12, alignItems: 'center' },
  tile: { width: 128, height: 104, borderRadius: radius.md, padding: 14, justifyContent: 'space-between', overflow: 'hidden' },
  tileGlow: { position: 'absolute', width: 120, height: 120, borderRadius: 60, top: -60, right: -50, opacity: 0.55 },
  tileLabel: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.3 },
  models: { borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  modelLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  modelIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  empty: { alignItems: 'center', paddingTop: 40, paddingHorizontal: 32, gap: 10 },
}));

const BOOST_DAY_MS = 24 * 3600_000;
function relevance(l: Pick<Listing, 'createdAt' | 'boostRate'>) {
  return l.createdAt + ((l.boostRate ?? 0) / 0.08) * 3 * BOOST_DAY_MS;
}
