import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ars, arsCompact } from '../lib/format';
import { colors, fonts, onTone, radius, themed, veil } from '../lib/theme';
import { WaveLoader } from './FuzzMark';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const haptic = {
  light: () => Platform.OS !== 'web' && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  medium: () => Platform.OS !== 'web' && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  heavy: () => Platform.OS !== 'web' && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  select: () => Platform.OS !== 'web' && Haptics.selectionAsync(),
  success: () => Platform.OS !== 'web' && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  warn: () => Platform.OS !== 'web' && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

/* ---------- Tipografía ---------- */

type Variant =
  | 'hero'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'body'
  | 'bodyStrong'
  | 'small'
  | 'caption'
  | 'mono'
  | 'label'
  | 'serif'
  | 'dots';

const variants: Record<Variant, TextStyle> = {
  hero: { fontFamily: fonts.light, fontSize: 44, lineHeight: 50, letterSpacing: -2 },
  h1: { fontFamily: fonts.displayMed, fontSize: 30, lineHeight: 36, letterSpacing: -1.1 },
  h2: { fontFamily: fonts.displayMed, fontSize: 22, lineHeight: 28, letterSpacing: -0.6 },
  h3: { fontFamily: fonts.bodyMed, fontSize: 17, lineHeight: 22, letterSpacing: -0.3 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  bodyStrong: { fontFamily: fonts.bodyMed, fontSize: 15, lineHeight: 22, letterSpacing: -0.1 },
  small: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  mono: { fontFamily: fonts.bodyMed, fontSize: 15, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  label: { fontFamily: fonts.bodyMed, fontSize: 13, lineHeight: 17, letterSpacing: -0.1 },
  serif: { fontFamily: fonts.bodyMed, fontSize: 30, lineHeight: 36, letterSpacing: -1 },
  dots: { fontFamily: fonts.dots, fontSize: 44, lineHeight: 48, letterSpacing: -1 },
};

export function T({
  v = 'body',
  color = colors.text,
  style,
  ...rest
}: TextProps & { v?: Variant; color?: string }) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  // Si se pisa el tamaño sin interlineado, ajustamos uno proporcional para que no se encimen líneas.
  const lh = flat?.fontSize && !flat.lineHeight ? { lineHeight: Math.round(flat.fontSize * 1.15) } : null;
  // Respeta el tamaño de letra del sistema (Ajustes → Pantalla y brillo → Tamaño del texto) con un tope:
  // los títulos grandes crecen menos para no cortarse; el texto chico es el que más lo necesita.
  const size = flat?.fontSize ?? variants[v].fontSize ?? 15;
  const cap = size >= 28 ? 1.2 : size >= 20 ? 1.35 : 1.6;
  return <Text maxFontSizeMultiplier={cap} {...rest} style={[variants[v], { color }, style, lh]} />;
}

/* ---------- Números de dinero ---------- */

/**
 * Precio con jerarquía: el símbolo chico y liviano, el número en Geist semibold con
 * cifras tabulares (no "bailan" al contar) y tracking cerrado. Reemplaza al mono.
 */
export function Money({
  value,
  size = 24,
  color = colors.text,
  symbolColor,
  compact,
  weight = 'semi',
  style,
  ...rest
}: Omit<TextProps, 'children'> & {
  value: number;
  size?: number;
  color?: string;
  symbolColor?: string;
  compact?: boolean;
  weight?: 'light' | 'semi' | 'bold';
}) {
  const raw = compact ? arsCompact(value) : ars(value);
  const m = raw.match(/^(−|-)?\s*(US\$|\$)\s?(.*)$/);
  const sign = m?.[1] ?? '';
  const sym = m?.[2] ?? '';
  const num = (m?.[3] ?? raw).replace(/\u00A0/g, ' ');
  const family = weight === 'light' ? fonts.light : weight === 'bold' ? fonts.bodyBold : fonts.bodySemi;
  return (
    <Text
      {...rest}
      style={[
        { fontFamily: family, fontSize: size, lineHeight: Math.round(size * 1.08), letterSpacing: -size * 0.045, color, fontVariant: ['tabular-nums'] },
        style,
      ]}
    >
      {sign}
      <Text style={{ fontFamily: fonts.light, fontSize: size * 0.62, letterSpacing: 0, color: symbolColor ?? color }}>{sym} </Text>
      {num}
    </Text>
  );
}

/* ---------- Pressable con escala ---------- */

export function PressableScale({
  children,
  style,
  scaleTo = 0.96,
  hapticOnPress = 'light',
  onPress,
  disabled,
  containerStyle,
  ...rest
}: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  hapticOnPress?: keyof typeof haptic | null;
  children?: ReactNode;
}) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      {...rest}
      style={containerStyle}
      disabled={disabled}
      onPressIn={(e) => {
        // presión sutil: nunca menos de 0,96 y sin resorte
        s.set(withTiming(Math.max(scaleTo, 0.96), { duration: 140, easing: Easing.out(Easing.quad) }));
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.set(withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) }));
        rest.onPressOut?.(e);
      }}
      onPress={(e) => {
        if (hapticOnPress) haptic[hapticOnPress]();
        onPress?.(e);
      }}
    >
      <Animated.View style={[style, a, disabled && { opacity: 0.45 }]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------- Botones ---------- */

export function Button({
  title,
  onPress,
  icon,
  kind = 'primary',
  disabled,
  loading,
  style,
  size = 'lg',
}: {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'ghost' | 'like' | 'swap' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'lg' | 'md' | 'sm';
}) {
  const palette = {
    primary: { bg: [colors.accent, colors.accent] as const, fg: colors.ink, border: 'transparent', dot: colors.ink, dotFg: colors.accent },
    like: { bg: [colors.accent, colors.accent] as const, fg: colors.ink, border: 'transparent', dot: colors.ink, dotFg: colors.accent },
    swap: { bg: [colors.swap, colors.swap] as const, fg: colors.ink, border: 'transparent', dot: colors.ink, dotFg: colors.swap },
    danger: { bg: [colors.pass, colors.pass] as const, fg: colors.ink, border: 'transparent', dot: colors.ink, dotFg: colors.pass },
    secondary: { bg: [veil(0.07), veil(0.07)] as const, fg: colors.text, border: veil(0.10), dot: colors.text, dotFg: colors.bg },
    ghost: { bg: ['transparent', 'transparent'] as const, fg: colors.text, border: colors.lineHi, dot: colors.text, dotFg: colors.bg },
  }[kind];
  const h = size === 'lg' ? 56 : size === 'md' ? 46 : 36;
  return (
    <PressableScale onPress={onPress} disabled={disabled || loading} containerStyle={style} hapticOnPress="medium">
      <LinearGradient
        colors={palette.bg}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.btn,
          {
            height: h,
            borderColor: palette.border,
            paddingLeft: size === 'sm' ? 14 : 22,
            paddingRight: icon && size !== 'sm' ? 6 : size === 'sm' ? 14 : 22,
            justifyContent: icon && size !== 'sm' ? 'space-between' : 'center',
          },
        ]}
      >
        {loading ? (
          <WaveLoader color={palette.fg} />
        ) : (
          <>
            {icon && size === 'sm' && <MaterialCommunityIcons name={icon} size={15} color={palette.fg} />}
            <T
              v={size === 'sm' ? 'small' : 'bodyStrong'}
              color={palette.fg}
              numberOfLines={1}
              style={{ fontFamily: fonts.bodyMed, letterSpacing: -0.2, flexShrink: 1 }}
            >
              {title}
            </T>
            {icon && size !== 'sm' && (
              // firma FUZZ: el ícono vive en un círculo al final de la píldora
              <View style={[styles.btnDot, { width: h - 12, height: h - 12, borderRadius: h, backgroundColor: palette.dot }]}>
                <MaterialCommunityIcons name={icon} size={size === 'lg' ? 20 : 17} color={palette.dotFg} />
              </View>
            )}
          </>
        )}
      </LinearGradient>
    </PressableScale>
  );
}

