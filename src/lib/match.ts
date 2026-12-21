import { CATALOG, norm, type CatalogModel } from './catalog';
import type { Category } from './types';

/**
 * Reconocimiento sin servidor: cruza lo que el teléfono lee en la foto (texto impreso y tipo de objeto)
 * con el catálogo de modelos. Casi todos los equipos llevan la marca y el modelo escritos: en el clavijero,
 * el panel o la etiqueta. No hace falta ninguna clave ni conexión.
 */

export type SeenText = { text: string; confidence: number; height: number };
export type SeenLabel = { id: string; confidence: number };
export type Seen = { texts: SeenText[]; labels: SeenLabel[] };

export type MatchCandidate = { model: CatalogModel; confidence: number };
export type MatchResult = {
  candidates: MatchCandidate[];
  /** Tipo de instrumento según la forma de lo fotografiado (aunque no se lea ningún texto). */
  category: Category | null;
  categoryConfidence: number;
  /** Marca leída en la foto, aunque no aparezca el modelo. */
  brand: string | null;
  /** Hay texto legible en la foto (sirve para dar consejos de foto). */
  readable: boolean;
};

/** Etiquetas del clasificador de Apple → categoría. Peso bajo para las que se confunden. */
const LABELS: [RegExp, Category, number][] = [
  [/^(acoustic_guitar|classical_guitar)$/, 'acustica', 1],
  [/^(guitar|electric_guitar|string_instrument)$/, 'guitarra', 0.8],
  [/^(bass_guitar|double_bass)$/, 'bajo', 1],
  [/^(violin|viola|cello|harp|banjo|mandolin|ukulele|sitar)$/, 'cuerdas', 1],
  [/^(piano|organ|keyboard_instrument|synthesizer|harpsichord)$/, 'teclado', 0.9],
  [/^(drum|drum_set|snare_drum|cymbal|bass_drum|percussion|tambourine|conga|bongo)$/, 'bateria', 1],
  [/^(trumpet|tuba|trombone|brass_music|saxophone|woodwind|flute|clarinet|oboe|bassoon|harmonica|french_horn)$/, 'viento', 1],
  [/^(accordion|concertina|bandoneon)$/, 'bandoneon', 1],
  [/^microphone$/, 'micro', 1],
  [/^(headphones|headset|earphones)$/, 'monitor', 1],
  [/^(turntable|phonograph|record_player|vinyl)$/, 'dj', 1],
  [/^(amplifier|guitar_amplifier)$/, 'ampli', 0.8],
  [/^(speakers_music|loudspeaker|speaker)$/, 'monitor', 0.35],
];

/** Palabras del modelo que no distinguen nada (versiones, unidades, relleno). */
const WEAK = new Set(['mk', 'mkii', 'mkiii', 'mk2', 'mk3', 'mk4', 'ii', 'iii', 'iv', 'gen', 'de', 'la', 'el', 'the', 'and', 'with', 'edition', 'series', 'set', 'kit', 'pro', 'mini', 'studio', 'standard', 'player', 'classic', 'one', 'plus', 'x', 's', 'v', 'a', 'b', 'c', 'd', 'e', 'nd', 'rd', 'th', 'st']);

/** Apodos que se ven impresos en vez de la marca completa. */
const BRAND_ALIASES: Record<string, string[]> = {
  'electro harmonix': ['ehx'],
  'universal audio': ['uad', 'universal audio'],
  'native instruments': ['native instruments', 'komplete', 'maschine', 'traktor'],
  'pioneer dj': ['pioneer', 'pioneerdj'],
  'audio technica': ['audio technica', 'audiotechnica'],
  'music man': ['music man', 'ernie ball'],
  'tc electronic': ['tc electronic', 'tc'],
};

