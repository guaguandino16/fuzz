import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Segmented, ValueRange } from '../components/blocks';
import { Pulse } from '../components/fx';
import { BoostPicker, DEFAULT_SHIPPING, NetPayout, quoteForListing, ShippingOptions } from '../components/sell';
import { SlideToConfirm } from '../components/SlideToConfirm';
import { Button, Chip, haptic, IconButton, PressableScale, T, type IconName } from '../components/ui';
import { requireAuth, useAuth } from '../lib/auth';
import { brandsFor, CATEGORIES, categoryMeta, CONDITIONS, conditionMeta, findModel, modelsFor, subcategoriesOf } from '../lib/catalog';
import { pct, pesos } from '../lib/format';
import { takePendingAnalysis, takePendingPhoto } from '../lib/handoff';
import { analyzePhotos, useRecognitionStatus, type RecognizeFail } from '../lib/recognize';
import { useCredit, useCurrency, useStore } from '../lib/store';
import { colors, ease, fonts, radius, themed, veil } from '../lib/theme';
import type { AiAnalysis, Category, Condition, Defect, Listing, ListingMode, ShippingPrefs, Valuation } from '../lib/types';
import { appraise, CURRENT_YEAR, roundArs } from '../lib/valuation';
import { Field, Success } from './publish';

/**
 * Vender con IA: fotos → análisis → revisar y publicar.
 * La IA solo propone: todo queda editable y el vendedor confirma. Sin IA, el mismo formulario
 * funciona a mano con sugerencias del catálogo.
 */
type Phase = 'photos' | 'analyzing' | 'review';

const MAX_PHOTOS = 6;
const TITLE_MAX = 70;

const FAIL_TEXT: Record<RecognizeFail, string> = {
  disabled: 'El reconocimiento por foto no está activo en esta versión. Completa los datos: te sugerimos modelos mientras escribes.',
  offline: 'No pudimos conectar con FUZZ. Revisa tu conexión y reintenta, o complétalo a mano.',
  no_credentials: 'En este teléfono no podemos reconocer la foto todavía. Complétalo a mano: te sugerimos modelos mientras escribes.',
  not_found: 'No pudimos leer la marca ni el modelo. Agrega una foto de cerca del logo o de la etiqueta, o complétalo a mano.',
  error: 'No pudimos analizar las fotos. Reintenta o complétalo a mano.',
};

const STATUS = ['Leyendo la marca y el modelo', 'Buscando en el catálogo', 'Armando el título', 'Calculando el precio sugerido'];

