import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { AuthButtons } from '../components/AuthButtons';
import { FuzzLogo } from '../components/FuzzMark';
import { InstrumentArt } from '../components/InstrumentArt';
import { ShaderBackdrop } from '../components/ShaderBackdrop';
import { Button, haptic, Money, PressableScale, T, useCountUp } from '../components/ui';
import { ars, arsCompact } from '../lib/format';
import { ME } from '../lib/seed';
import { listingTitle, useStore } from '../lib/store';
import { colors, ease, fonts, radius, scrim, themed, veil } from '../lib/theme';
import type { Listing } from '../lib/types';

type Slide = { key: string; label: string; title: string; body: string };

const SLIDES: Slide[] = [
  {
    key: 'hola',
    label: 'Te damos la bienvenida',
    title: 'Instrumentos usados, con precio claro.',
    body: 'Compra, vende y canjea con músicos de todo el país. Cada publicación muestra cuánto vale según el mercado.',
  },
  {
    key: 'deslizar',
    label: 'Descubre',
    title: 'Desliza para elegir.',
    body: 'Derecha si te gusta, izquierda para pasar, arriba para proponer canje. Pruébalo con los botones: si el interés es mutuo, hay match.',
  },
  {
    key: 'tasar',
    label: 'Tasa',
    title: 'Tómale una foto y descubre cuánto vale.',
    body: 'Mantén apretado el botón para escanear. Te damos un rango de precio según estado, año y demanda.',
  },
  {
    key: 'saldo',
    label: 'Canjea',
    title: 'Tu instrumento se vuelve saldo.',
    body: 'Toca tus instrumentos para sumarlos o sacarlos. Si no alcanza, pones la diferencia; si sobra, te la pagan.',
  },
  {
    key: 'cuenta',
    label: 'Tu cuenta',
    title: 'Empieza a tocar algo nuevo.',
    body: 'Con tu cuenta publicas, ofertas y chateas. Para mirar no hace falta.',
  },
];

const LAST = SLIDES.length - 1;

/** Color y lugar de la luz del shader en cada paso. */
const LIGHTS: { tint: [number, number, number]; src: [number, number] }[] = [
  { tint: [0.843, 1, 0.227], src: [0.75, 1.0] },
  { tint: [0.769, 0.635, 1], src: [0.25, 0.95] },
  { tint: [0.843, 1, 0.227], src: [0.5, 0.78] },
  { tint: [0.66, 0.78, 0.71], src: [0.3, 0.9] },
  { tint: [0.769, 0.635, 1], src: [0.5, 1.05] },
];