export function IconButton({
  icon,
  onPress,
  size = 44,
  color = colors.text,
  bg = veil(0.07),
  style,
  badge,
  accessibilityLabel,
}: {
  icon: IconName;
  onPress?: () => void;
  size?: number;
  color?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
  badge?: number;
  accessibilityLabel?: string;
}) {
  return (
    <PressableScale onPress={onPress} scaleTo={0.88} style={style} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <View style={[styles.iconBtn, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>
        <MaterialCommunityIcons name={icon} size={size * 0.48} color={color} />
        {!!badge && (
          <View style={styles.badge}>
            <T v="caption" color={colors.ink} style={{ fontFamily: fonts.monoMed }}>
              {badge}
            </T>
          </View>
        )}
      </View>
    </PressableScale>
  );
}

/* ---------- Chips ---------- */

export function Chip({
  label,
  active,
  onPress,
  icon,
  tone = colors.accent,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: string;
}) {
  const p = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    p.value = withTiming(active ? 1 : 0, { duration: 180 });
  }, [active, p]);
  // Los colores se resuelven fuera del worklet: veil() es JS común y no se puede llamar en el hilo de UI.
  const offBg = veil(0.05);
  const offLine = veil(0.09);
  const a = useAnimatedStyle(() => ({
    backgroundColor: p.value > 0.5 ? tone : offBg,
    borderColor: p.value > 0.5 ? tone : offLine,
  }));
  return (
    <PressableScale
      onPress={onPress}
      hapticOnPress="select"
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={label}
      hitSlop={{ top: 6, bottom: 6 }}
    >
      <Animated.View style={[styles.chip, a]}>
        {icon && <MaterialCommunityIcons name={icon} size={15} color={active ? onTone(tone) : colors.textDim} />}
        <T v="small" color={active ? onTone(tone) : colors.textDim} style={active && { fontFamily: fonts.bodyMed }}>
          {label}
        </T>
      </Animated.View>
    </PressableScale>
  );
}

