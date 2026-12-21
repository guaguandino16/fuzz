import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { CameraView } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { categoryMeta } from '../lib/catalog';
import { matchSeen } from '../lib/match';
import { colors, ease, fonts, themed, veil } from '../lib/theme';
import type { Category } from '../lib/types';
import { seePhoto, visionAvailable } from '../lib/vision';
import { WaveLoader } from './FuzzMark';
import { haptic, PressableScale, T } from './ui';

/** Lo que el escáner cree ver mientras apuntas, antes de sacar la foto. */
export type Live =
  | { kind: 'looking' }
  | { kind: 'category'; category: Category }
  | { kind: 'brand'; brand: string; category: Category | null }
  | { kind: 'model'; brand: string; model: string; category: Category };

/** El reconocimiento en vivo solo existe donde hay Apple Vision en el teléfono (sin enviar nada). */
export const liveAvailable = visionAvailable;

const MODEL_MIN = 0.5; // confianza mínima para nombrar un modelo
const GAP_MS = 650; // pausa entre lecturas: deja respirar al teléfono

/**
 * Mira la cámara cada medio segundo con Apple Vision, en el teléfono y sin sonido de obturador.
 * Para no titilar, un modelo nuevo tiene que verse dos veces seguidas antes de mostrarse,
 * y lo último visto se mantiene un par de lecturas aunque se pierda.
 *
 * `hold()` frena el bucle y espera la lectura en curso: la cámara no puede sacar dos fotos a la vez.
 */
export function useLiveRecognition(cam: RefObject<CameraView | null>, enabled: boolean) {
  const [live, setLive] = useState<Live>({ kind: 'looking' });
  const busy = useRef<Promise<void> | null>(null);
  const held = useRef(false);
  const last = useRef<{ key: string; seen: number; misses: number }>({ key: '', seen: 0, misses: 0 });

  useEffect(() => {
    if (!enabled || !liveAvailable) return;
    held.current = false;
    let alive = true;
    const loop = async () => {
      while (alive) {
        if (held.current || !cam.current) {
          await sleep(300);
          continue;
        }
        let done: () => void = () => {};
        busy.current = new Promise<void>((r) => (done = r));
        try {
          const p = await cam.current.takePictureAsync({ quality: 0.3, shutterSound: false });
          const seen = p && alive ? await seePhoto(p.uri) : null;
          if (seen && alive) {
            const m = matchSeen(seen);
            const top = m.candidates[0];
            const next: Live =
              top && top.confidence >= MODEL_MIN
                ? { kind: 'model', brand: top.model.brand, model: top.model.model, category: top.model.category }
                : m.brand
                  ? { kind: 'brand', brand: m.brand, category: m.category }
                  : m.category
                    ? { kind: 'category', category: m.category }
                    : { kind: 'looking' };
            const key = next.kind === 'model' ? `${next.brand}|${next.model}` : next.kind === 'brand' ? next.brand : next.kind === 'category' ? next.category : '';
            const l = last.current;
            if (key && key === l.key) l.seen += 1;
            else if (key) last.current = { key, seen: 1, misses: 0 };
            else l.misses += 1;
            if (next.kind === 'model' && last.current.seen >= 2) {
              setLive((prev) => {
                if (prev.kind !== 'model' || prev.model !== next.model) haptic.select();
                return next;
              });
            } else if (next.kind !== 'model' && key) {
              setLive((prev) => (prev.kind === 'model' && last.current.misses < 2 ? prev : next));
            } else if (!key && last.current.misses >= 3) {
              setLive({ kind: 'looking' });
            }
          }
        } catch {
          // la cámara se está cerrando o está ocupada: se reintenta en la próxima vuelta
          await sleep(800);
        } finally {
          done();
          busy.current = null;
        }
        await sleep(GAP_MS);
      }
    };
    loop();
    return () => {
      alive = false;
    };
  }, [enabled, cam]);

  const hold = useCallback(async () => {
    held.current = true;
    await busy.current;
  }, []);
  const resume = useCallback(() => {
    held.current = false;
  }, []);

  return { live, hold, resume };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Lo que se dibuja sobre la cámara: una línea de luz que barre de arriba abajo y cuatro esquinas
 * que se cierran y se ponen lima cuando reconoce un modelo.
 */
export function ScanOverlay({ size, radius, locked }: { size: number; radius: number; locked: boolean }) {
  const still = useReducedMotion();
  const sweep = useSharedValue(0);
  const lock = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    sweep.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(sweep);
  }, [still, sweep]);
  useEffect(() => {
    lock.value = withTiming(locked ? 1 : 0, { duration: 520, easing: ease.out });
  }, [locked, lock]);

  const line = useAnimatedStyle(() => ({
    opacity: 1 - lock.value * 0.75,
    transform: [{ translateY: 18 + sweep.value * (size - 36) - 40 }],
  }));
  const inset = 14;
  const arm = Math.round(size * 0.13);
  const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => {
    const top = pos[0] === 't';
    const left = pos[1] === 'l';
    return (
      <Corner key={pos} lock={lock} top={top} left={left} inset={inset} arm={arm} radius={Math.max(10, radius * 0.55)} />
    );
  };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {!still && (
        <Animated.View style={[styles.line, line]}>
          <LinearGradient colors={['transparent', 'rgba(215,255,58,0.22)', 'transparent']} style={{ height: 80 }} />
          <View style={styles.lineCore} />
        </Animated.View>
      )}
      {corner('tl')}
      {corner('tr')}
      {corner('bl')}
      {corner('br')}
    </View>
  );
}