export default function Sell() {
  useCurrency();
  const insets = useSafeAreaInsets();
  const publish = useStore((s) => s.publish);
  const credit = useCredit();
  const pre = useLocalSearchParams<{ category?: string; brand?: string; model?: string; year?: string; condition?: string; photo?: string }>();

  // Lo que llega del escáner: la foto y, si lo hubo, el análisis completo (así no se repite).
  const [initial] = useState(() => {
    const analysis = takePendingAnalysis();
    return { photo: pre.photo === '1' ? takePendingPhoto() : null, analysis, form: analysis ? formFrom(analysis) : null };
  });
  const f0 = initial.form;
  const preCat = CATEGORIES.some((c) => c.key === pre.category) ? (pre.category as Category) : null;
  const prefilled = !!(preCat && pre.brand && pre.model);

  const [phase, setPhase] = useState<Phase>(initial.analysis || prefilled ? 'review' : 'photos');
  const [photos, setPhotos] = useState<string[]>(initial.photo ? [initial.photo] : []);
  const [analysis, setAnalysis] = useState<AiAnalysis | null>(initial.analysis);
  const [fail, setFail] = useState<RecognizeFail | null>(null);

  const [category, setCategory] = useState<Category>(f0?.category ?? preCat ?? 'guitarra');
  const [subcategory, setSubcategory] = useState(f0?.subcategory ?? '');
  const aiStatus = useRecognitionStatus();
  const aiOn = aiStatus !== 'off';
  const [brand, setBrand] = useState(f0?.brand ?? pre.brand ?? '');
  const [model, setModel] = useState(f0?.model ?? pre.model ?? '');
  const [pick, setPick] = useState(f0?.pick ?? -1); // candidato elegido; -1 = escrito a mano
  const [year, setYear] = useState(f0?.year ?? pre.year ?? '');
  const [finish, setFinish] = useState(f0?.finish ?? '');
  const [condition, setCondition] = useState<Condition>(
    f0?.condition ?? (CONDITIONS.some((c) => c.key === pre.condition) ? (pre.condition as Condition) : 'muy_bueno'),
  );
  const [defects, setDefects] = useState<Defect[]>(f0?.defects ?? []);
  const [newDefect, setNewDefect] = useState('');
  const [title, setTitle] = useState(f0?.title ?? '');
  const [titleEdited, setTitleEdited] = useState(f0?.titleEdited ?? false);
  const [description, setDescription] = useState(f0?.description ?? '');
  const [mode, setMode] = useState<ListingMode>('ambos');
  const [priceAdj, setPriceAdj] = useState(0);
  const [customPrice, setCustomPrice] = useState<number | null>(null);
  const [shipping, setShipping] = useState<ShippingPrefs>(DEFAULT_SHIPPING);
  const [boostRate, setBoostRate] = useState(0);
  const [done, setDone] = useState<Listing | null>(null);

  // Vuelca un análisis en el formulario (al terminar de analizar).
  const apply = (a: AiAnalysis) => {
    const f = formFrom(a);
    setAnalysis(a);
    setCategory(f.category);
    setSubcategory(f.subcategory);
    if (f.pick === 0) {
      setBrand(f.brand);
      setModel(f.model);
      setPick(0);
    }
    if (f.year) setYear(f.year);
    setFinish(f.finish);
    setCondition(f.condition);
    setDefects(f.defects);
    if (f.titleEdited) {
      setTitle(f.title);
      setTitleEdited(true);
    }
    setDescription(f.description);
    setCustomPrice(null);
    setPriceAdj(0);
  };

  const runAnalysis = async (uris = photos) => {
    if (!uris.length) return;
    setFail(null);
    setPhase('analyzing');
    const r = await analyzePhotos(uris);
    if (r.ok) {
      haptic.success();
      apply(r.analysis);
    } else {
      haptic.light();
      setFail(r.reason);
    }
    setPhase('review');
  };

  const yearNum = parseInt(year, 10);
  const known = !!findModel(brand, model);
  const valuation = useMemo<Valuation>(() => {
    const base = appraise({ category, brand, model, year: yearNum || CURRENT_YEAR, condition, extras: [] });
    // Modelo fuera del catálogo: el rango de la IA pesa más que la mediana de la categoría.
    if (!known && analysis && analysis.priceLow > 0 && analysis.priceHigh > 0) {
      const adj = conditionMeta(condition).factor / conditionMeta(analysis.condition).factor;
      const low = roundArs(analysis.priceLow * adj);
      const high = roundArs(analysis.priceHigh * adj);
      return { ...base, ars: roundArs((low + high) / 2), low, high, confidence: 0.62, reference: 'Estimación por las fotos y el mercado de usados' };
    }
    return base;
  }, [category, brand, model, yearNum, condition, known, analysis]);
  const price = customPrice ?? roundArs(valuation.ars * (1 + priceAdj));

  const autoTitle = [brand.trim(), model.trim(), yearNum > 1900 ? String(yearNum) : '', finish.trim() ? `· ${finish.trim()}` : '']
    .filter(Boolean)
    .join(' ')
    .slice(0, TITLE_MAX);
  const shownTitle = titleEdited ? title : autoTitle;

  const quote = useMemo(() => quoteForListing(price, category, shipping, mode === 'canje' ? 0 : boostRate), [price, category, shipping, boostRate, mode]);

  const missing = !photos.length
    ? 'Agrega al menos una foto'
    : brand.trim().length < 2 || !model.trim()
      ? 'Completa marca y modelo'
      : !(yearNum > 1900 && yearNum <= CURRENT_YEAR)
        ? 'Revisa el año'
        : shownTitle.trim().length < 4
          ? 'Escribe un título'
          : price <= 0
            ? 'Pon un precio'
            : null;

  const submit = () => {
    if (missing) return;
    if (!useAuth.getState().session) return requireAuth(submit, 'para publicar tu instrumento');
    const l = publish({
      category,
      subcategory: subcategory || undefined,
      brand,
      model,
      year: yearNum,
      condition,
      extras: [],
      photos,
      description,
      mode,
      price,
      valuation,
      title: shownTitle,
      finish,
      defects,
      boostRate: mode === 'canje' ? 0 : boostRate,
      shipping,
      aiAnalysisId: analysis?.id,
    });
    haptic.success();
    setDone(l);
  };

  const addPhotos = async (camera: boolean) => {
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.85,
      allowsMultipleSelection: !camera,
      selectionLimit: MAX_PHOTOS - photos.length,
    };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled) {
      haptic.light();
      setPhotos((p) => [...p, ...res.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
    }
  };

  if (done) return <Success listing={done} creditAfter={credit.available} />;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton
          icon={phase === 'review' && !prefilled && !initial.analysis ? 'chevron-left' : 'close'}
          onPress={() => (phase === 'review' && !prefilled && !initial.analysis ? setPhase('photos') : router.back())}
          accessibilityLabel={phase === 'review' ? 'Volver a las fotos' : 'Cerrar'}
        />
        <T v="h3">{phase === 'review' ? 'Revisa y publica' : 'Vender'}</T>
        <View style={{ width: 44 }} />
      </View>

      {phase === 'photos' && <PhotosStep photos={photos} setPhotos={setPhotos} addPhotos={addPhotos} />}
      {phase === 'analyzing' && <Analyzing photo={photos[0]} count={Math.min(photos.length, 4)} />}

      {phase === 'review' && (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 150, gap: 26 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <PhotoStrip photos={photos} onAdd={() => addPhotos(false)} onRemove={(u) => setPhotos((p) => p.filter((x) => x !== u))} />

          {analysis ? (
            <Animated.View entering={FadeInDown.duration(600).easing(ease.out)} style={styles.aiCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MaterialCommunityIcons name="creation" size={18} color={colors.accentText} />
                <T v="bodyStrong" style={{ flex: 1 }}>
                  Lo completamos con tus fotos
                </T>
                {analysis.candidates[0] && (
                  <T v="caption" color={colors.muted}>
                    {Math.round(analysis.candidates[0].confidence * 100)} % de confianza
                  </T>
                )}
              </View>
              <T v="small" color={colors.textDim}>
                Revisa cada dato antes de publicar: puedes cambiar todo.
              </T>
              {analysis.photoTips.map((t) => (
                <View key={t} style={styles.tipRow}>
                  <MaterialCommunityIcons name="camera-plus-outline" size={15} color={colors.muted} />
                  <T v="caption" color={colors.muted} style={{ flex: 1 }}>
                    {t}
                  </T>
                </View>
              ))}
            </Animated.View>
          ) : fail ? (
            <Animated.View entering={FadeIn.duration(400)} style={styles.notice} accessibilityRole="alert">
              <MaterialCommunityIcons name="information-outline" size={18} color={colors.textDim} />
              <View style={{ flex: 1, gap: 8 }}>
                <T v="small" color={colors.textDim}>
                  {FAIL_TEXT[fail]}
                </T>
                <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
                  {(fail === 'offline' || fail === 'error' || fail === 'not_found') && (
                    <PressableScale onPress={() => runAnalysis()} hapticOnPress="light">
                      <T v="label" color={colors.accentText}>
                        Reintentar
                      </T>
                    </PressableScale>
                  )}
                  {__DEV__ && (
                    <PressableScale onPress={() => apply(sampleAnalysis())} hapticOnPress="light">
                      <T v="label" color={colors.accentText}>
                        Ver con un análisis de ejemplo
                      </T>
                    </PressableScale>
                  )}
                </View>
              </View>
            </Animated.View>
          ) : null}

          {analysis && analysis.authenticityFlags.length > 0 && (
            <View style={[styles.notice, { borderColor: colors.pass }]} accessibilityRole="alert">
              <MaterialCommunityIcons name="alert-outline" size={18} color={colors.pass} />
              <View style={{ flex: 1, gap: 4 }}>
                <T v="bodyStrong">Revisa esto antes de publicar</T>
                {analysis.authenticityFlags.map((f) => (
                  <T key={f} v="small" color={colors.textDim}>
                    {f}
                  </T>
                ))}
                <T v="caption" color={colors.muted}>
                  Solo lo ves tú. Publicar una réplica como original viola los términos de FUZZ.
                </T>
              </View>
            </View>
          )}

          {/* Qué es */}
          <Section title="¿Qué es?">
            {analysis && analysis.candidates.length > 1 && (
              <View style={{ gap: 8 }}>
                {analysis.candidates.map((c, i) => {
                  const on = pick === i;
                  return (
                    <PressableScale
                      key={`${c.brand}-${c.model}`}
                      onPress={() => {
                        setPick(i);
                        setBrand(c.brand);
                        setModel(c.model);
                        const ref = findModel(c.brand, c.model);
                        if (ref) {
                          setCategory(ref.category);
                          setSubcategory(ref.sub);
                        }
                      }}
                      hapticOnPress="select"
                      scaleTo={0.98}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                    >
                      <View style={[styles.cand, on && styles.candOn]}>
                        <View style={[styles.radio, on && { borderColor: colors.accentText }]}>{on && <View style={styles.radioDot} />}</View>
                        <View style={{ flex: 1 }}>
                          <T v="bodyStrong" numberOfLines={1}>
                            {c.brand} {c.model}
                          </T>
                          <T v="caption" color={colors.muted}>
                            {Math.round(c.confidence * 100)} %{c.known ? ' · con tasación FUZZ' : ''}
                          </T>
                        </View>
                      </View>
                    </PressableScale>
                  );
                })}
              </View>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c.key}
                  label={c.plural}
                  active={category === c.key}
                  onPress={() => {
                    if (c.key !== category) setSubcategory('');
                    setCategory(c.key);
                  }}
                />
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {subcategoriesOf(category).map((sc) => (
                <Chip key={sc.key} label={sc.label} active={subcategory === sc.key} onPress={() => setSubcategory(subcategory === sc.key ? '' : sc.key)} />
              ))}
            </ScrollView>
            <Field
              label="Marca"
              value={brand}
              onChangeText={(t) => {
                setBrand(t);
                setPick(-1);
              }}
              placeholder="Ej: Fender, Gibson, Faim…"
            />
            {!known && brand.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {brandsFor(category)
                  .filter((b) => b.toLowerCase().startsWith(brand.toLowerCase()) && b.toLowerCase() !== brand.toLowerCase())
                  .slice(0, 8)
                  .map((b) => (
                    <Chip key={b} label={b} onPress={() => setBrand(b)} />
                  ))}
              </ScrollView>
            )}
            <Field
              label="Modelo"
              value={model}
              onChangeText={(t) => {
                setModel(t);
                setPick(-1);
              }}
              placeholder="Ej: Player Stratocaster"
            />
            {!known &&
              modelsFor(brand, category)
                .filter((m) => !model || m.model.toLowerCase().includes(model.toLowerCase()))
                .slice(0, 3)
                .map((m) => (
                  <PressableScale
                    key={m.model}
                    onPress={() => {
                      setModel(m.model);
                      setSubcategory(m.sub);
                    }}
                    hapticOnPress="select"
                    scaleTo={0.98}
                  >
                    <View style={styles.suggestion}>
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
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ width: 120 }}>
                <Field
                  label="Año"
                  value={year}
                  onChangeText={(t) => setYear(t.replace(/[^0-9]/g, '').slice(0, 4))}
                  placeholder={String(CURRENT_YEAR - 3)}
                  keyboardType="number-pad"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Color o acabado" value={finish} onChangeText={setFinish} placeholder="Ej: Sunburst" />
              </View>
            </View>
            {!!analysis?.era && (
              <T v="caption" color={colors.muted}>
                Época estimada: {analysis.era}
                {analysis.yearFrom && analysis.yearTo && analysis.yearFrom !== analysis.yearTo ? ` (${analysis.yearFrom}–${analysis.yearTo})` : ''}
              </T>
            )}
          </Section>

          {/* Estado */}
          <Section title="Estado">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {CONDITIONS.map((c) => (
                <Chip key={c.key} label={c.label} active={condition === c.key} onPress={() => setCondition(c.key)} />
              ))}
            </ScrollView>
            <T v="caption" color={colors.muted}>
              {conditionMeta(condition).hint}
            </T>
            {defects.length > 0 && (
              <View style={{ gap: 8 }}>
                <T v="label" color={colors.muted}>
                  Detalles que se ven en las fotos
                </T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {defects.map((d) => (
                    <Animated.View key={d.label} entering={FadeIn.duration(240)} exiting={FadeOut.duration(140)}>
                      <PressableScale
                        onPress={() => setDefects((x) => x.filter((y) => y.label !== d.label))}
                        hapticOnPress="light"
                        scaleTo={0.96}
                        accessibilityLabel={`${d.label}. Toca para quitarlo`}
                      >
                        <View style={styles.defect}>
                          <View style={[styles.sevDot, { backgroundColor: d.severity === 'importante' ? colors.pass : d.severity === 'moderado' ? '#E8A23A' : colors.info }]} />
                          <T v="small">{d.label}</T>
                          <MaterialCommunityIcons name="close" size={14} color={colors.muted} />
                        </View>
                      </PressableScale>
                    </Animated.View>
                  ))}
                </View>
              </View>
            )}
            <View style={styles.addDefect}>
              <TextInput
                value={newDefect}
                onChangeText={setNewDefect}
                placeholder="Agregar un detalle (ej: traste 12 gastado)"
                placeholderTextColor={colors.muted}
                selectionColor={colors.accent}
                style={styles.addDefectInput}
                returnKeyType="done"
                onSubmitEditing={() => {
                  const t = newDefect.trim();
                  if (t && !defects.some((d) => d.label === t)) setDefects((x) => [...x, { label: t, severity: 'leve', kind: 'cosmetico' }]);
                  setNewDefect('');
                }}
              />
            </View>
          </Section>

          {/* Publicación */}
          <Section title="Publicación">
            <View style={{ gap: 6 }}>
              <Field
                label="Título"
                value={shownTitle}
                onChangeText={(t) => {
                  setTitle(t.slice(0, TITLE_MAX));
                  setTitleEdited(true);
                }}
                placeholder="Marca, modelo, año y acabado"
              />
              <T v="caption" color={colors.muted} style={{ alignSelf: 'flex-end' }}>
                {shownTitle.length}/{TITLE_MAX}
              </T>
            </View>
            <Field
              label="Descripción"
              value={description}
              onChangeText={setDescription}
              placeholder="Cuenta su historia, mods, qué incluye, si haces envíos…"
              multiline
            />
            <View style={{ gap: 6 }}>
              <T v="label" color={colors.muted}>
                ¿Cómo lo quieres ofrecer?
              </T>
              <Segmented
                options={[
                  { key: 'ambos' as const, label: 'Venta o canje' },
                  { key: 'venta' as const, label: 'Venta' },
                  { key: 'canje' as const, label: 'Canje' },
                ]}
                value={mode}
                onChange={setMode}
              />
            </View>
          </Section>

          {/* Precio */}
          <Section title="Precio">
            <View style={styles.priceBox}>
              <T style={styles.priceSymbol}>$</T>
              <TextInput
                value={String(price).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                onChangeText={(t) => setCustomPrice(parseInt(t.replace(/\D/g, ''), 10) || 0)}
                keyboardType="number-pad"
                selectionColor={colors.accent}
                style={styles.priceInput}
                accessibilityLabel="Precio en pesos"
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[-0.1, -0.05, 0, 0.05, 0.1].map((a) => (
                <Chip
                  key={a}
                  label={a === 0 ? 'Sugerido' : pct(a)}
                  active={customPrice === null && priceAdj === a}
                  onPress={() => {
                    setCustomPrice(null);
                    setPriceAdj(a);
                  }}
                />
              ))}
            </View>
            <ValueRange valuation={valuation} price={price} />
            <T v="caption" color={colors.muted}>
              Sugerido {pesos(valuation.ars)} · {valuation.reference} · confianza {Math.round(valuation.confidence * 100)} %
            </T>
            {mode !== 'canje' && <NetPayout quote={quote} />}
          </Section>

          <Section title="Envío">
            <ShippingOptions value={shipping} onChange={setShipping} category={category} />
          </Section>

          {mode !== 'canje' && (
            <Section title="Destacar en las búsquedas">
              <BoostPicker value={boostRate} onChange={setBoostRate} price={price} />
            </Section>
          )}

          <T v="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            Publicar es gratis. Categoría: {categoryMeta(category).label}.
          </T>
        </ScrollView>
      )}

      {phase !== 'analyzing' && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {phase === 'photos' ? (
            <View style={{ gap: 10 }}>
              <Button
                title={aiOn ? 'Reconocer el modelo' : 'Continuar'}
                icon={aiOn ? 'line-scan' : 'arrow-right'}
                disabled={!photos.length}
                onPress={() => (aiOn ? runAnalysis() : (setFail(aiStatus === 'off' && process.env.EXPO_PUBLIC_FUZZ_API ? 'no_credentials' : 'disabled'), setPhase('review')))}
              />
              <PressableScale onPress={() => setPhase('review')} hapticOnPress="light" style={{ alignItems: 'center', paddingVertical: 6 }}>
                <T v="small" color={colors.textDim}>
                  Prefiero completarlo a mano
                </T>
              </PressableScale>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <SlideToConfirm label="Desliza para publicar" doneLabel="Publicando…" icon="rocket-launch-outline" disabled={!!missing} onConfirm={submit} />
              {missing && (
                <T v="caption" color={colors.muted} style={{ textAlign: 'center' }}>
                  {missing}
                </T>
              )}
            </View>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Lo que propone la IA, en la forma del formulario. */
function formFrom(a: AiAnalysis) {
  const top = a.candidates[0];
  const y = a.yearFrom && a.yearTo ? Math.round((a.yearFrom + a.yearTo) / 2) : a.yearFrom || a.yearTo;
  return {
    category: a.category,
    subcategory: a.subcategory,
    brand: top?.brand ?? '',
    model: top?.model ?? '',
    pick: top ? 0 : -1,
    year: y ? String(y) : '',
    finish: a.finish,
    condition: a.condition,
    defects: [
      ...a.defects,
      ...a.missingParts.map((p): Defect => ({ label: `Falta ${p.charAt(0).toLowerCase()}${p.slice(1)}`, severity: 'moderado', kind: 'faltante' })),
    ],
    title: a.title.slice(0, TITLE_MAX),
    titleEdited: !!a.title,
    description: a.description,
  };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <T v="h3">{title}</T>
      {children}
    </View>
  );
}

function PhotosStep({
  photos,
  setPhotos,
  addPhotos,
}: {
  photos: string[];
  setPhotos: (f: (p: string[]) => string[]) => void;
  addPhotos: (camera: boolean) => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tile = (width - 40 - 20) / 3;
  const tips: [IconName, string][] = [
    ['image-outline', 'De frente, con todo el instrumento en la foto'],
    ['magnify', 'El logo y la pala o el panel, de cerca'],
    ['flip-horizontal', 'El dorso y los detalles de uso'],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 160, gap: 22 }} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(700).easing(ease.out)} style={{ gap: 8 }}>
        <T v="h1">Saca fotos y publica en segundos</T>
        <T v="body" color={colors.textDim}>
          Reconocemos el modelo, revisamos el estado y te dejamos lista la publicación para que solo la confirmes.
        </T>
      </Animated.View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {photos.map((p, i) => (
          <Animated.View key={p} entering={FadeIn.duration(320)} exiting={FadeOut} style={[styles.tile, { width: tile, height: tile }]}>
            <Image source={{ uri: p }} style={StyleSheet.absoluteFill} contentFit="cover" />
            {i === 0 && (
              <View style={styles.coverTag}>
                <T v="caption" color="#F2F0EA">
                  Portada
                </T>
              </View>
            )}
            <PressableScale onPress={() => setPhotos((x) => x.filter((u) => u !== p))} style={styles.photoX} accessibilityLabel="Quitar foto">
              <MaterialCommunityIcons name="close" size={14} color="#fff" />
            </PressableScale>
          </Animated.View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <>
            {Platform.OS !== 'web' && (
              <PressableScale onPress={() => addPhotos(true)} accessibilityLabel="Sacar una foto">
                <View style={[styles.add, { width: tile, height: tile }]}>
                  <MaterialCommunityIcons name="camera-outline" size={28} color={colors.accentText} />
                  <T v="caption" color={colors.textDim}>
                    Cámara
                  </T>
                </View>
              </PressableScale>
            )}
            <PressableScale onPress={() => addPhotos(false)} accessibilityLabel="Elegir fotos de la galería">
              <View style={[styles.add, { width: tile, height: tile }]}>
                <MaterialCommunityIcons name="image-plus" size={28} color={colors.accentText} />
                <T v="caption" color={colors.textDim}>
                  Galería
                </T>
              </View>
            </PressableScale>
          </>
        )}
      </View>
      <View style={{ gap: 10 }}>
        <T v="label" color={colors.muted}>
          Para un mejor resultado ({photos.length}/{MAX_PHOTOS})
        </T>
        {tips.map(([icon, text]) => (
          <View key={text} style={styles.tipRow}>
            <MaterialCommunityIcons name={icon} size={18} color={colors.textDim} />
            <T v="small" color={colors.textDim} style={{ flex: 1 }}>
              {text}
            </T>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Analyzing({ photo, count }: { photo?: string; count: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % STATUS.length), 1700);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28, padding: 24 }}>
      <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}>
        <View style={StyleSheet.absoluteFill}>
          <Pulse size={220} />
        </View>
        <View style={styles.scanFrame}>{photo && <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />}</View>
      </View>
      <View style={{ alignItems: 'center', gap: 8 }} accessibilityLiveRegion="polite">
        <Animated.View key={i} entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)}>
          <T v="h3" style={{ textAlign: 'center' }}>
            {STATUS[i]}…
          </T>
        </Animated.View>
        <T v="small" color={colors.muted} style={{ textAlign: 'center' }}>
          Analizando {count === 1 ? 'tu foto' : `${count} fotos`}. Tarda unos segundos.
        </T>
      </View>
    </View>
  );
}

function PhotoStrip({ photos, onAdd, onRemove }: { photos: string[]; onAdd: () => void; onRemove: (u: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
      {photos.map((p) => (
        <View key={p} style={styles.thumb}>
          <Image source={{ uri: p }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <PressableScale onPress={() => onRemove(p)} style={styles.photoX} accessibilityLabel="Quitar foto">
            <MaterialCommunityIcons name="close" size={14} color="#fff" />
          </PressableScale>
        </View>
      ))}
      {photos.length < MAX_PHOTOS && (
        <PressableScale onPress={onAdd} accessibilityLabel="Agregar fotos">
          <View style={[styles.thumb, styles.add]}>
            <MaterialCommunityIcons name="image-plus" size={24} color={colors.accentText} />
          </View>
        </PressableScale>
      )}
    </ScrollView>
  );
}

/** Solo en desarrollo: para probar la pantalla de revisión sin credenciales de IA. */
function sampleAnalysis(): AiAnalysis {
  return {
    id: `ai_demo_${Date.now().toString(36)}`,
    found: true,
    category: 'guitarra',
    subcategory: 'solida',
    candidates: [
      { brand: 'Fender', model: 'Player Stratocaster', confidence: 0.86, known: !!findModel('Fender', 'Player Stratocaster') },
      { brand: 'Squier', model: 'Classic Vibe 60s Stratocaster', confidence: 0.09, known: !!findModel('Squier', 'Classic Vibe 60s Stratocaster') },
      { brand: 'Fender', model: 'American Performer Stratocaster', confidence: 0.05 },
    ],
    yearFrom: 2018,
    yearTo: 2021,
    era: 'serie actual (México)',
    finish: 'Polar White',
    condition: 'muy_bueno',
    defects: [
      { label: 'Rayones finos en el golpeador', severity: 'leve', area: 'golpeador', kind: 'cosmetico' },
      { label: 'Golpe chico en el canto inferior', severity: 'moderado', area: 'cuerpo', kind: 'cosmetico' },
    ],
    missingParts: ['Tapa del compartimento de resortes'],
    title: 'Fender Player Stratocaster 2019 · Polar White',
    description:
      'Fender Player Stratocaster fabricada en México, en blanco Polar White con mástil de arce.\n\nEstá en muy buen estado: tiene rayones finos en el golpeador y un golpe chico en el canto inferior, sin afectar el sonido. Falta la tapa trasera de los resortes.\n\nIdeal para quien busca una Strato confiable para tocar en vivo o grabar.',
    priceLow: 0,
    priceHigh: 0,
    photoTips: ['Saca una foto de la pala de cerca para confirmar el año'],
    authenticityFlags: [],
    model: 'ejemplo',
    photos: 1,
    createdAt: Date.now(),
  };
}

const styles = themed(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 20,
      paddingTop: 14,
      backgroundColor: colors.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    tile: { borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.card },
    thumb: { width: 76, height: 76, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.card },
    add: {
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.lineHi,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
    },
    coverTag: { position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(11,11,10,0.62)' },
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
    tipRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    scanFrame: { width: 168, height: 168, borderRadius: 42, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 2, borderColor: colors.accent },
    aiCard: {
      gap: 8,
      padding: 16,
      borderRadius: radius.lg,
      backgroundColor: 'rgba(215,255,58,0.10)',
      borderWidth: 1,
      borderColor: 'rgba(215,255,58,0.35)',
    },
    notice: {
      flexDirection: 'row',
      gap: 10,
      padding: 14,
      borderRadius: radius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
    },
    cand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: radius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
    },
    candOn: { borderColor: colors.accentText, backgroundColor: 'rgba(215,255,58,0.08)' },
    radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.lineHi, alignItems: 'center', justifyContent: 'center' },
    radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accentText },
    suggestion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 12,
      borderRadius: radius.md,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
    },
    defect: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 999,
      backgroundColor: veil(0.06),
    },
    sevDot: { width: 8, height: 8, borderRadius: 4 },
    addDefect: { borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
    addDefectInput: { height: 46, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.body, fontSize: 15 },
    priceBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 18,
      height: 72,
      borderRadius: radius.lg,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.line,
    },
    priceSymbol: { fontFamily: fonts.body, fontSize: 28, color: colors.muted },
    priceInput: { flex: 1, fontFamily: fonts.bodySemi, fontSize: 34, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  }),
);
