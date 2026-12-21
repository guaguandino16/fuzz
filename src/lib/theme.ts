import { Easing } from 'react-native-reanimated';

import { Appearance } from 'react-native';

/**
 * FUZZ — sistema visual, en modo oscuro y claro.
 * Negro cálido (o papel cálido) + un solo acento lima. Coral y lila solo con significado (paso, canje).
 *
 * `colors` es un objeto vivo: `applyScheme` le cambia los valores. Los estilos de cada pantalla se
 * crean con `themed(...)`, que los vuelve a calcular cuando cambia el esquema.
 */
export type Scheme = 'dark' | 'light';
export type SchemePref = Scheme | 'system';

const dark = {
  bg: '#0B0B0A',
  bgElevated: '#111110',
  card: '#151514',
  cardHi: '#1E1E1C',
  line: '#262624',
  lineHi: '#353532',
  text: '#F2F0EA',
  textDim: '#B5B3AB',
  muted: '#8C8A82', // 5,7:1 sobre bg (AA)

  accent: '#D7FF3A', // lima FUZZ (superficie o texto sobre oscuro)
  accentText: '#D7FF3A', // lima cuando es texto
  accentDeep: '#B9E61C',
  ink: '#0B0B0A', // texto sobre lima / superficies claras

  like: '#D7FF3A',
  pass: '#FF5A36',
  swap: '#C4A2FF',
  info: '#A8C7B5',

  sage: '#DCE5D6',
  cream: '#ECE9E1',

  black: '#000000',
  white: '#FFFFFF',
};

const light: typeof dark = {
  bg: '#F4F2EC',
  bgElevated: '#FBFAF6',
  card: '#FFFFFF',
  cardHi: '#ECE9E1',
  line: '#E2DFD6',
  lineHi: '#D3CFC4',
  text: '#0B0B0A',
  textDim: '#4A4843',
  muted: '#6B6962', // 4,9:1 sobre bg (AA)

  accent: '#D7FF3A',
  accentText: '#4D6B00', // oliva: 5,5:1 sobre papel
  accentDeep: '#B9E61C',
  ink: '#0B0B0A',

  // En papel estos tonos también se usan como texto: todos dan al menos 4,6:1 sobre bg, card y cardHi.
  like: '#507100',
  pass: '#BE3716',
  swap: '#6C3DFF',
  info: '#4E6F5E',

  sage: '#DCE5D6',
  cream: '#E7E3D8',

  black: '#000000',
  white: '#FFFFFF',
};

export const palettes = { dark, light };

const systemScheme = (): Scheme => (Appearance.getColorScheme() === 'light' ? 'light' : 'dark');
let current: Scheme = systemScheme();
let version = 0;

export const colors = { ...palettes[current] };

export const getScheme = () => current;
export const resolveScheme = (pref: SchemePref): Scheme => (pref === 'system' ? systemScheme() : pref);

/** Cambia el esquema. Devuelve true si cambió (hay que volver a dibujar la app). */
export function applyScheme(s: Scheme) {
  if (s === current) return false;
  current = s;
  Object.assign(colors, palettes[s]);
  version++;
  return true;
}

/** Velo: blanco translúcido en oscuro, tinta translúcida en claro (vidrio, bordes, superficies sutiles). */
export const veil = (a: number) => (current === 'dark' ? `rgba(255,255,255,${a})` : `rgba(11,11,10,${a})`);
/** El fondo con transparencia (degradés que se funden con la pantalla). */
export const scrim = (a: number) => (current === 'dark' ? `rgba(11,11,10,${a})` : `rgba(244,242,236,${a})`);

/** Estilos que siguen al esquema: se recalculan la primera vez que se leen después de un cambio. */
export function themed<T extends object>(factory: () => T): T {
  let cache: T | null = null;
  let seen = -1;
  const get = () => {
    if (seen !== version || !cache) {
      cache = factory();
      seen = version;
    }
    return cache;
  };
  return new Proxy({} as T, {
    get: (_t, k) => (get() as Record<string | symbol, unknown>)[k],
    has: (_t, k) => k in get(),
    ownKeys: () => Reflect.ownKeys(get()),
    getOwnPropertyDescriptor: (_t, k) => Object.getOwnPropertyDescriptor(get(), k),
  });
}

/** Paletas para auras / mesh gradients (imagen, no UI). */
export const mesh = {
  ember: ['#FF5A36', '#FF2E6E', '#2A0A06'],
  orchid: ['#FF4FA3', '#B23BFF', '#1A0820'],
  lilac: ['#C4A2FF', '#6E4BFF', '#120B24'],
  sage: ['#A8C7B5', '#4F7A66', '#0C1611'],
  brass: ['#F2B544', '#C8522C', '#1C0E05'],
  lime: ['#D7FF3A', '#7BC41A', '#0E1405'],
  ocean: ['#4FB3FF', '#2346C8', '#060B1C'],
} as const;

export const fonts = {
  light: 'Geist_300Light',
  display: 'Geist_500Medium',
  displayMed: 'Geist_400Regular',
  body: 'Geist_400Regular',
  bodyMed: 'Geist_500Medium',
  bodySemi: 'Geist_600SemiBold',
  bodyBold: 'Geist_700Bold',
  // Sin serif decorativa ni monoespaciada: todo en Geist, que se lee más natural.
  serif: 'Geist_500Medium',
  serifUp: 'Geist_400Regular',
  mono: 'Geist_400Regular',
  monoMed: 'Geist_500Medium',
  dots: 'Doto_800ExtraBold',
};

export const radius = { sm: 12, md: 18, lg: 26, xl: 34, pill: 999 };
export const space = (n: number) => n * 4;

/** Resortes críticamente amortiguados: llegan con peso y no rebotan (sin sobrepasar el destino). */
export const spring = {
  snappy: { damping: 34, stiffness: 280, mass: 0.8, overshootClamping: true },
  soft: { damping: 28, stiffness: 140, mass: 1, overshootClamping: true },
  bouncy: { damping: 30, stiffness: 190, mass: 0.9, overshootClamping: true },
};

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1), // easeOutExpo
  quint: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.87, 0, 0.13, 1),
};

export const dur = { micro: 240, small: 480, std: 900, large: 1400 };

/** Texto o ícono legible encima de un color de fondo: tinta sobre tonos claros, blanco sobre oscuros. */
export function onTone(hex: string) {
  const h = hex.replace('#', '');
  if (h.length < 6) return colors.ink;
  const lin = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  // punto donde tinta y blanco dan el mismo contraste
  return lum > 0.18 ? colors.ink : '#FFFFFF';
}