function Corner({
  lock,
  top,
  left,
  inset,
  arm,
  radius,
}: {
  lock: { value: number };
  top: boolean;
  left: boolean;
  inset: number;
  arm: number;
  radius: number;
}) {
  const lime = colors.accent;
  const style = useAnimatedStyle(() => {
    const k = lock.value;
    const shift = inset + k * 10;
    return {
      transform: [{ translateX: left ? shift : -shift }, { translateY: top ? shift : -shift }],
      borderColor: k > 0.5 ? lime : 'rgba(255,255,255,0.85)',
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: arm,
          height: arm,
          [top ? 'top' : 'bottom']: 0,
          [left ? 'left' : 'right']: 0,
          borderTopWidth: top ? 3 : 0,
          borderBottomWidth: top ? 0 : 3,
          borderLeftWidth: left ? 3 : 0,
          borderRightWidth: left ? 0 : 3,
          [`border${top ? 'Top' : 'Bottom'}${left ? 'Left' : 'Right'}Radius`]: radius,
        },
        style,
      ]}
    />
  );
}

/** Píldora debajo de la cámara: qué está viendo. Si ya sabe el modelo, se toca para tasarlo. */
export function LiveChip({ live, onPress }: { live: Live; onPress: () => void }) {
  const text =
    live.kind === 'model'
      ? `${live.brand} ${live.model}`
      : live.kind === 'brand'
        ? `Leímos ${live.brand}. Acércate al modelo`
        : live.kind === 'category'
          ? `Parece ${article(live.category)}. Muestra la marca`
          : 'Buscando tu instrumento';
  const found = live.kind === 'model';
  // VoiceOver no lee solo los cambios de una vista: se anuncia cuando reconoce un modelo.
  useEffect(() => {
    if (found) AccessibilityInfo.announceForAccessibility(`Reconocimos ${text}. Toca Tasar para ver cuánto vale`);
  }, [found, text]);
  return (
    <Animated.View key={live.kind} entering={FadeIn.duration(320)} exiting={FadeOut.duration(160)} accessibilityLiveRegion="polite">
      <PressableScale
        onPress={onPress}
        disabled={!found}
        hapticOnPress={found ? 'medium' : null}
        scaleTo={0.96}
        accessibilityRole={found ? 'button' : 'text'}
        accessibilityLabel={found ? `Reconocimos ${text}. Toca para tasarlo` : text}
      >
        <View style={[styles.chip, found && styles.chipFound]}>
          {found ? (
            <MaterialCommunityIcons name="check-circle" size={16} color={colors.ink} />
          ) : (
            <WaveLoader width={20} color={colors.textDim} label="Buscando" />
          )}
          <T v="small" numberOfLines={1} color={found ? colors.ink : colors.text} style={{ fontFamily: found ? fonts.bodySemi : fonts.bodyMed, flexShrink: 1 }}>
            {text}
          </T>
          {found && (
            <T v="small" color={colors.ink} style={{ opacity: 0.7 }}>
              · Tasar
            </T>
          )}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const article = (c: Category) => {
  const label = categoryMeta(c).label.toLowerCase();
  return /^(bater|guitarr|ampl|consol|interfaz|caja|pedalera)/.test(label) || label.endsWith('a') ? `una ${label}` : `un ${label}`;
};

const styles = themed(() =>
  StyleSheet.create({
    line: { position: 'absolute', left: 0, right: 0, top: 0 },
    lineCore: { position: 'absolute', left: 18, right: 18, top: 39, height: 2, borderRadius: 1, backgroundColor: 'rgba(215,255,58,0.85)' },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 40,
      paddingHorizontal: 16,
      borderRadius: 20,
      maxWidth: 320,
      backgroundColor: veil(0.08),
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: veil(0.16),
    },
    chipFound: { backgroundColor: colors.accent, borderColor: colors.accent },
  }),
);
