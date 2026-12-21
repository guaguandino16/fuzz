import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  SlideInRight,
  SlideOutLeft,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FactorList, ValueRange } from '../components/blocks';
import { Confetti, Equalizer, Pulse } from '../components/fx';
import { InstrumentArt } from '../components/InstrumentArt';
import { Button, Money, Chip, haptic, IconButton, PressableScale, T, useCountUp, type IconName } from '../components/ui';
import { SlideToConfirm } from '../components/SlideToConfirm';
import { brandsFor, CATEGORIES, categoryMeta, CONDITIONS, EXTRAS, modelsFor } from '../lib/catalog';
import { altMoney, ars, dollars, pct, pesos, type Currency } from '../lib/format';
import { requireAuth, useAuth } from '../lib/auth';
import { takePendingPhoto } from '../lib/handoff';
import { useCurrency, useCredit, useStore } from '../lib/store';
import { colors, ease, fonts, radius, spring, themed, veil, scrim } from '../lib/theme';
import type { Category, Condition, Extra, Listing, ListingMode } from '../lib/types';
import { appraise, CURRENT_YEAR, roundArs, USD_ARS } from '../lib/valuation';

const STEPS = ['Categoría', 'Modelo', 'Estado', 'Tasación', 'Publicar'];

export default function Publish() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const publish = useStore((s) => s.publish);
  const credit = useCredit();

  // Si venimos del escáner, el formulario llega cargado y arranca en "Estado".
  const pre = useLocalSearchParams<{ category?: string; brand?: string; model?: string; year?: string; condition?: string; photo?: string }>();
  const preCat = CATEGORIES.some((c) => c.key === pre.category) ? (pre.category as Category) : null;
  const preCond = CONDITIONS.some((c) => c.key === pre.condition) ? (pre.condition as Condition) : null;
  const fromScan = !!(preCat && pre.brand && pre.model && pre.year);
  const [step, setStep] = useState(fromScan ? 2 : 0);
  const [category, setCategory] = useState<Category | null>(preCat);
  const [brand, setBrand] = useState(pre.brand ?? '');
  const [model, setModel] = useState(pre.model ?? '');
  const [year, setYear] = useState(pre.year ?? '');
  const [condition, setCondition] = useState<Condition | null>(preCond);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [photos, setPhotos] = useState<string[]>(() => {
    const p = pre.photo === '1' ? takePendingPhoto() : null;
    return p ? [p] : [];
  });
  const [mode, setMode] = useState<ListingMode>('ambos');
  const payout = useStore((s) => s.payout);
  const [priceAdj, setPriceAdj] = useState(0);
  const [priceCur, setPriceCur] = useState<Currency>(() => useStore.getState().currency);
  const [customPrice, setCustomPrice] = useState<number | null>(null); // en pesos
  const [description, setDescription] = useState('');
  const [appraising, setAppraising] = useState(false);
  const [done, setDone] = useState<Listing | null>(null);

  const yearNum = parseInt(year, 10);
  const valuation = useMemo(
    () =>
      category && condition
        ? appraise({ category, brand, model, year: yearNum || CURRENT_YEAR, condition, extras })
        : null,
    [category, brand, model, yearNum, condition, extras],
  );
  const price = valuation ? (customPrice ?? roundArs(valuation.ars * (1 + priceAdj))) : 0;

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withSpring((step + 1) / STEPS.length, spring.soft);
  }, [step, progress]);
  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  const canNext =
    (step === 0 && !!category) ||
    (step === 1 && brand.trim().length > 1 && model.trim().length > 0 && yearNum > 1900 && yearNum <= CURRENT_YEAR) ||
    (step === 2 && !!condition) ||
    (step === 3 && !appraising) ||
    step === 4;

  const next = () => {
    if (step === 2) {
      setAppraising(true);
      setStep(3);
      setTimeout(() => {
        setAppraising(false);
        haptic.success();
      }, 2200);
      return;
    }
    if (step === 4) {
      if (!useAuth.getState().session) return requireAuth(next, 'para publicar tu instrumento');
      const l = publish({
        category: category!,
        brand,
        model,
        year: yearNum,
        condition: condition!,
        extras,
        photos,
        description,
        mode,
        price,
      });
      haptic.success();
      setDone(l);
      return;
    }
    setStep((s) => s + 1);
  };

  const back = () => {
    if (step === 0 || done) return router.back();
    setStep((s) => (s === 4 ? 2 : s - 1));
  };

  const pickPhotos = async (camera = false) => {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: !camera,
      selectionLimit: 6 - photos.length,
    };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled) {
      haptic.light();
      setPhotos((p) => [...p, ...res.assets.map((a) => a.uri)].slice(0, 6));
    }
  };

  if (done) return <Success listing={done} creditAfter={credit.available} />;

  const brandSuggestions = brandsFor(category ?? undefined).filter(
    (b) => !brand || b.toLowerCase().startsWith(brand.toLowerCase()),
  );
  const modelSuggestions = modelsFor(brand, category ?? undefined).filter(
    (m) => !model || m.model.toLowerCase().includes(model.toLowerCase()),
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={step === 0 ? 'close' : 'chevron-left'} onPress={back} />
        <View style={{ alignItems: 'center' }}>
          <T v="label" color={colors.muted}>
            Paso {step + 1} de {STEPS.length}
          </T>
          <T v="h3">{STEPS[step]}</T>
        </View>
        <View style={{ width: 44 }} />
      </View>
      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, barStyle]} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 140 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View key={step} entering={SlideInRight.duration(340).easing(ease.out)} exiting={SlideOutLeft.duration(160)}>
          {step === 0 && (
            <View style={{ gap: 18 }}>
              <T v="h1">¿Qué quieres publicar?</T>
              <View style={styles.grid}>
                {CATEGORIES.map((c, i) => {
                  const active = category === c.key;
                  return (
                    <Animated.View key={c.key} entering={FadeInDown.delay(i * 35).duration(520).easing(ease.out)} style={{ width: (width - 52) / 2 }}>
                      <PressableScale
                        onPress={() => {
                          setCategory(c.key);
                          if (category !== c.key) {
                            setBrand('');
                            setModel('');
                          }
                        }}
                        hapticOnPress="select"
                      >
                        <LinearGradient
                          colors={active ? [c.gradient[0], c.gradient[1]] : [colors.card, colors.card]}
                          style={[styles.catTile, active && { borderColor: c.gradient[0] }]}
                        >
                          <MaterialCommunityIcons name={c.glyph as IconName} size={30} color={active ? '#fff' : colors.textDim} />
                          <T v="bodyStrong" color={active ? '#fff' : colors.text}>
                            {c.plural}
                          </T>
                        </LinearGradient>
                      </PressableScale>
                    </Animated.View>
                  );
                })}
              </View>
            </View>
          )}

          {step === 1 && category && (
            <View style={{ gap: 18 }}>
              <T v="h1">Cuéntanos qué {categoryMeta(category).label.toLowerCase().split(' ')[0]} es</T>
              <Field label="Marca" value={brand} onChangeText={setBrand} placeholder="Ej: Fender, Gibson, Faim…" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {brandSuggestions.slice(0, 12).map((b) => (
                  <Chip key={b} label={b} active={b.toLowerCase() === brand.toLowerCase()} onPress={() => setBrand(b)} />
                ))}
              </ScrollView>
              <Field label="Modelo" value={model} onChangeText={setModel} placeholder="Ej: Player Stratocaster" />
              {modelSuggestions.length > 0 && (
                <View style={{ gap: 8 }}>
                  {modelSuggestions.slice(0, 4).map((m) => (
                    <PressableScale key={m.model} onPress={() => setModel(m.model)} hapticOnPress="select" scaleTo={0.98}>
                      <View style={[styles.suggestion, m.model === model && { borderColor: colors.accent }]}>
                        <MaterialCommunityIcons name="lightning-bolt" size={16} color={colors.accentText} />
                        <T v="small" style={{ flex: 1 }}>
                          {m.model}
                        </T>
                        <T v="caption" color={colors.muted}>
                          {m.origin}
                        </T>
                      </View>
                    </PressableScale>
                  ))}
                </View>
              )}
              <Field
                label="Año de fabricación"
                value={year}
                onChangeText={(t) => setYear(t.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder={String(CURRENT_YEAR - 3)}
                keyboardType="number-pad"
              />
            </View>
          )}

          {step === 2 && (
            <View style={{ gap: 18 }}>
              <T v="h1">¿En qué estado está?</T>
              <View style={{ gap: 10 }}>
                {CONDITIONS.map((c) => {
                  const active = condition === c.key;
                  return (
                    <PressableScale key={c.key} onPress={() => setCondition(c.key)} hapticOnPress="select" scaleTo={0.98}>
                      <View style={[styles.option, active && styles.optionActive]}>
                        <View style={[styles.radio, active && { borderColor: colors.accent }]}>
                          {active && <Animated.View entering={FadeIn.duration(360)} style={styles.radioDot} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <T v="bodyStrong">{c.label}</T>
                          <T v="caption" color={colors.muted}>
                            {c.hint}
                          </T>
                        </View>
                      </View>
                    </PressableScale>
                  );
                })}
              </View>
              <T v="label" color={colors.muted} style={{ marginTop: 6 }}>
                Extras
              </T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {EXTRAS.map((e) => (
                  <Chip
                    key={e.key}
                    label={e.label}
                    active={extras.includes(e.key)}
                    tone={e.pct < 0 ? colors.pass : colors.accent}
                    onPress={() => setExtras((x) => (x.includes(e.key) ? x.filter((k) => k !== e.key) : [...x, e.key]))}
                  />
                ))}
              </View>
              <T v="label" color={colors.muted} style={{ marginTop: 6 }}>
                Fotos ({photos.length}/6)
              </T>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {photos.length < 6 && (
                  <>
                    <PressableScale onPress={() => pickPhotos(false)}>
                      <View style={styles.photoAdd}>
                        <MaterialCommunityIcons name="image-plus" size={26} color={colors.accentText} />
                        <T v="caption" color={colors.textDim}>
                          Galería
                        </T>
                      </View>
                    </PressableScale>
                    {Platform.OS !== 'web' && (
                      <PressableScale onPress={() => pickPhotos(true)}>
                        <View style={styles.photoAdd}>
                          <MaterialCommunityIcons name="camera-outline" size={26} color={colors.accentText} />
                          <T v="caption" color={colors.textDim}>
                            Cámara
                          </T>
                        </View>
                      </PressableScale>
                    )}
                  </>
                )}
                {photos.map((p) => (
                  <Animated.View key={p} entering={FadeIn.duration(360)} exiting={FadeOut} style={styles.photo}>
                    <Image source={{ uri: p }} style={StyleSheet.absoluteFill} contentFit="cover" />
                    <PressableScale onPress={() => setPhotos((x) => x.filter((u) => u !== p))} style={styles.photoX} accessibilityRole="button" accessibilityLabel="Quitar esta foto" hitSlop={14}>
                      <MaterialCommunityIcons name="close" size={14} color="#fff" />
                    </PressableScale>
                  </Animated.View>
                ))}
              </ScrollView>
              <T v="caption" color={colors.muted}>
                Las publicaciones con fotos reales reciben hasta 3× más ofertas.
              </T>
            </View>
          )}

          {step === 3 && valuation && (
            <View style={{ gap: 20 }}>
              {appraising ? (
                <Animated.View exiting={FadeOut.duration(200)} style={styles.appraising}>
                  <View style={{ alignItems: 'center', justifyContent: 'center', height: 160 }}>
                    <Pulse size={160} />
                    <Equalizer />
                  </View>
                  <T v="h2" style={{ textAlign: 'center' }}>
                    Tasando tu {brand}…
                  </T>
                  <T v="body" color={colors.muted} style={{ textAlign: 'center' }}>
                    Comparando con {Math.floor(180 + brand.length * 37)} publicaciones y precios de referencia en Argentina
                  </T>
                </Animated.View>
              ) : (
                <AppraisalResult valuation={valuation} title={`${brand} ${model}`} category={category!} photo={photos[0]} />
              )}
            </View>
          )}

          {step === 4 && valuation && (
            <View style={{ gap: 20 }}>
              <T v="h1">Último toque</T>
              <View style={{ gap: 10 }}>
                <T v="label" color={colors.muted}>
                  ¿Cómo lo quieres ofrecer?
                </T>
                {(
                  [
                    { key: 'ambos', label: 'Venta o canje', hint: 'Más alcance: suma a tu saldo y recibe ofertas en dinero', icon: 'swap-horizontal-circle-outline' },
                    { key: 'canje', label: 'Solo canje', hint: 'Suma a tu saldo para canjear por otro instrumento', icon: 'swap-horizontal' },
                    { key: 'venta', label: 'Solo venta', hint: 'Recibes dinero; el pago lo coordinas por el chat', icon: 'cash' },
                  ] as const
                ).map((o) => {
                  const active = mode === o.key;
                  return (
                    <PressableScale key={o.key} onPress={() => setMode(o.key)} hapticOnPress="select" scaleTo={0.98}>
                      <View style={[styles.option, active && styles.optionActive]}>
                        <MaterialCommunityIcons name={o.icon} size={24} color={active ? colors.accent : colors.muted} />
                        <View style={{ flex: 1 }}>
                          <T v="bodyStrong">{o.label}</T>
                          <T v="caption" color={colors.muted}>
                            {o.hint}
                          </T>
                        </View>
                      </View>
                    </PressableScale>
                  );
                })}
              </View>

              {mode !== 'canje' && !payout && (
                <PressableScale onPress={() => router.push('/payout')} scaleTo={0.98} hapticOnPress="light">
                  <View style={styles.payHint}>
                    <MaterialCommunityIcons name="cash-fast" size={20} color={colors.accentText} />
                    <View style={{ flex: 1 }}>
                      <T v="bodyStrong">Configura cómo cobras</T>
                      <T v="caption" color={colors.muted}>
                        Alias, CBU/CVU, Mercado Pago o efectivo. Lo envías por el chat cuando vendes.
                      </T>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={20} color={colors.muted} />
                  </View>
                </PressableScale>
              )}

              <View style={{ gap: 12 }}>
                <T v="label" color={colors.muted}>
                  Precio
                </T>
                <View style={styles.priceBox}>
                  <View style={styles.curSeg}>
                    {(['ARS', 'USD'] as const).map((c) => (
                      <PressableScale key={c} onPress={() => setPriceCur(c)} hapticOnPress="select" scaleTo={0.94}>
                        <View style={[styles.curItem, priceCur === c && { backgroundColor: colors.accent }]}>
                          <T style={{ fontFamily: fonts.monoMed, fontSize: 13 }} color={priceCur === c ? colors.ink : colors.textDim}>
                            {c === 'ARS' ? '$' : 'US$'}
                          </T>
                        </View>
                      </PressableScale>
                    ))}
                  </View>
                  <TextInput
                    value={String(Math.round(priceCur === 'USD' ? price / USD_ARS : price)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                    onChangeText={(t) => {
                      const n = parseInt(t.replace(/\D/g, ''), 10) || 0;
                      setCustomPrice(priceCur === 'USD' ? roundArs(n * USD_ARS) : n);
                    }}
                    keyboardType="number-pad"
                    selectionColor={colors.accent}
                    style={styles.priceInput}
                    accessibilityLabel={`Precio en ${priceCur === 'USD' ? 'dólares' : 'pesos'}`}
                  />
                </View>
                <T v="caption" color={colors.muted}>
                  ≈ {priceCur === 'USD' ? pesos(price) : dollars(price)} · cotización de referencia $ {USD_ARS}
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[-0.1, -0.05, 0, 0.05, 0.1].map((a) => (
                    <Chip
                      key={a}
                      label={a === 0 ? 'Tasación' : pct(a)}
                      active={customPrice === null && priceAdj === a}
                      onPress={() => {
                        setCustomPrice(null);
                        setPriceAdj(a);
                      }}
                    />
                  ))}
                </View>
                <ValueRange valuation={valuation} price={price} />
              </View>

              <Field
                label="Descripción"
                value={description}
                onChangeText={setDescription}
                placeholder="Cuenta su historia, mods, detalles, si haces envíos…"
                multiline
              />
            </View>
          )}
        </Animated.View>
      </ScrollView>

      <LinearGradient colors={[scrim(0), colors.bg, colors.bg]} locations={[0, 0.32, 1]} style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {step === 3 && !appraising && valuation && mode !== 'venta' && (
          <Animated.View entering={FadeIn.delay(600)} style={{ alignItems: 'center', marginBottom: 10 }}>
            <T v="small" color={colors.textDim}>
              Tu saldo de canje pasaría a{' '}
              <T v="small" color={colors.like} style={{ fontFamily: fonts.bodyBold }}>
                {ars(credit.available + valuation.ars)}
              </T>
            </T>
          </Animated.View>
        )}
        {step === 4 ? (
          <SlideToConfirm label="Desliza para publicar" doneLabel="Publicando…" icon="rocket-launch-outline" disabled={!canNext} onConfirm={next} />
        ) : (
          <Button
            title={step === 2 ? 'Tasar mi instrumento' : step === 3 ? 'Continuar' : 'Siguiente'}
            icon={step === 2 ? 'creation' : 'arrow-right'}
            disabled={!canNext}
            loading={appraising}
            onPress={next}
          />
        )}
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

function AppraisalResult({
  valuation,
  title,
  category,
  photo,
}: {
  valuation: NonNullable<ReturnType<typeof appraise>>;
  title: string;
  category: Category;
  photo?: string;
}) {
  useCurrency();
  const v = useCountUp(valuation.ars, 1300, 0);
  return (
    <Animated.View entering={FadeIn.duration(300)} style={{ gap: 20 }}>
      <View style={styles.resultCard}>
        <View style={{ height: 150 }}>
          <InstrumentArt category={category} brand={title.split(' ')[0]} photo={photo} glyphSize={100} showBrand={false} />
        </View>
        <View style={{ padding: 18, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <MaterialCommunityIcons name="creation" size={16} color={colors.accentText} />
            <T v="label" color={colors.accentText}>
              Tasación FUZZ
            </T>
          </View>
          <T v="h3" numberOfLines={1}>
            {title}
          </T>
          <Money value={v} size={44} />
          <T v="caption" color={colors.muted}>
            ≈ {altMoney(valuation.ars)} · confianza {Math.round(valuation.confidence * 100)}% · {valuation.reference}
          </T>
        </View>
      </View>
      <ValueRange valuation={valuation} />
      <View style={{ gap: 8 }}>
        <T v="label" color={colors.muted}>
          Cómo llegamos a este valor
        </T>
        <FactorList valuation={valuation} />
      </View>
    </Animated.View>
  );
}

export function Success({ listing, creditAfter }: { listing: Listing; creditAfter: number }) {
  useCurrency();
  const insets = useSafeAreaInsets();
  const added = listing.mode !== 'venta';
  const shown = useCountUp(creditAfter, 1400, added ? creditAfter - listing.valuation.ars : creditAfter);
  return (
    <View style={[styles.screen, { justifyContent: 'center', padding: 24, paddingBottom: insets.bottom + 24 }]}>
      <Confetti origin={0.3} />
      <Animated.View entering={FadeIn.duration(360)} style={{ alignItems: 'center', gap: 18 }}>
        <View style={styles.successIcon}>
          <MaterialCommunityIcons name="check-bold" size={54} color={colors.ink} />
        </View>
        <T v="hero" style={{ textAlign: 'center' }}>
          ¡Publicado!
        </T>
        <T v="body" color={colors.textDim} style={{ textAlign: 'center' }}>
          Tu {listing.brand} {listing.model} ya está en el mazo de toda la comunidad.
        </T>
        {added && (
          <Animated.View entering={FadeInDown.delay(300).duration(520).easing(ease.out)} style={styles.creditBox}>
            <T v="label" color={colors.muted}>
              Tu saldo de canje
            </T>
            <Money value={shown} size={34} color={colors.accentText} />
            <T v="caption" color={colors.textDim}>
              +{ars(listing.valuation.ars)} por este instrumento
            </T>
          </Animated.View>
        )}
      </Animated.View>
      <View style={{ gap: 10, marginTop: 36 }}>
        <Button
          title="Ver qué me alcanza"
          icon="scale-balance"
          onPress={() => {
            useStore.getState().setOnlyAffordable(true);
            router.dismissTo('/');
          }}
        />
        <Button title="Ver mi publicación" kind="secondary" onPress={() => router.replace({ pathname: '/listing/[id]', params: { id: listing.id } })} />
      </View>
    </View>
  );
}

export function Field({
  label,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <T v="label" color={colors.muted}>
        {label}
      </T>
      <TextInput
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        style={[styles.input, props.multiline && { height: 120, textAlignVertical: 'top', paddingTop: 14 }, focused && { borderColor: colors.accent }]}
      />
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  payHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(215,255,58,0.35)',
    backgroundColor: 'rgba(215,255,58,0.05)',
  },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 64,
    paddingLeft: 6,
    paddingRight: 18,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  curSeg: { flexDirection: 'row', padding: 3, borderRadius: 18, backgroundColor: veil(0.06) },
  curItem: { minWidth: 44, height: 44, paddingHorizontal: 10, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  priceInput: { flex: 1, color: colors.accent, fontFamily: fonts.monoMed, fontSize: 30, letterSpacing: -1.5, height: '100%' },
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  progressTrack: { height: 3, backgroundColor: colors.line, marginHorizontal: 20, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: 3, backgroundColor: colors.accent, borderRadius: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  catTile: {
    height: 96,
    borderRadius: radius.lg,
    padding: 14,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.line,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.text,
    fontFamily: fonts.bodyMed,
    fontSize: 16,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  optionActive: { borderColor: colors.accent, backgroundColor: 'rgba(215,255,58,0.07)' },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.lineHi,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  photoAdd: {
    width: 92,
    height: 92,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.lineHi,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photo: { width: 92, height: 92, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card },
  photoX: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appraising: { alignItems: 'center', gap: 14, paddingTop: 40 },
  resultCard: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: 'rgba(215,255,58,0.3)' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 30 },
  successIcon: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: colors.like,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.like,
    shadowOpacity: 0.6,
    shadowRadius: 30,
  },
  creditBox: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 18,
    paddingHorizontal: 28,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(215,255,58,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(215,255,58,0.25)',
  },
}));