function lev(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** El OCR confunde algunas letras en logos: una o dos diferencias se toleran en palabras largas. */
function tolerance(t: string) {
  if (/\d/.test(t)) return 0; // en "2i2" o "sm58" un dígito distinto es otro modelo
  return t.length >= 8 ? 2 : t.length >= 5 ? 1 : 0;
}

type Line = { n: string; tokens: string[]; compact: string; size: number };

/** ¿Aparece `needle` dentro de `hay` con hasta `tol` letras cambiadas? ("vo ca keys" leído en vez de "volca keys") */
function fuzzyIncludes(hay: string, needle: string, tol: number) {
  if (hay.includes(needle)) return true;
  if (!tol || hay.length < needle.length - tol) return false;
  for (let len = needle.length - tol; len <= needle.length + tol; len++) {
    for (let i = 0; i + len <= hay.length; i++) if (lev(hay.slice(i, i + len), needle, tol) <= tol) return true;
  }
  return false;
}

const BRANDS = [...new Set(CATALOG.map((m) => m.brand))];

export function matchSeen(seen: Seen): MatchResult {
  const lines: Line[] = seen.texts
    .filter((t) => t.confidence >= 0.3 && t.text.trim())
    .map((t) => {
      const n = norm(t.text);
      return { n, tokens: n.split(' ').filter(Boolean), compact: n.replace(/ /g, ''), size: Math.min(1, 0.45 + t.height * 8) };
    })
    .filter((l) => l.n.length >= 2);
  const allTokens = new Map<string, number>(); // palabra → tamaño del texto donde apareció (los logos son grandes)
  for (const l of lines) for (const t of l.tokens) allTokens.set(t, Math.max(allTokens.get(t) ?? 0, l.size));
  const compactAll = lines.map((l) => l.compact).join(' ');

  const tokenHit = (t: string): number => {
    const direct = allTokens.get(t);
    if (direct) return direct;
    // palabras partidas o pegadas: "volca sample" leído como "volcasample", "SM 58" como "sm 58"
    if (t.length >= 3 && /\d/.test(t) && compactAll.includes(t)) return 0.8;
    const tol = tolerance(t);
    if (!tol) return 0;
    for (const [s, size] of allTokens) if (Math.abs(s.length - t.length) <= tol && lev(s, t, tol) <= tol) return size * 0.85;
    return 0;
  };

  // Categoría por la forma
  const catScore = new Map<Category, number>();
  for (const l of seen.labels) {
    for (const [re, cat, w] of LABELS) {
      if (re.test(l.id)) catScore.set(cat, Math.max(catScore.get(cat) ?? 0, l.confidence * w));
    }
  }
  let category: Category | null = null;
  let categoryConfidence = 0;
  for (const [c, s] of catScore) if (s > categoryConfidence) [category, categoryConfidence] = [c, s];
  if (categoryConfidence < 0.25) category = null;

  // Marcas leídas
  const brandHits = new Map<string, number>();
  for (const b of BRANDS) {
    const nb = norm(b);
    const forms = [nb, ...(BRAND_ALIASES[nb] ?? [])];
    let best = 0;
    for (const f of forms) {
      const parts = f.split(' ');
      if (parts.length > 1) {
        const joined = f.replace(/ /g, '');
        const hit = lines.find((l) => ` ${l.n} `.includes(` ${f} `) || l.compact.includes(joined));
        if (hit) best = Math.max(best, hit.size);
      } else if (f.length >= 3 || allTokens.has(f)) {
        best = Math.max(best, f.length >= 3 ? tokenHit(f) : (allTokens.get(f) ?? 0));
      }
    }
    if (best > 0) brandHits.set(b, best);
  }

  // Modelos: cuántas de sus palabras distintivas aparecen, y si aparecen juntas en un mismo renglón
  const scored: { m: CatalogModel; s: number }[] = [];
  for (const m of CATALOG) {
    const nm = norm(m.model);
    const toks = nm.split(' ').filter((t) => t && !WEAK.has(t) && !(t.length < 2 && !/\d/.test(t)));
    if (!toks.length) continue;
    let got = 0;
    let total = 0;
    let strong = false;
    for (const t of toks) {
      const w = /\d/.test(t) ? 2 : t.length >= 4 ? 1.5 : 0.8;
      total += w;
      const h = tokenHit(t);
      if (h) {
        got += w * h;
        if (/\d/.test(t) ? t.length >= 2 : t.length >= 4) strong = true;
      }
    }
    const ratio = got / total;
    const joined = nm.replace(/ /g, '');
    const tol = joined.length >= 9 ? 2 : joined.length >= 6 ? 1 : 0;
    const phrase = nm.length >= 4 && lines.some((l) => l.n.includes(nm) || fuzzyIncludes(l.compact, joined, tol));
    if (!strong && !phrase) continue;
    const brand = brandHits.get(m.brand) ?? 0;
    const cat = m.category === category ? 0.35 * categoryConfidence : 0;
    // Sin su marca, un modelo tiene que leerse entero, y una sola palabra suelta no alcanza:
    // en un panel hay muchas ("Peak", "Hall", "Cloud") que también son nombres de modelos.
    const distinctive = /\d/.test(nm) || toks.length >= 2;
    if (!brand && !(phrase && distinctive) && !(ratio >= 0.75 && toks.length >= 2)) continue;
    const s = ratio * 1.6 + (phrase ? 0.6 : 0) + brand * 1.1 + cat;
    scored.push({ m, s });
  }
  scored.sort((a, b) => b.s - a.s || a.m.usd - b.m.usd);

  // Solo la marca: proponemos sus modelos del tipo que se ve en la foto
  const topBrand = [...brandHits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  let candidates: MatchCandidate[] = scored.slice(0, 3).map(({ m, s }) => ({ model: m, confidence: Math.max(0.2, Math.min(0.97, s / 3)) }));
  if (!candidates.length && topBrand) {
    const own = CATALOG.filter((m) => m.brand === topBrand);
    // sin pista de la forma, primero el tipo de equipo que más hace esa marca (Boss → pedales)
    const freq = new Map<Category, number>();
    for (const m of own) freq.set(m.category, (freq.get(m.category) ?? 0) + 1);
    const main = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const want = category ?? main;
    const pool = own.filter((m) => m.category === want);
    candidates = (pool.length ? pool : own).slice(0, 3).map((m) => ({ model: m, confidence: 0.25 }));
  }
  // si el modelo ganador tiene categoría propia, esa manda
  if (candidates[0] && candidates[0].confidence >= 0.4) {
    category = candidates[0].model.category;
    categoryConfidence = Math.max(categoryConfidence, candidates[0].confidence);
  }
  return { candidates, category, categoryConfidence, brand: topBrand, readable: lines.length > 0 };
}
