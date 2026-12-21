import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, SlideInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { InstrumentArt } from '../components/InstrumentArt';
import { Money, Button, haptic, IconButton, PressableScale, Sheet, T, useCountUp } from '../components/ui';
import { CATALOG, categoryMeta, CONDITIONS, type CatalogModel } from '../lib/catalog';
import { ars, arsCompact } from '../lib/format';
import { setPendingAnalysis, setPendingPhoto } from '../lib/handoff';
import { needsAiConsent, recognitionEnabled, recognizePhoto, useRecognitionStatus, type Recognition, type RecognizeFail, type RecognizeHint } from '../lib/recognize';
import { listingTitle, useCurrency, useCredit, useStore } from '../lib/store';
import { ME } from '../lib/seed';
import { tradeSuggestions } from '../lib/suggest';
import { colors, ease, fonts, radius, scrim, themed, veil } from '../lib/theme';
import type { Category, Condition } from '../lib/types';
import { appraise, CURRENT_YEAR } from '../lib/valuation';
import { WaveLoader } from '../components/FuzzMark';
import { liveAvailable, LiveChip, ScanOverlay, useLiveRecognition, type Live } from '../components/LiveScan';

type Phase = 'camera' | 'analyzing' | 'confirm' | 'result';
type Shot = { uri: string; base64?: string; mediaType: string };
type Pick = { category: Category; brand: string; model: string; year: number; condition: Condition };
/** 0 preparando la foto · 1 reconociendo · 2 calculando el valor · 3 listo */
type Stage = 0 | 1 | 2 | 3;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Scan() {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>('camera');
  const [stage, setStage] = useState<Stage>(0);
  const [shot, setShot] = useState<Shot | null>(null);
  const [rec, setRec] = useState<Recognition | null>(null);
  const [fail, setFail] = useState<RecognizeFail | null>(null);
  const [hint, setHint] = useState<RecognizeHint | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);

  const aiConsent = useStore((st) => st.aiConsent);
  const setAiConsent = useStore((st) => st.setAiConsent);
  const [askAi, setAskAi] = useState<Shot | null>(null);

  const aiStatus = useRecognitionStatus();

  const analyze = async (s: Shot, consented = aiConsent) => {
    if (!recognitionEnabled || aiStatus === 'off') {
      setShot(s);
      setFail(recognitionEnabled ? 'no_credentials' : 'disabled');
      return setPhase('confirm');
    }
    // Solo si la foto tiene que salir del teléfono (sin reconocimiento local) pedimos permiso antes.
    if (needsAiConsent && !consented) return setAskAi(s);
    setShot(s);
    setRec(null);
    setFail(null);
    setHint(null);
    setStage(0);
    setPhase('analyzing');
    haptic.medium();
    const minWait = wait(1800);
    setStage(1);
    const r = await recognizePhoto(s.uri, s.base64, s.mediaType);
    setStage(2);
    await minWait;
    await wait(500);
    setStage(3);
    await wait(350);
    if (r.ok) {
      setRec(r.rec);
      setPick({ category: r.rec.category, brand: r.rec.brand, model: r.rec.model, year: r.rec.year, condition: r.rec.condition });
      haptic.success();
      setPhase('result');
    } else {
      setFail(r.reason);
      setHint(r.hint ?? null);
      haptic.warn();
      setPhase('confirm');
    }
  };

  const canUseCamera = !!perm?.granted;
  // Mientras apuntas, el teléfono va leyendo la imagen (Apple Vision, sin enviar nada).
  const { live, hold } = useLiveRecognition(cam, phase === 'camera' && ready && canUseCamera);

  const capture = async () => {
    if (!cam.current || !ready) return;
    haptic.heavy();
    await hold(); // espera la lectura en vivo en curso: la cámara saca una foto por vez
    // En el teléfono la foto se achica antes de mandarla; en la web no hay manipulador y va en base64.
    const p = await cam.current.takePictureAsync({ base64: Platform.OS === 'web', quality: 0.8 });
    if (p) analyze({ uri: p.uri, base64: p.base64, mediaType: 'image/jpeg' });
  };

  const fromGallery = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: Platform.OS === 'web' });
    const a = r.assets?.[0];
    if (!r.canceled && a) analyze({ uri: a.uri, base64: a.base64 ?? undefined, mediaType: a.mimeType ?? 'image/jpeg' });
  };

  const restart = () => {
    setShot(null);
    setRec(null);
    setFail(null);
    setPick(null);
    setPhase('camera');
  };

  return (
    <View style={styles.screen}>
      <Sheet
        visible={!!askAi}
        onClose={() => setAskAi(null)}
        title="¿Enviar la foto para reconocerla?"
        body="En este teléfono no podemos reconocerla sin conexión, así que enviamos esta foto a nuestro servidor para leer la marca y el modelo. No la guardamos ni la usamos para nada más."
        options={[
          {
            label: 'Sí, enviarla',
            icon: 'creation',
            tone: colors.accent,
            onPress: () => {
              const s = askAi;
              setAiConsent(true);
              if (s) analyze(s, true);
            },
          },
          {
            label: 'No, lo elijo yo',
            icon: 'gesture-tap',
            onPress: () => {
              if (askAi) setShot({ ...askAi, base64: undefined });
              setFail(null);
              setPhase('confirm');
            },
          },
        ]}
      />

      {/* Barra superior */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="close" onPress={() => router.back()} bg={veil(0.08)} accessibilityLabel="Cerrar" />
        {phase === 'result' || phase === 'confirm' ? (
          <IconButton icon="camera-retake-outline" onPress={restart} bg={veil(0.08)} accessibilityLabel="Tomar otra foto" />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {phase === 'camera' && (
        <CameraPhase
          insets={insets}
          cam={cam}
          onReady={() => setReady(true)}
          canUseCamera={canUseCamera}
          live={live}
          askable={perm?.canAskAgain !== false}
          onAsk={requestPerm}
          onCapture={capture}
          onGallery={fromGallery}
          onManual={() => {
            setFail(null);
            setPhase('confirm');
          }}
        />
      )}
      {phase === 'analyzing' && shot && <AnalyzingPhase insets={insets} photo={shot.uri} stage={stage} />}
      {phase === 'confirm' && (
        <ConfirmPhase
          insets={insets}
          fail={fail}
          hint={hint}
          photo={shot?.uri}
          onRetry={restart}
          onPick={(m) => {
            haptic.select();
            setPick({ category: m.category, brand: m.brand, model: m.model, year: CURRENT_YEAR - 4, condition: 'muy_bueno' });
            setPhase('result');
          }}
        />
      )}
      {phase === 'result' && pick && (
        <ResultPhase
          insets={insets}
          pick={pick}
          setPick={setPick}
          rec={rec}
          photo={shot?.uri}
          onChangeModel={() => {
            setFail(null);
            setPhase('confirm');
          }}
          onRestart={restart}
        />
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Piezas comunes                                                      */
/* ------------------------------------------------------------------ */

/** Título en dos tonos: la idea en color pleno y la segunda línea apagada. */
function Headline({ a, b }: { a: string; b: string }) {
  return (
    <T style={styles.headline} accessibilityRole="header">
      {a}
      {'\n'}
      <T style={[styles.headline, { color: colors.muted }]}>{b}</T>
    </T>
  );
}

const frameSize = (width: number) => Math.min(width - 64, 380);
const frameRadius = (s: number) => Math.round(s * 0.22);

/** Ventana con esquinas muy redondeadas para la cámara o la foto. */
function Frame({ size, children }: { size: number; children?: ReactNode }) {
  return <View style={[styles.frame, { width: size, height: size, borderRadius: frameRadius(size) }]}>{children}</View>;
}

/* ------------------------------------------------------------------ */
/* Cámara                                                              */
/* ------------------------------------------------------------------ */

function CameraPhase({
  insets,
  cam,
  onReady,
  canUseCamera,
  askable,
  onAsk,
  onCapture,
  onGallery,
  onManual,
  live,
}: {
  insets: { top: number; bottom: number };
  live: Live;
  cam: RefObject<CameraView | null>;
  onReady: () => void;
  canUseCamera: boolean;
  askable: boolean;
  onAsk: () => void;
  onCapture: () => void;
  onGallery: () => void;
  onManual: () => void;
}) {
  const { width } = useWindowDimensions();
  const size = frameSize(width);
  return (
    <Animated.View entering={FadeIn.duration(400)} style={[styles.fill, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 20 }]}>
      <View style={styles.headBox}>
        <Headline a="Una foto de tu instrumento," b="y te decimos cuánto vale" />
      </View>

      <View style={styles.middle}>
        <Frame size={size}>
          {canUseCamera ? (
            <>
              <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" onCameraReady={onReady} animateShutter={false} />
              <ScanOverlay size={size} radius={frameRadius(size)} locked={live.kind === 'model'} />
            </>
          ) : (
            <View style={styles.noCam}>
              <MaterialCommunityIcons name="camera-outline" size={30} color={colors.textDim} />
              <T v="small" color={colors.textDim} style={{ textAlign: 'center' }}>
                {askable ? 'FUZZ necesita la cámara para reconocer tu instrumento.' : 'La cámara está bloqueada. Actívala en Ajustes o sube una foto.'}
              </T>
              {askable && <Button title="Activar cámara" size="sm" icon="camera" onPress={onAsk} />}
            </View>
          )}
        </Frame>
        {canUseCamera && liveAvailable ? (
          <LiveChip live={live} onPress={onCapture} />
        ) : (
          <T v="small" color={colors.muted} style={{ textAlign: 'center' }}>
            Que se vea entero y con buena luz
          </T>
        )}
      </View>

      <View style={styles.shutterRow}>
        <PressableScale onPress={onGallery} accessibilityLabel="Elegir una foto de la galería" style={styles.sideBtn}>
          <MaterialCommunityIcons name="image-outline" size={20} color={colors.text} />
          <T v="small" color={colors.textDim}>
            Galería
          </T>
        </PressableScale>
        <PressableScale onPress={onCapture} disabled={!canUseCamera} hapticOnPress={null} accessibilityLabel="Tomar foto">
          <View style={[styles.shutterRing, !canUseCamera && { opacity: 0.35 }]}>
            <View style={styles.shutter} />
          </View>
        </PressableScale>
        <PressableScale onPress={onManual} accessibilityLabel="Elegir el modelo de una lista" style={styles.sideBtn}>
          <MaterialCommunityIcons name="format-list-bulleted" size={20} color={colors.text} />
          <T v="small" color={colors.textDim}>
            Elegir
          </T>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* Analizando                                                          */
/* ------------------------------------------------------------------ */

const TICKS = 112;

/** Marcas repartidas sobre el contorno de un rectángulo redondeado (centro en 0,0). */
function ticksAround(size: number, r: number, pad: number) {
  const h = size / 2 + pad;
  const rc = r + pad;
  const s = h - rc; // medio lado recto
  const straight = 2 * s;
  const arc = (Math.PI * rc) / 2;
  const P = 4 * straight + 4 * arc;
  const at = (d: number) => {
    // recorrido en sentido horario desde arriba al centro
    let x = d;
    const seg: [number, (t: number) => [number, number, number]][] = [
      [s, (t) => [t, -h, -Math.PI / 2]],
      [arc, (t) => { const a = -Math.PI / 2 + t / rc; return [s + rc * Math.cos(a), -s + rc * Math.sin(a), a]; }],
      [straight, (t) => [h, -s + t, 0]],
      [arc, (t) => { const a = t / rc; return [s + rc * Math.cos(a), s + rc * Math.sin(a), a]; }],
      [straight, (t) => [s - t, h, Math.PI / 2]],
      [arc, (t) => { const a = Math.PI / 2 + t / rc; return [-s + rc * Math.cos(a), s + rc * Math.sin(a), a]; }],
      [straight, (t) => [-h, s - t, Math.PI]],
      [arc, (t) => { const a = Math.PI + t / rc; return [-s + rc * Math.cos(a), -s + rc * Math.sin(a), a]; }],
      [s, (t) => [-s + t, -h, -Math.PI / 2]],
    ];
    for (const [len, f] of seg) {
      if (x <= len) return f(x);
      x -= len;
    }
    return seg[seg.length - 1][1](s);
  };
  return Array.from({ length: TICKS }, (_, i) => at((i * P) / TICKS));
}

const STAGES = ['Foto lista', 'Instrumento', 'Valor'];
const STAGE_TEXT = ['Preparando la foto', 'Buscando marca y modelo', 'Calculando el valor', 'Listo'];

function AnalyzingPhase({ insets, photo, stage }: { insets: { top: number; bottom: number }; photo: string; stage: Stage }) {
  const { width } = useWindowDimensions();
  const size = frameSize(width) - 24;
  const pad = 16;
  const ticks = useMemo(() => ticksAround(size, frameRadius(size), pad), [size]);

  // Avance de las marcas: sigue la etapa real y, mientras espera al servidor, avanza despacio.
  const [p, setP] = useState(0);
  const target = stage === 0 ? 0.18 : stage === 1 ? 0.82 : 1;
  useEffect(() => {
    const id = setInterval(() => {
      setP((v) => {
        const goal = target;
        const step = stage === 1 ? 0.006 : 0.05; // reconocer puede tardar: avance lento y constante
        return Math.min(goal, v + Math.max(step, (goal - v) * 0.08));
      });
    }, 60);
    return () => clearInterval(id);
  }, [target, stage]);
  const lit = Math.round(p * TICKS);

  return (
    <Animated.View entering={FadeIn.duration(350)} exiting={FadeOut.duration(250)} style={[styles.fill, { paddingTop: insets.top + 64, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.headBox}>
        <Headline a="Analizando tu instrumento," b="tarda unos segundos" />
      </View>

      <View style={styles.middle}>
        <View style={{ width: size + pad * 2 + 20, height: size + pad * 2 + 20, alignItems: 'center', justifyContent: 'center' }}>
          {ticks.map(([x, y, a], i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                width: 2,
                height: 9,
                borderRadius: 1,
                left: size / 2 + pad + 10 + x - 1,
                top: size / 2 + pad + 10 + y - 4.5,
                backgroundColor: i < lit ? colors.accentText : veil(0.16),
                transform: [{ rotate: `${a + Math.PI / 2}rad` }],
              }}
            />
          ))}
          <Frame size={size}>
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Frame>
        </View>
        <T v="small" color={colors.textDim} style={{ textAlign: 'center', fontVariant: ['tabular-nums'] }} accessibilityLiveRegion="polite">
          <T v="small" style={{ fontFamily: fonts.bodySemi }}>
            {Math.round(p * 100)} %
          </T>
          {'  ·  '}
          {STAGE_TEXT[stage]}
        </T>
      </View>

      <View style={styles.checks}>
        {STAGES.map((label, i) => {
          const done = stage > i;
          const active = stage === i;
          return (
            <View key={label} style={styles.check} accessibilityLabel={`${label}: ${done ? 'listo' : active ? 'en curso' : 'pendiente'}`}>
              <View style={{ height: 22, justifyContent: 'center' }}>
                {done ? (
                  <MaterialCommunityIcons name="check" size={20} color={colors.accentText} />
                ) : active ? (
                  <WaveLoader width={22} color={colors.muted} label={label} />
                ) : (
                  <View style={styles.checkDot} />
                )}
              </View>
              <T v="caption" color={done || active ? colors.text : colors.muted}>
                {label}
              </T>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmar modelo                                                    */
/* ------------------------------------------------------------------ */

const FAIL_TEXT: Record<RecognizeFail, string> = {
  not_found: 'No pudimos leer la marca ni el modelo. Prueba con una foto de cerca del logo o de la etiqueta, o elígelo de la lista.',
  no_credentials: 'El reconocimiento automático no está configurado en el servidor. Elige el modelo y te lo tasamos igual.',
  offline: 'No pudimos conectar con el servidor de reconocimiento. Revisa que el teléfono esté en la misma red Wi-Fi, o elige el modelo de la lista.',
  error: 'Algo falló al reconocer la foto. Prueba de nuevo o elige el modelo de la lista.',
  disabled: 'El reconocimiento automático no está disponible en esta versión. Elige el modelo y te lo tasamos con tu foto.',
};

function ConfirmPhase({
  insets,
  fail,
  hint,
  photo,
  onRetry,
  onPick,
}: {
  insets: { top: number; bottom: number };
  fail: RecognizeFail | null;
  hint?: RecognizeHint | null;
  photo?: string;
  onRetry: () => void;
  onPick: (m: CatalogModel) => void;
}) {
  const [q, setQ] = useState('');
  // lo que sí se vio en la foto (la marca o la forma) ordena la lista antes de que escribas
  const hintCat = hint?.category ?? null;
  const hintBrand = hint?.brand ?? null;
  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (n) return CATALOG.filter((m) => `${m.brand} ${m.model} ${categoryMeta(m.category).label}`.toLowerCase().includes(n)).slice(0, 40);
    const score = (m: CatalogModel) => (hintBrand && m.brand === hintBrand ? 2 : 0) + (hintCat && m.category === hintCat ? 1 : 0);
    return (hintCat || hintBrand ? [...CATALOG].sort((a, b) => score(b) - score(a)) : CATALOG).slice(0, 40);
  }, [q, hintCat, hintBrand]);
  const seenText = hintBrand
    ? `Leímos «${hintBrand}», pero no el modelo. Elígelo de la lista.`
    : hintCat
      ? `Parece ${categoryMeta(hintCat).label.toLowerCase()}, pero no pudimos leer la marca. Una foto de cerca del logo ayuda.`
      : null;
  return (
    <Animated.View entering={SlideInDown.duration(600).easing(ease.out)} style={[styles.sheet, { top: insets.top + 64 }]}>
      <View style={{ paddingHorizontal: 22, gap: 12 }}>
        <Headline a="¿Qué instrumento es?" b="Búscalo y te decimos cuánto vale" />
        {fail && (
          <View style={styles.failBox} accessibilityRole="alert">
            {photo ? <Image source={{ uri: photo }} style={styles.failThumb} contentFit="cover" /> : null}
            <View style={{ flex: 1, gap: 8 }}>
              <T v="small" color={colors.text}>
                {fail === 'not_found' && seenText ? seenText : FAIL_TEXT[fail]}
              </T>
              {fail !== 'disabled' && fail !== 'no_credentials' && (
                <PressableScale onPress={onRetry} accessibilityRole="button">
                  <T v="small" color={colors.accentText} style={{ fontFamily: fonts.bodySemi }}>
                    Tomar otra foto
                  </T>
                </PressableScale>
              )}
            </View>
          </View>
        )}
      </View>
      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Marca o modelo: Fender, Korg, Strymon…"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          autoCorrect={false}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
        {results.map((m) => (
          <PressableScale key={`${m.brand}-${m.model}`} onPress={() => onPick(m)} scaleTo={0.98} hapticOnPress={null}>
            <View style={styles.modelRow}>
              <View style={styles.modelArt}>
                <InstrumentArt category={m.category} brand={m.brand} glyphSize={26} showBrand={false} grid={false} />
              </View>
              <View style={{ flex: 1 }}>
                <T v="bodyStrong" numberOfLines={1}>
                  <T v="bodyStrong" color={colors.textDim}>
                    {m.brand}
                  </T>{' '}
                  {m.model}
                </T>
                <T v="caption" color={colors.muted}>
                  {categoryMeta(m.category).label}
                </T>
              </View>
              <MaterialCommunityIcons name="arrow-top-right" size={18} color={colors.textDim} />
            </View>
          </PressableScale>
        ))}
        {!results.length && (
          <T v="small" color={colors.muted} style={{ textAlign: 'center', marginTop: 20 }}>
            Todavía no está en el catálogo. Prueba solo con la marca.
          </T>
        )}
      </ScrollView>
    </Animated.View>
  );
}

/* ------------------------------------------------------------------ */
/* Resultado                                                           */
/* ------------------------------------------------------------------ */

function ResultPhase({
  insets,
  pick,
  setPick,
  rec,
  photo,
  onChangeModel,
  onRestart,
}: {
  insets: { top: number; bottom: number };
  pick: Pick;
  setPick: (p: Pick) => void;
  rec: Recognition | null;
  photo?: string;
  onChangeModel: () => void;
  onRestart: () => void;
}) {
  useCurrency();
  const listings = useStore((s) => s.listings);
  const credit = useCredit();
  const setOnlyAffordable = useStore((s) => s.setOnlyAffordable);
  const valuation = useMemo(() => appraise({ ...pick, extras: [] }), [pick]);
  const shown = useCountUp(valuation.ars, 1400, 0);
  const suggestions = useMemo(() => tradeSuggestions(valuation.ars, listings, pick), [valuation.ars, listings, pick]);
  const reachAfter = useMemo(
    () => listings.filter((l) => l.ownerId !== ME && l.status === 'activo' && l.mode !== 'venta' && l.price <= credit.available + valuation.ars).length,
    [listings, credit.available, valuation.ars],
  );
  const conf = rec ? Math.round(rec.confidence * 100) : null;

  const publish = () => {
    setPendingPhoto(photo ?? null);
    // Si el modelo elegido es el que reconoció la IA, el análisis completo pasa al formulario.
    const a = rec?.analysis;
    setPendingAnalysis(a && a.candidates[0] && a.candidates[0].brand === pick.brand && a.candidates[0].model === pick.model ? a : null);
    router.replace({
      pathname: '/sell',
      params: { category: pick.category, brand: pick.brand, model: pick.model, year: String(pick.year), condition: pick.condition, photo: photo ? '1' : '' },
    });
  };
  const enter = (d: number) => FadeInDown.delay(d).duration(900).easing(ease.out);

  return (
    <View style={[styles.fill, { paddingTop: insets.top + 64 }]}>
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 160, gap: 26 }} showsVerticalScrollIndicator={false}>
        {/* Foto en la misma ventana redondeada del escáner y el modelo, en dos tonos */}
        {/* Frase con datos resaltados, el instrumento iluminado desde abajo y el valor en puntos */}
        <Animated.View entering={enter(0)} style={{ gap: 18, paddingHorizontal: 22 }}>
          <T style={styles.sentence}>
            Tu <T style={styles.inline}> {pick.brand} {pick.model} </T> vale hoy cerca de{' '}
            <T style={styles.inline}> {arsCompact(valuation.ars)} </T>. Con eso te alcanza para{' '}
            <T style={styles.inline}> {reachAfter} instrumentos </T>.
          </T>
          <View style={styles.stage} accessible accessibilityLabel={`${pick.brand} ${pick.model}, vale aproximadamente ${ars(valuation.ars)}`}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <InstrumentArt category={pick.category} brand={pick.brand} glyphSize={96} showBrand={false} grid={false} />
            )}
            <LinearGradient colors={['rgba(11,11,10,0)', 'rgba(11,11,10,0.35)', 'rgba(150,200,40,0.55)', 'rgba(215,255,58,0.75)']} locations={[0, 0.45, 0.8, 1]} style={StyleSheet.absoluteFill} />
            <View style={styles.stageValue}>
              <T style={styles.dots} numberOfLines={1} adjustsFontSizeToFit>
                {arsCompact(shown).replace(/\u00A0/g, ' ')}
              </T>
              <T v="caption" color="rgba(255,255,255,0.8)">
                {rec ? `Reconocido · ${conf} % de seguridad` : 'Elegido de la lista'}
              </T>
            </View>
          </View>
        </Animated.View>

        {/* Estado: selector horizontal, el elegido en el centro */}
        <Animated.View entering={enter(60)}>
          <ConditionPicker value={pick.condition} onChange={(c) => setPick({ ...pick, condition: c })} />
        </Animated.View>

        {/* Tarjeta de valor: lima, número grande y rango */}
        <Animated.View entering={enter(80)} style={{ paddingHorizontal: 16 }}>
          <View style={styles.valueCard} accessible accessibilityLabel={`Vale aproximadamente ${ars(valuation.ars)}, entre ${ars(valuation.low)} y ${ars(valuation.high)}`}>
            <T style={styles.valueLabel}>Rango de mercado</T>
            <Money value={valuation.low} size={22} color={colors.ink} symbolColor="rgba(11,11,10,0.5)" numberOfLines={1} />
            <RangeBar low={valuation.low} mid={valuation.ars} high={valuation.high} />
            <View style={styles.rowBetween}>
              <T style={styles.rangeText}>{arsCompact(valuation.low)}</T>
              <T style={[styles.rangeText, { opacity: 0.55 }]}>rango de mercado</T>
              <T style={styles.rangeText}>{arsCompact(valuation.high)}</T>
            </View>
            <PressableScale onPress={onChangeModel} scaleTo={0.98} accessibilityLabel={`${pick.brand} ${pick.model}. Cambiar modelo`} style={styles.modelPill}>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: fonts.bodyBold, fontSize: 16, letterSpacing: -0.5, color: colors.white }} numberOfLines={1}>
                  {pick.brand} <T style={{ fontFamily: fonts.light, color: colors.white }}>{pick.model}</T>
                </T>
              </View>
              <T v="small" color={colors.accent} style={{ fontFamily: fonts.bodySemi }}>
                Cambiar
              </T>
            </PressableScale>
          </View>
          {rec?.notes ? (
            <T v="small" color={colors.textDim} style={{ marginTop: 12, paddingHorizontal: 6 }}>
              “{rec.notes}”
            </T>
          ) : null}
        </Animated.View>

        {/* Ajustes: estado y año */}
        <Animated.View entering={enter(120)} style={{ paddingHorizontal: 16 }}>
          <View style={styles.adjust}>
            <View style={styles.rowBetween}>
              <T style={styles.sectionTitle}>Año</T>
              <View style={styles.yearBox} accessibilityLabel={`Año ${pick.year}`}>
                <PressableScale
                  onPress={() => setPick({ ...pick, year: Math.max(1950, pick.year - 1) })}
                  scaleTo={0.85}
                  hapticOnPress="select"
                  hitSlop={8}
                  accessibilityLabel="Un año menos"
                  style={styles.stepBtn}
                >
                  <MaterialCommunityIcons name="minus" size={18} color={colors.text} />
                </PressableScale>
                <T style={{ fontFamily: fonts.bodySemi, fontSize: 16, minWidth: 46, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{pick.year}</T>
                <PressableScale
                  onPress={() => setPick({ ...pick, year: Math.min(CURRENT_YEAR, pick.year + 1) })}
                  scaleTo={0.85}
                  hapticOnPress="select"
                  hitSlop={8}
                  accessibilityLabel="Un año más"
                  style={styles.stepBtn}
                >
                  <MaterialCommunityIcons name="plus" size={18} color={colors.text} />
                </PressableScale>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* Canjes sugeridos: filas con flecha */}
        <Animated.View entering={enter(220)} style={{ gap: 12, paddingHorizontal: 16 }}>
          <View style={[styles.rowBetween, { paddingHorizontal: 6 }]}>
            <T style={styles.sectionTitle}>Podrías cambiarlo por</T>
            <T v="small" color={colors.muted}>
              {suggestions.length}
            </T>
          </View>
          {suggestions.length ? (
            <View style={styles.list}>
              {suggestions.slice(0, 5).map(({ listing: l, diff, kind }, i) => (
                <PressableScale
                  key={l.id}
                  onPress={() => router.push({ pathname: '/listing/[id]', params: { id: l.id } })}
                  scaleTo={0.98}
                  accessibilityLabel={`${listingTitle(l)}, ${ars(l.price)}. ${kind === 'parejo' ? 'Canje parejo' : kind === 'pones' ? `Pones ${ars(diff)}` : `Te dan ${ars(-diff)}`}`}
                >
                  <View style={[styles.row, i > 0 && styles.rowLine]}>
                    <View style={styles.rowThumb}>
                      <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={30} showBrand={false} />
                    </View>
                    <View style={{ flex: 1, gap: 3 }}>
                      <T v="bodyStrong" numberOfLines={1} style={{ fontFamily: fonts.bodyMed, letterSpacing: -0.3 }}>
                        {listingTitle(l)}
                      </T>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View
                          style={[
                            styles.diffChip,
                            { backgroundColor: kind === 'parejo' ? colors.accent : kind === 'te_dan' ? colors.info : veil(0.08) },
                          ]}
                        >
                          <T style={styles.diffText} color={kind === 'pones' ? colors.text : colors.ink}>
                            {kind === 'parejo' ? 'Parejo' : kind === 'pones' ? `Pones ${arsCompact(diff)}` : `Te dan ${arsCompact(-diff)}`}
                          </T>
                        </View>
                        <T v="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                          {l.province}
                        </T>
                      </View>
                    </View>
                    <View style={styles.arrow}>
                      <MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.text} />
                    </View>
                  </View>
                </PressableScale>
              ))}
            </View>
          ) : (
            <T v="small" color={colors.muted} style={{ paddingHorizontal: 6 }}>
              Ahora no hay canjes cerca de este valor. Publícalo y te avisamos cuando aparezca uno.
            </T>
          )}
          <PressableScale
            onPress={() => {
              setOnlyAffordable(true);
              router.dismissTo('/');
            }}
            scaleTo={0.98}
            accessibilityLabel={`${reachAfter} instrumentos te alcanzarían con ese saldo. Ver cuáles`}
          >
            <View style={styles.reachCard}>
              <T style={{ fontFamily: fonts.bodySemi, fontSize: 40, lineHeight: 42, letterSpacing: -2, color: colors.accent, fontVariant: ['tabular-nums'] }}>
                {reachAfter}
              </T>
              <T v="small" color="#F2F0EA" style={{ flex: 1 }}>
                instrumentos te alcanzarían si lo sumas a tu saldo de canje
              </T>
              <View style={[styles.arrow, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.ink} />
              </View>
            </View>
          </PressableScale>
        </Animated.View>

        <T v="caption" color={colors.muted} style={{ paddingHorizontal: 22, lineHeight: 16 }}>
          Es una estimación con precios de referencia del modelo y el estado que elegiste. Al publicar puedes sumar extras (estuche, service) que suben el valor.
        </T>
      </ScrollView>

      <LinearGradient colors={[scrim(0), colors.bg]} locations={[0, 0.35]} style={[styles.cta, { paddingBottom: insets.bottom + 14 }]}>
        <Button title="Publicar y sumar a mi saldo" icon="arrow-top-right" onPress={publish} />
        <Button title="Escanear otro" kind="ghost" size="md" onPress={onRestart} />
      </LinearGradient>
    </View>
  );
}

/** Barra de rango: pista en tinta, banda del rango y marca en el valor central. */
function RangeBar({ low, mid, high }: { low: number; mid: number; high: number }) {
  const min = low * 0.8;
  const max = high * 1.2;
  const pos = (v: number) => Math.max(0, Math.min(1, (v - min) / (max - min)));
  const g = useSharedValue(0);
  useEffect(() => {
    g.set(withTiming(1, { duration: 1100, easing: ease.out }));
  }, [g, low, high]);
  const band = useAnimatedStyle(() => ({ transform: [{ scaleX: g.value }] }));
  const midP = pos(mid); // fuera del worklet: pos() es JS común
  const mark = useAnimatedStyle(() => ({ opacity: g.value, left: `${midP * 100 * g.value + 50 * (1 - g.value)}%` }));
  return (
    <View style={styles.rangeTrack}>
      <Animated.View style={[styles.rangeBand, { left: `${pos(low) * 100}%`, width: `${(pos(high) - pos(low)) * 100}%` }, band]} />
      <Animated.View style={[styles.rangeMark, mark]} />
    </View>
  );
}


/** Selector de estado deslizable: el elegido queda al centro, grande y claro; los demás, apagados. */
function ConditionPicker({ value, onChange }: { value: Condition; onChange: (c: Condition) => void }) {
  const { width } = useWindowDimensions();
  const ITEM = 128;
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(0, CONDITIONS.findIndex((c) => c.key === value));
  const pad = (width - ITEM) / 2;
  useEffect(() => {
    ref.current?.scrollTo({ x: index * ITEM, animated: true });
  }, [index]);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={ITEM}
      decelerationRate="fast"
      contentContainerStyle={{ paddingHorizontal: pad }}
      contentOffset={{ x: index * ITEM, y: 0 }}
      onMomentumScrollEnd={(e) => {
        const i = Math.max(0, Math.min(CONDITIONS.length - 1, Math.round(e.nativeEvent.contentOffset.x / ITEM)));
        if (CONDITIONS[i].key !== value) {
          haptic.select();
          onChange(CONDITIONS[i].key);
        }
      }}
      accessibilityRole="radiogroup"
      accessibilityLabel="Estado"
    >
      {CONDITIONS.map((c, i) => {
        const on = i === index;
        return (
          <PressableScale
            key={c.key}
            onPress={() => on || onChange(c.key)}
            hapticOnPress="select"
            scaleTo={0.94}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={{ width: ITEM, alignItems: 'center', paddingVertical: 8 }}
          >
            <T style={[styles.pickItem, on && styles.pickOn]} numberOfLines={1}>
              {c.label}
            </T>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  fill: { ...StyleSheet.absoluteFill },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headBox: { paddingHorizontal: 24 },
  headline: { fontFamily: fonts.bodyMed, fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: colors.text },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 },
  frame: { overflow: 'hidden', backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
  resultFrame: { width: 220, height: 220, borderRadius: 50, alignItems: 'center', justifyContent: 'center' },
  noCam: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 },
  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32 },
  sideBtn: { width: 72, alignItems: 'center', gap: 6, paddingVertical: 6 },
  shutterRing: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.text },
  checks: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 20 },
  check: { alignItems: 'center', gap: 6, minWidth: 90 },
  checkDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: veil(0.25) },
  failBox: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: veil(0.06), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
  failThumb: { width: 56, height: 56, borderRadius: 16 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 24,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.1),
  },
  search: {
    marginHorizontal: 16,
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: veil(0.06),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.1),
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 15, height: '100%', outlineStyle: 'none' } as never,
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: veil(0.08),
  },
  modelArt: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden' },
  photoCard: { height: 280, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.card, justifyContent: 'flex-end', padding: 12 },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 64,
    paddingLeft: 20,
    paddingRight: 8,
    borderRadius: 32,
    backgroundColor: colors.accent,
  },
  idDot: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: veil(0.06),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.1),
  },
  sugg: {
    width: 168,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.08),
  },
  suggBadge: { position: 'absolute', left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  reachCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 28,
    backgroundColor: '#161614',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  cta: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 40, gap: 6 },
  sentence: { fontFamily: fonts.body, fontSize: 19, lineHeight: 31, letterSpacing: -0.3, color: colors.text },
  inline: { fontFamily: fonts.bodyMed, fontSize: 17, color: colors.text, backgroundColor: veil(0.1) },
  stage: { height: 330, borderRadius: 34, overflow: 'hidden', backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  stageValue: { position: 'absolute', left: 0, right: 0, bottom: 22, alignItems: 'center', gap: 2, paddingHorizontal: 20 },
  dots: { fontFamily: fonts.dots, fontSize: 52, lineHeight: 60, letterSpacing: 1, color: colors.white },
  pickItem: { fontFamily: fonts.body, fontSize: 15, color: colors.muted },
  pickOn: { fontFamily: fonts.bodySemi, fontSize: 18, color: colors.text },
  valueCard: { borderRadius: 34, padding: 20, paddingBottom: 14, gap: 8, backgroundColor: colors.accent },
  inkChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: colors.ink },
  inkChipText: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.white, letterSpacing: -0.1 },
  thumb: { width: 58, height: 58, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.ink },
  valueLabel: { fontFamily: fonts.bodyMed, fontSize: 14, color: 'rgba(11,11,10,0.6)', marginTop: 4 },
  rangeTrack: { height: 10, borderRadius: 5, backgroundColor: 'rgba(11,11,10,0.12)', marginTop: 10 },
  rangeBand: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5, backgroundColor: 'rgba(11,11,10,0.55)' },
  rangeMark: { position: 'absolute', top: -5, width: 4, height: 20, marginLeft: -2, borderRadius: 2, backgroundColor: colors.ink },
  rangeText: { fontFamily: fonts.bodyMed, fontSize: 12, color: colors.ink, fontVariant: ['tabular-nums'] },
  modelPill: { marginTop: 10, height: 52, borderRadius: 26, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.ink },
  adjust: { gap: 14, padding: 16, borderRadius: 28, backgroundColor: veil(0.05), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
  sectionTitle: { fontFamily: fonts.displayMed, fontSize: 20, letterSpacing: -0.7, color: colors.text },
  stepBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: veil(0.08) },
  conds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cond: { height: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center', backgroundColor: veil(0.06) },
  condOn: { backgroundColor: colors.accent },
  list: { borderRadius: 28, overflow: 'hidden', backgroundColor: veil(0.05), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.12) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 72 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: veil(0.1) },
  rowThumb: { width: 52, height: 52, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.card },
  diffChip: { height: 22, borderRadius: 11, paddingHorizontal: 8, justifyContent: 'center' },
  diffText: { fontFamily: fonts.bodySemi, fontSize: 11.5, letterSpacing: -0.1 },
  arrow: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.2) },
}));