type Fx = { x: SharedValue<number>; y: SharedValue<number> };

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const setOnboarded = useStore((s) => s.setOnboarded);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(0);
  const shown = useSharedValue(0);
  const [page, setPage] = useState(0);
  // lo que hacen las escenas (tirar la tarjeta, escanear, sumar saldo) mueve la luz del fondo
  const fxX = useSharedValue(0);
  const fxY = useSharedValue(0);
  const fx = { x: fxX, y: fxY };
  const lightX = useDerivedValue(() => {
    const p = x.value / width;
    return Math.max(-1, Math.min(1, fxX.value + (p - Math.round(p)) * 1.3));
  });

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      x.value = e.contentOffset.x;
      const i = Math.round(e.contentOffset.x / width);
      if (i !== shown.value) {
        shown.value = i;
        scheduleOnRN(setPage, i);
        scheduleOnRN(haptic.select);
      }
    },
  });

  const stageFor = (i: number) =>
    [
      <FanStage key="a" x={x} width={width} />,
      <SwipeStage key="b" x={x} width={width} fx={fx} />,
      <ScanStage key="c" x={x} width={width} fx={fx} />,
      <CreditStage key="d" x={x} width={width} active={page === 3} fx={fx} />,
      <AccountStage key="e" x={x} width={width} />,
    ][i];

  const go = (i: number) => scrollRef.current?.scrollTo({ x: i * width, animated: true });

  const finish = () => {
    setOnboarded();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const footer = useAnimatedStyle(() => {
    const p = x.value / width;
    return {
      opacity: interpolate(p, [LAST - 0.6, LAST], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(p, [LAST - 0.6, LAST], [0, 24], Extrapolation.CLAMP) }],
    };
  });
  const skip = useAnimatedStyle(() => ({
    opacity: interpolate(x.value / width, [LAST - 0.5, LAST], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <View style={styles.root}>
      <ShaderBackdrop dragX={lightX} dragY={fxY} tint={LIGHTS[page].tint} source={LIGHTS[page].src} amp={0.3} />

      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <FuzzLogo height={26} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <T v="caption" color={colors.muted}>
            {String(page + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
          </T>
          <Animated.View style={skip} pointerEvents={page === LAST ? 'none' : 'auto'}>
            <PressableScale onPress={() => go(LAST)} hapticOnPress="light" accessibilityRole="button">
              <T v="bodyStrong" color={colors.textDim} style={{ paddingVertical: 6 }}>
                Saltar
              </T>
            </PressableScale>
          </Animated.View>
        </View>
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        bounces={false}
        style={{ flex: 1 }}
      >
        {SLIDES.map((s, i) => (
          <SlideView key={s.key} slide={s} index={i} x={x} width={width} last={i === LAST} stage={stageFor(i)}>
            {i === LAST && (
              <View style={{ gap: 12, marginTop: 22 }}>
                <AuthButtons onDone={finish} />
                <PressableScale onPress={finish} hapticOnPress="light" accessibilityRole="button">
                  <T v="bodyStrong" color={colors.textDim} style={{ textAlign: 'center', paddingVertical: 8 }}>
                    Seguir sin cuenta
                  </T>
                </PressableScale>
                <T v="caption" color={colors.muted} style={{ textAlign: 'center', lineHeight: 18 }}>
                  Al continuar aceptas los{' '}
                  <T v="caption" color={colors.text} style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/legal')}>
                    Términos y la Política de privacidad
                  </T>
                  .
                </T>
              </View>
            )}
          </SlideView>
        ))}
      </Animated.ScrollView>

      <Animated.View
        style={[styles.footer, { paddingBottom: insets.bottom + 16 }, footer]}
        pointerEvents={page === LAST ? 'none' : 'box-none'}
      >
        <Dots x={x} width={width} />
        <Button title={page === LAST - 1 ? 'Casi listo' : 'Siguiente'} icon="arrow-right" onPress={() => go(Math.min(LAST, page + 1))} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

/* ---------- Estructura de cada paso ---------- */

function SlideView({
  slide,
  index,
  x,
  width,
  last,
  stage,
  children,
}: {
  slide: Slide;
  index: number;
  x: SharedValue<number>;
  width: number;
  last: boolean;
  stage: ReactNode;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const text = useAnimatedStyle(() => {
    const d = x.value / width - index;
    return {
      opacity: interpolate(Math.abs(d), [0, 0.55], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateX: d * width * 0.42 }],
    };
  });
  return (
    <View style={[styles.slide, { width, paddingBottom: last ? insets.bottom + 18 : insets.bottom + 104 }]}>
      <View style={styles.stage}>{stage}</View>
      <Animated.View style={[{ gap: 10 }, text]}>
        <T v="label" color={colors.accentText}>
          {slide.label}
        </T>
        <T style={styles.title}>{slide.title}</T>
        <T v="body" color={colors.textDim} style={{ maxWidth: 360 }}>
          {slide.body}
        </T>
        {children}
      </Animated.View>
    </View>
  );
}

/** Indicador: la barra activa se estira siguiendo el dedo. */
function Dots({ x, width }: { x: SharedValue<number>; width: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {SLIDES.map((s, i) => (
        <Dot key={s.key} i={i} x={x} width={width} />
      ))}
    </View>
  );
}

function Dot({ i, x, width }: { i: number; x: SharedValue<number>; width: number }) {
  const { accent, lineHi } = colors;
  const a = useAnimatedStyle(() => {
    const t = interpolate(Math.abs(x.value / width - i), [0, 1], [1, 0], Extrapolation.CLAMP);
    return { width: 6 + t * 18, backgroundColor: t > 0.5 ? accent : lineHi, opacity: 0.5 + t * 0.5 };
  });
  return <Animated.View style={[styles.dot, a]} />;
}

/* ---------- Escenas ---------- */

const usePick = (ids: string[]) => {
  const listings = useStore((s) => s.listings);
  return ids.map((id) => listings.find((l) => l.id === id)).filter(Boolean) as Listing[];
};

function Photo({ l, style, label = true }: { l: Listing; style?: object; label?: boolean }) {
  return (
    <View style={[styles.photo, style]}>
      <InstrumentArt category={l.category} brand={l.brand} photo={l.photos[0]} cutout={l.cutout} hue={l.hue} glyphSize={80} showBrand={false} />
      {label && (
        <View style={styles.photoLabel}>
          <T v="caption" color={colors.textDim} numberOfLines={1}>
            {l.brand}
          </T>
          <T v="small" numberOfLines={1} style={{ fontFamily: fonts.bodyMed }}>
            {l.model}
          </T>
        </View>
      )}
    </View>
  );
}

/** Paso 1: tres instrumentos en abanico que se abren al deslizar. */
function FanStage({ x, width }: { x: SharedValue<number>; width: number }) {
  const picks = usePick(['l4', 'l1', 'l3']);
  const intro = useSharedValue(0);
  useEffect(() => {
    intro.value = withTiming(1, { duration: 1300, easing: ease.out });
  }, [intro]);
  const W = Math.min(190, width * 0.46);
  return (
    <View style={{ width: '100%', height: W * 1.45, alignItems: 'center', justifyContent: 'center' }}>
      {picks.map((l, i) => (
        <FanCard key={l.id} l={l} i={i} x={x} width={width} intro={intro} w={W} />
      ))}
    </View>
  );
}

function FanCard({ l, i, x, width, intro, w }: { l: Listing; i: number; x: SharedValue<number>; width: number; intro: SharedValue<number>; w: number }) {
  const side = i - 1; // -1, 0, 1
  const a = useAnimatedStyle(() => {
    const d = Math.max(0, x.value / width);
    const spread = 1 + d * 1.4;
    const e = intro.value;
    return {
      opacity: interpolate(e, [0, 0.4], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateX: side * w * 0.42 * spread * e + d * width * 0.25 },
        { translateY: (1 - e) * 120 + Math.abs(side) * 18 },
        { rotate: `${side * 10 * e * spread}deg` },
        { scale: side === 0 ? 1 : 0.9 },
      ],
      zIndex: side === 0 ? 2 : 1,
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', width: w, height: w * 1.34 }, a]}>
      <Photo l={l} style={{ flex: 1 }} />
    </Animated.View>
  );
}

/** Paso 2: pruebas los tres gestos con botones. La tarjeta sale volando, el fondo se tiñe y entra la siguiente. */
function SwipeStage({ x, width, fx }: { x: SharedValue<number>; width: number; fx: Fx }) {
  const picks = usePick(['l2', 'l1', 'l3', 'l6']);
  const [i, setI] = useState(0);
  const [tried, setTried] = useState(false);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const op = useSharedValue(1);
  const hint = useSharedValue(0);
  const W = Math.min(196, width * 0.5);

  useEffect(() => {
    // mientras no lo probaste, la tarjeta "respira" de costado para invitar
    hint.set(tried ? withTiming(0, { duration: 300 }) : withRepeat(withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [tried, hint]);

  const next = () => {
    setI((v) => (v + 1) % Math.max(1, picks.length));
    dx.set(0);
    dy.set(30);
    op.set(0);
    dy.set(withTiming(0, { duration: 700, easing: ease.out }));
    op.set(withTiming(1, { duration: 500 }));
  };

  const throwCard = (dir: 'like' | 'pass' | 'swap') => {
    setTried(true);
    if (dir === 'like') haptic.success();
    else haptic.medium();
    const sx = dir === 'like' ? 1 : dir === 'pass' ? -1 : 0;
    const back = { duration: 1600, easing: ease.out };
    fx.x.set(withSequence(withTiming(sx, { duration: 220 }), withTiming(0, back)));
    if (dir === 'swap') fx.y.set(withSequence(withTiming(-1, { duration: 220 }), withTiming(0, back)));
    dx.set(withTiming(sx * width * 0.95, { duration: 420, easing: ease.out }));
    dy.set(withTiming(dir === 'swap' ? -width * 0.8 : 36, { duration: 420, easing: ease.out }));
    op.set(
      withDelay(
        240,
        withTiming(0, { duration: 160 }, (f) => {
          if (f) scheduleOnRN(next);
        }),
      ),
    );
  };

  const card = useAnimatedStyle(() => {
    const d = x.value / width - 1;
    const h = (hint.value - 0.5) * 16;
    return {
      opacity: op.value,
      transform: [
        { translateX: dx.value + h + d * width * 0.3 },
        { translateY: dy.value },
        { rotate: `${(dx.value + h) / 14 + d * 14}deg` },
      ],
    };
  });
  const like = useAnimatedStyle(() => ({ opacity: interpolate(dx.value + (hint.value - 0.5) * 16, [10, 90], [0, 1], Extrapolation.CLAMP) }));
  const pass = useAnimatedStyle(() => ({ opacity: interpolate(dx.value + (hint.value - 0.5) * 16, [-90, -10], [1, 0], Extrapolation.CLAMP) }));
  const swap = useAnimatedStyle(() => ({ opacity: interpolate(dy.value, [-120, -20], [1, 0], Extrapolation.CLAMP) }));

  const l = picks[i % Math.max(1, picks.length)];
  const behind = picks[(i + 1) % Math.max(1, picks.length)];
  if (!l) return null;
  return (
    <View style={{ alignItems: 'center', gap: 22 }}>
      <View style={{ width: W, height: W * 1.28 }}>
        {behind && behind.id !== l.id && (
          <View style={[StyleSheet.absoluteFill, { transform: [{ translateY: -14 }, { scale: 0.92 }], opacity: 0.6 }]}>
            <Photo l={behind} label={false} style={{ flex: 1 }} />
          </View>
        )}
        <Animated.View style={[StyleSheet.absoluteFill, card]}>
          <Photo l={l} style={{ flex: 1 }} />
          <Animated.View style={[styles.stamp, { borderColor: colors.like, left: 12, transform: [{ rotate: '-12deg' }] }, like]}>
            <T style={[styles.stampText, { color: colors.like }]}>Me gusta</T>
          </Animated.View>
          <Animated.View style={[styles.stamp, { borderColor: colors.pass, right: 12, transform: [{ rotate: '12deg' }] }, pass]}>
            <T style={[styles.stampText, { color: colors.pass }]}>PASO</T>
          </Animated.View>
          <Animated.View style={[styles.stamp, { borderColor: colors.swap, alignSelf: 'center', top: 84 }, swap]}>
            <T style={[styles.stampText, { color: colors.swap }]}>Canje</T>
          </Animated.View>
        </Animated.View>
      </View>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
        <TryButton icon="close" label="Paso" color={colors.pass} onPress={() => throwCard('pass')} />
        <TryButton icon="swap-horizontal" label="Canje" color={colors.swap} small onPress={() => throwCard('swap')} />
        <TryButton icon="heart" label="Me gusta" color={colors.like} onPress={() => throwCard('like')} />
      </View>
    </View>
  );
}

function TryButton({ icon, label, color, onPress, small }: { icon: 'close' | 'heart' | 'swap-horizontal'; label: string; color: string; onPress: () => void; small?: boolean }) {
  const size = small ? 48 : 58;
  return (
    <PressableScale onPress={onPress} hapticOnPress={null} scaleTo={0.86} accessibilityRole="button" accessibilityLabel={`Probar: ${label}`}>
      <View style={[styles.tryBtn, { width: size, height: size, borderRadius: size / 2 }]}>
        <MaterialCommunityIcons name={icon} size={size * 0.42} color={color} />
      </View>
    </PressableScale>
  );
}

/** Paso 3: mantienes apretado para escanear; al llenarse, aparece el rango de precio. */
function ScanStage({ x, width, fx }: { x: SharedValue<number>; width: number; fx: Fx }) {
  const [l] = usePick(['l4']);
  const hold = useSharedValue(0);
  const reveal = useSharedValue(0);
  const doneSv = useSharedValue(0);
  const [done, setDone] = useState(false);
  const W = Math.min(220, width * 0.56);

  const complete = () => {
    setDone(true);
    haptic.success();
    reveal.set(withTiming(1, { duration: 900, easing: ease.out }));
    fx.x.set(withSequence(withTiming(1, { duration: 200 }), withTiming(0, { duration: 1800, easing: ease.out })));
  };
  const start = () => {
    if (doneSv.value) {
      // repetir
      doneSv.set(0);
      setDone(false);
      reveal.set(withTiming(0, { duration: 250 }));
      hold.set(0);
      return;
    }
    haptic.light();
    hold.set(
      withTiming(1, { duration: 1500, easing: Easing.linear }, (f) => {
        if (f) {
          doneSv.set(1);
          scheduleOnRN(complete);
        }
      }),
    );
    fx.x.set(withTiming(0.55, { duration: 1500 }));
  };
  const stop = () => {
    if (doneSv.value) return;
    hold.set(withTiming(0, { duration: 350, easing: ease.out }));
    fx.x.set(withTiming(0, { duration: 700 }));
  };

  const frame = useAnimatedStyle(() => {
    const d = x.value / width - 2;
    return { transform: [{ translateX: d * width * 0.25 }, { scale: (1 - Math.abs(d) * 0.15) * (1 - hold.value * 0.03 * (1 - doneSv.value)) }] };
  });
  // la línea barre arriba y abajo mientras mantienes
  const line = useAnimatedStyle(() => {
    const t = (hold.value * 3) % 2;
    const pos = t < 1 ? t : 2 - t;
    return { transform: [{ translateY: pos * (W * 0.92 - 4) }], opacity: hold.value > 0.01 && !doneSv.value ? 1 : 0 };
  });
  const fill = useAnimatedStyle(() => ({ width: `${hold.value * 100}%` }));
  const result = useAnimatedStyle(() => ({ opacity: reveal.value, transform: [{ translateY: (1 - reveal.value) * 16 }] }));
  if (!l) return null;
  return (
    <Animated.View style={[{ width: W + 40, alignItems: 'center' }, frame]}>
      <View style={{ width: W, height: W * 0.92 }}>
        <Photo l={l} label={false} style={{ flex: 1, borderRadius: 30 }} />
        {[0, 1, 2, 3].map((c) => (
          <View
            key={c}
            style={[
              styles.corner,
              c < 2 ? { top: -6 } : { bottom: -6 },
              c % 2 === 0 ? { left: -6 } : { right: -6 },
              { transform: [{ rotate: `${[0, 90, 270, 180][c]}deg` }] },
            ]}
          />
        ))}
        <Animated.View style={[styles.scanLine, line]} />
        <Animated.View style={[styles.result, result]} pointerEvents="none">
          <T v="caption" color={colors.textDim} numberOfLines={1}>
            {listingTitle(l)} · {l.year}
          </T>
          <Money value={l.valuation.ars} size={24} />
          <T v="caption" color={colors.textDim}>
            {arsCompact(l.valuation.low)} – {arsCompact(l.valuation.high)}
          </T>
        </Animated.View>
      </View>
      <Pressable
        onPressIn={start}
        onPressOut={stop}
        accessibilityRole="button"
        accessibilityLabel={done ? 'Escanear de nuevo' : 'Mantén apretado para escanear'}
        style={styles.holdBtn}
      >
        <Animated.View style={[styles.holdFill, fill]} />
        <MaterialCommunityIcons name={done ? 'refresh' : 'line-scan'} size={18} color={colors.text} />
        <T v="bodyStrong" style={{ fontFamily: fonts.bodySemi }}>
          {done ? 'Listo · repetir' : 'Mantén para escanear'}
        </T>
      </Pressable>
    </Animated.View>
  );
}

/** Paso 4: tocas tus instrumentos para sumarlos al saldo; el número y las barras responden. */
function CreditStage({ x, width, active, fx }: { x: SharedValue<number>; width: number; active: boolean; fx: Fx }) {
  const listings = useStore((s) => s.listings);
  const mine = listings.filter((l) => l.ownerId === ME && l.mode !== 'venta' && (l.status === 'activo' || l.status === 'coleccion')).slice(0, 3);
  const [off, setOff] = useState<Record<string, boolean>>({});
  const picked = mine.filter((l) => !off[l.id]);
  const sum = picked.reduce((a, l) => a + l.valuation.ars, 0);
  const reach = listings.filter((l) => l.ownerId !== ME && l.status === 'activo' && l.mode !== 'venta' && l.price <= sum).length;
  const shown = useCountUp(active ? sum : 0, 900, 0);
  const a = useAnimatedStyle(() => {
    const d = x.value / width - 3;
    return { transform: [{ translateX: d * width * 0.25 }], opacity: interpolate(Math.abs(d), [0, 0.8], [1, 0.2], Extrapolation.CLAMP) };
  });
  const total = mine.reduce((s, l) => s + l.valuation.ars, 0) || 1;
  const tones = [colors.accent, colors.swap, colors.info];
  const toggle = (id: string) => {
    const turningOn = !!off[id];
    haptic.select();
    setOff((o) => ({ ...o, [id]: !o[id] }));
    fx.x.set(withSequence(withTiming(turningOn ? 0.7 : -0.5, { duration: 200 }), withTiming(0, { duration: 1200, easing: ease.out })));
  };
  return (
    <Animated.View style={[styles.creditCard, a]}>
      <T v="label" color={colors.muted}>
        Saldo de canje
      </T>
      <Money value={shown} size={44} numberOfLines={1} adjustsFontSizeToFit />
      <View style={styles.bar}>
        {mine.map((l, i) => (
          <Grow key={l.id} active={active && !off[l.id]} delay={200 + i * 120} flex={l.valuation.ars / total} color={tones[i % 3]} />
        ))}
      </View>
      <View style={{ gap: 6 }}>
        {mine.map((l, i) => {
          const on = !off[l.id];
          return (
            <PressableScale
              key={l.id}
              onPress={() => toggle(l.id)}
              hapticOnPress={null}
              scaleTo={0.97}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${listingTitle(l)}, ${ars(l.valuation.ars)}`}
            >
              <View style={[styles.creditRow, !on && { opacity: 0.45 }]}>
                <View style={[styles.check, { borderColor: tones[i % 3], backgroundColor: on ? tones[i % 3] : 'transparent' }]}>
                  {on && <MaterialCommunityIcons name="check" size={12} color={colors.ink} />}
                </View>
                <T v="small" color={colors.text} style={{ flex: 1 }} numberOfLines={1}>
                  {listingTitle(l)}
                </T>
                <Money value={l.valuation.ars} size={13} color={colors.textDim} compact />
              </View>
            </PressableScale>
          );
        })}
      </View>
      <View style={styles.reach}>
        <MaterialCommunityIcons name={sum ? 'check-circle' : 'information-outline'} size={15} color={sum ? colors.accentText : colors.muted} />
        <T v="small" color={colors.text}>
          {sum ? `Te alcanza para ${reach} instrumentos sin poner dinero` : 'Suma al menos uno para ver qué te alcanza'}
        </T>
      </View>
    </Animated.View>
  );
}

function Grow({ active, delay, flex, color }: { active: boolean; delay: number; flex: number; color: string }) {
  const g = useSharedValue(0);
  useEffect(() => {
    g.value = active ? withDelay(delay, withTiming(1, { duration: 1000, easing: ease.out })) : 0;
  }, [active, delay, g]);
  const a = useAnimatedStyle(() => ({ flex: flex * g.value + 0.0001 }));
  return <Animated.View style={[{ height: '100%', backgroundColor: color, borderRadius: 4 }, a]} />;
}

/** Paso 5: el logo grande, que se arma al llegar. */
function AccountStage({ x, width }: { x: SharedValue<number>; width: number }) {
  const a = useAnimatedStyle(() => {
    const d = x.value / width - 4;
    return {
      opacity: interpolate(d, [-0.7, 0], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(d, [-1, 0], [0.8, 1], Extrapolation.CLAMP) }, { translateX: d * width * 0.3 }],
    };
  });
  return (
    <Animated.View style={[{ alignItems: 'center' }, a]}>
      <FuzzLogo height={92} />
    </Animated.View>
  );
}

const styles = themed(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingBottom: 6, zIndex: 2 },
  slide: { flex: 1, paddingHorizontal: 24, overflow: 'hidden' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 220 },
  title: { fontFamily: fonts.light, fontSize: 38, lineHeight: 45, letterSpacing: -1.7, color: colors.text },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 20 },
  dot: { height: 6, borderRadius: 3 },
  photo: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: veil(0.12), backgroundColor: colors.card },
  photoLabel: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: scrim(0.86) },
  stamp: { position: 'absolute', top: 18, borderWidth: 2.5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(11,11,10,0.35)' },
  stampText: { fontFamily: fonts.bodySemi, fontSize: 15, letterSpacing: -0.2 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 34, borderRadius: 17, borderWidth: 1, backgroundColor: veil(0.04) },
  corner: { position: 'absolute', width: 26, height: 26, borderTopWidth: 3, borderLeftWidth: 3, borderColor: colors.accent, borderTopLeftRadius: 12 },
  scanLine: { position: 'absolute', left: 8, right: 8, top: 2, height: 2, borderRadius: 1, backgroundColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.9, shadowRadius: 8 },
  result: { position: 'absolute', left: 10, right: 10, bottom: 10, padding: 12, borderRadius: 20, gap: 1, backgroundColor: scrim(0.9) },
  holdBtn: {
    marginTop: 22,
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: veil(0.08),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.18),
  },
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accent, opacity: 0.35 },
  tryBtn: { alignItems: 'center', justifyContent: 'center', backgroundColor: veil(0.07), borderWidth: StyleSheet.hairlineWidth, borderColor: veil(0.16) },
  creditCard: { alignSelf: 'stretch', gap: 14, padding: 20, borderRadius: radius.xl, backgroundColor: scrim(0.78), borderWidth: 1, borderColor: colors.line },
  creditRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  check: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', gap: 3, height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: veil(0.06) },
  reach: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
}));