export function Tag({ label, color = colors.textDim, bg = veil(0.08), icon }: { label: string; color?: string; bg?: string; icon?: IconName }) {
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      {icon && <MaterialCommunityIcons name={icon} size={12} color={color} />}
      <T v="caption" color={color} style={{ fontFamily: fonts.monoMed, letterSpacing: 0.2 }}>
        {label}
      </T>
    </View>
  );
}

/* ---------- Avatar ---------- */

export function Avatar({ name, color, size = 40, verified, photo }: { name: string; color: string; size?: number; verified?: boolean; photo?: string }) {
  const initials = name
    .split(' ')
    .filter((w) => /^[A-ZÁÉÍÓÚÑ]/i.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <View style={{ width: size, height: size }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <LinearGradient
          colors={[color, shade(color)]}
          style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}
        >
          <T style={{ fontFamily: fonts.bodyMed, fontSize: size * 0.36, letterSpacing: -0.5 }} color={colors.ink}>
            {initials}
          </T>
        </LinearGradient>
      )}
      {verified && (
        <View style={[styles.verified, { right: -2, bottom: -2 }]}>
          <MaterialCommunityIcons name="check-decagram" size={Math.max(12, size * 0.34)} color={colors.accentText} />
        </View>
      )}
    </View>
  );
}

function shade(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 70);
  const g = Math.max(0, ((n >> 8) & 255) - 70);
  const b = Math.max(0, (n & 255) - 70);
  return `rgb(${r},${g},${b})`;
}

/* ---------- Número animado ---------- */

export function useCountUp(target: number, duration = 900, initial?: number) {
  const [v, setV] = useState(initial ?? target);
  const from = useRef(initial ?? target);
  useEffect(() => {
    const start = Date.now();
    const a = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      const e = 1 - Math.pow(1 - t, 4);
      const cur = a + (target - a) * e;
      setV(cur);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = target;
    };
  }, [target, duration]);
  return v;
}

/* ---------- Superficies ---------- */

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="label" color={colors.muted}>
          {title}
        </T>
        {action}
      </View>
      {children}
    </View>
  );
}

export const styles = themed(() => StyleSheet.create({
  btn: {
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
  },
  iconBtn: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  btnDot: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  verified: { position: 'absolute', backgroundColor: colors.bg, borderRadius: 99 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: veil(0.07),
    padding: 18,
  },
}));

/* ---------- Hoja de opciones (denunciar, bloquear, avisos) ---------- */

export type SheetOption = { label: string; icon?: IconName; tone?: string; selected?: boolean; onPress: () => void };

export function Sheet({
  visible,
  onClose,
  title,
  body,
  options,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  body?: string;
  options: SheetOption[];
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={sheetStyles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
      {visible && (
        <Animated.View entering={SlideInDown.duration(520).easing(Easing.bezier(0.16, 1, 0.3, 1))} style={sheetStyles.sheet}>
          <View style={sheetStyles.grabber} />
          <T v="h2" style={{ fontFamily: fonts.displayMed, fontSize: 22, letterSpacing: -0.6 }}>
            {title}
          </T>
          {!!body && (
            <T v="small" color={colors.textDim} style={{ marginTop: 6, lineHeight: 19 }}>
              {body}
            </T>
          )}
          <View style={{ marginTop: 16, gap: 8 }}>
            {options.map((o) => (
              <PressableScale
                key={o.label}
                scaleTo={0.98}
                hapticOnPress="select"
                accessibilityRole={o.selected === undefined ? 'button' : 'radio'}
                accessibilityState={o.selected === undefined ? undefined : { checked: o.selected }}
                onPress={() => {
                  onClose();
                  setTimeout(o.onPress, 180);
                }}
              >
                <View style={sheetStyles.option}>
                  {o.icon && <MaterialCommunityIcons name={o.icon} size={20} color={o.tone ?? colors.text} />}
                  <T v="bodyStrong" color={o.tone ?? colors.text} style={{ fontFamily: fonts.bodyMed, flex: 1 }}>
                    {o.label}
                  </T>
                  {o.selected && <MaterialCommunityIcons name="check" size={18} color={colors.accentText} />}
                </View>
              </PressableScale>
            ))}
            <PressableScale onPress={onClose} scaleTo={0.98}>
              <View style={[sheetStyles.option, { justifyContent: 'center', backgroundColor: 'transparent' }]}>
                <T v="bodyStrong" color={colors.muted}>
                  Cancelar
                </T>
              </View>
            </PressableScale>
          </View>
        </Animated.View>
      )}
    </Modal>
  );
}

const sheetStyles = themed(() => StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    padding: 20,
    paddingTop: 10,
    borderRadius: 30,
    backgroundColor: colors.cardHi,
    borderWidth: 1,
    borderColor: colors.line,
  },
  grabber: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.lineHi, marginBottom: 14 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: veil(0.05),
  },
}));
