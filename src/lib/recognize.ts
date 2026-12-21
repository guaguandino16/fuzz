import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { CATEGORIES, CONDITIONS, categoryMeta, findModel, subKey } from './catalog';
import { matchSeen, type MatchResult, type Seen } from './match';
import type { AiAnalysis, AiCandidate, Category, Condition, Defect } from './types';
import { CURRENT_YEAR, USD_ARS, appraise, roundArs } from './valuation';
import { seePhoto, visionAvailable } from './vision';

/**
 * Reconocimiento de instrumentos por foto.
 * 1. En el teléfono (iPhone): Apple Vision lee la marca y el modelo impresos y reconoce la forma;
 *    lo cruzamos con el catálogo. Sin conexión, sin claves y la foto no sale del teléfono.
 * 2. Opcional: si algún día el servidor de /server tiene IA configurada (EXPO_PUBLIC_FUZZ_API),
 *    se usa solo donde el teléfono no puede (Android, web). No hace falta para que la app funcione.
 * Si no se reconoce, el escáner dice por qué y pide elegir el modelo a mano.
 */
const API = process.env.EXPO_PUBLIC_FUZZ_API?.replace(/\/$/, '');

export const recognitionEnabled = visionAvailable || !!API;
/** La foto solo sale del teléfono si no hay reconocimiento local: ahí hay que pedir permiso. */
export const needsAiConsent = !visionAvailable;

/* ---------- ¿Hay reconocimiento disponible? ---------- */

type AiStatus = 'unknown' | 'on' | 'off';
let aiStatus: AiStatus = visionAvailable ? 'on' : API ? 'unknown' : 'off';
let checkedAt = 0;
const listeners = new Set<() => void>();
const setAiStatus = (s: AiStatus) => {
  aiStatus = s;
  listeners.forEach((f) => f());
};

/** Pregunta al servidor si tiene credenciales de Claude. Si no responde, deja que el pedido real diga qué pasó. */
export function checkRecognition() {
  if (visionAvailable || !API || Date.now() - checkedAt < 30_000) return;
  checkedAt = Date.now();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  fetch(`${API}/identify/config`, { signal: ctrl.signal })
    .then((r) => (r.ok ? (r.json() as Promise<{ enabled?: boolean }>) : null))
    .then((j) => setAiStatus(j?.enabled === true ? 'on' : 'off'))
    .catch(() => setAiStatus('off'))
    .finally(() => clearTimeout(t));
}

/** 'on' si se puede reconocer por foto (en el teléfono o en el servidor), 'off' si no. */
export function useRecognitionStatus() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      checkRecognition();
      return () => listeners.delete(cb);
    },
    () => aiStatus,
    () => aiStatus,
  );
}

export type Recognition = {
  category: Category;
  brand: string;
  model: string;
  year: number;
  condition: Condition;
  confidence: number;
  notes: string;
  /** true si coincide con un modelo del catálogo tasado */
  known: boolean;
  /** Análisis completo (candidatos, defectos, título, descripción) si el servidor lo devolvió. */
  analysis?: AiAnalysis;
};

/** Por qué no hubo reconocimiento: la pantalla lo explica en vez de fallar en silencio. */
export type RecognizeFail = 'disabled' | 'offline' | 'no_credentials' | 'not_found' | 'error';
export type RecognizeResult = { ok: true; rec: Recognition } | { ok: false; reason: RecognizeFail; hint?: RecognizeHint };
/** Lo que sí se vio aunque no alcance para saber el modelo: el tipo de instrumento o la marca. */
export type RecognizeHint = { category: Category | null; brand: string | null; readable: boolean };

/* ---------- Reconocimiento en el teléfono ---------- */

function analysisFrom(m: MatchResult, photos: number): AiAnalysis {
  const top = m.candidates[0]?.model;
  const category = top?.category ?? m.category ?? 'guitarra';
  const year = CURRENT_YEAR - 4;
  const v = top ? appraise({ category: top.category, brand: top.brand, model: top.model, year, condition: 'muy_bueno', extras: [] }) : null;
  const tips: string[] = [];
  if (!m.readable) tips.push('Saca una foto de cerca del logo o de la etiqueta con el modelo: así lo reconocemos seguro.');
  else if (m.candidates[0] && m.candidates[0].confidence < 0.4) tips.push(`Leímos ${m.brand ?? 'la marca'}, pero no el modelo. Una foto del panel o del clavijero ayuda.`);
  return {
    id: `dev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    found: !!top,
    category,
    subcategory: top?.sub ?? '',
    candidates: m.candidates.map((c) => ({ brand: c.model.brand, model: c.model.model, confidence: c.confidence, known: true })),
    yearFrom: 0,
    yearTo: 0,
    era: '',
    finish: '',
    condition: 'muy_bueno',
    defects: [],
    missingParts: [],
    title: top ? `${top.brand} ${top.model}` : '',
    description: top
      ? `${top.brand} ${top.model} (${categoryMeta(top.category).label.toLowerCase()}). Funciona bien. Cuéntale al comprador el año, el estado y qué incluye.`
      : '',
    priceLow: v?.low ?? 0,
    priceHigh: v?.high ?? 0,
    photoTips: tips,
    authenticityFlags: [],
    model: 'apple-vision',
    photos,
    createdAt: Date.now(),
  };
}

function mergeSeen(list: Seen[]): Seen {
  return { texts: list.flatMap((s) => s.texts), labels: list.flatMap((s) => s.labels) };
}

/** Reconoce una foto. Primero en el teléfono; el servidor solo si no hay reconocimiento local y está activo. */
export async function recognizePhoto(uri: string, base64?: string, mediaType = 'image/jpeg'): Promise<RecognizeResult> {
  if (visionAvailable) {
    const seen = await seePhoto(uri);
    if (!seen) return { ok: false, reason: 'error' };
    const m = matchSeen(seen);
    const hint = { category: m.category, brand: m.brand, readable: m.readable };
    const top = m.candidates[0];
    if (!top) return { ok: false, reason: 'not_found', hint };
    return {
      ok: true,
      rec: {
        category: top.model.category,
        brand: top.model.brand,
        model: top.model.model,
        year: CURRENT_YEAR - 4,
        condition: 'muy_bueno',
        confidence: top.confidence,
        notes: m.brand ? `Leímos «${m.brand}» en la foto.` : '',
        known: true,
        analysis: analysisFrom(m, 1),
      },
    };
  }
  if (!API || aiStatus !== 'on') return { ok: false, reason: 'disabled' };
  const img = await prepareImage(uri, base64, mediaType);
  return img ? recognize(img.base64, img.mediaType) : { ok: false, reason: 'error' };
}

/**
 * Achica la foto antes de mandarla: una foto de 12 MP pesa varios MB (lenta por Wi-Fi y por encima
 * del límite de 5 MB por imagen de la API). A 1280 px se ven igual el logo y los herrajes.
 */
export async function prepareImage(uri: string, fallbackB64?: string, mediaType = 'image/jpeg') {
  if (Platform.OS === 'web') return fallbackB64 ? { base64: fallbackB64, mediaType } : null;
  try {
    const img = await ImageManipulator.manipulate(uri, { maxWidth: 2560 }).resize({ width: 1280 }).renderAsync();
    const out = await img.saveAsync({ base64: true, compress: 0.72, format: SaveFormat.JPEG });
    return out.base64 ? { base64: out.base64, mediaType: 'image/jpeg' } : null;
  } catch {
    return fallbackB64 ? { base64: fallbackB64, mediaType } : null;
  }
}

export async function recognize(imageB64: string, mediaType = 'image/jpeg', timeoutMs = 45000): Promise<RecognizeResult> {
  if (!API) return { ok: false, reason: 'disabled' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(`${API}/identify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ image: imageB64, mediaType }),
        signal: ctrl.signal,
      });
    } catch {
      return { ok: false, reason: 'offline' };
    }
    if (res.status === 503) {
      setAiStatus('off');
      return { ok: false, reason: 'no_credentials' };
    }
    if (!res.ok) return { ok: false, reason: 'error' };
    const raw = (await res.json()) as Record<string, unknown>;
    const r = raw as Partial<Recognition> & { found?: boolean };
    if (!r.found || !r.brand || !r.model) return { ok: false, reason: 'not_found' };
    const analysis = Array.isArray(raw.candidates) ? parseAnalysis(raw, 1) : undefined;
    const category = CATEGORIES.some((c) => c.key === r.category) ? (r.category as Category) : 'guitarra';
    const condition = CONDITIONS.some((c) => c.key === r.condition) ? (r.condition as Condition) : 'muy_bueno';
    const ref = findModel(r.brand, r.model);
    return {
      ok: true,
      rec: {
        category: ref?.category ?? category,
        brand: ref?.brand ?? r.brand,
        model: ref?.model ?? r.model,
        year: r.year && r.year > 1900 ? r.year : new Date().getFullYear() - 5,
        condition,
        confidence: Math.max(0, Math.min(1, r.confidence ?? 0.5)),
        notes: r.notes ?? '',
        known: !!ref,
        analysis,
      },
    };
  } catch {
    return { ok: false, reason: 'error' };
  } finally {
    clearTimeout(t);
  }
}

/* ---------- Análisis completo para publicar (varias fotos) ---------- */

export type AnalyzeResult = { ok: true; analysis: AiAnalysis } | { ok: false; reason: RecognizeFail };

const SEVERITIES = ['leve', 'moderado', 'importante'] as const;
const KINDS = ['cosmetico', 'faltante', 'funcional', 'modificacion'] as const;
const strs = (v: unknown, max = 6) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, max) : []);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Convierte la respuesta del servidor en un AiAnalysis validado: nunca confía en la forma del JSON. */
export function parseAnalysis(raw: Record<string, unknown>, photos: number): AiAnalysis {
  const category = CATEGORIES.some((c) => c.key === raw.category) ? (raw.category as Category) : 'guitarra';
  const condition = CONDITIONS.some((c) => c.key === raw.condition) ? (raw.condition as Condition) : 'muy_bueno';
  const candidates: AiCandidate[] = (Array.isArray(raw.candidates) ? raw.candidates : [])
    .filter((c): c is { brand: string; model: string; confidence?: number } => !!c && typeof c.brand === 'string' && typeof c.model === 'string' && !!c.brand.trim())
    .slice(0, 3)
    .map((c) => {
      const ref = findModel(c.brand, c.model);
      return {
        brand: ref?.brand ?? c.brand.trim(),
        model: ref?.model ?? c.model.trim(),
        confidence: Math.max(0, Math.min(1, num(c.confidence) || 0.5)),
        known: !!ref,
      };
    });
  const defects: Defect[] = (Array.isArray(raw.defects) ? raw.defects : [])
    .filter((d): d is Record<string, unknown> => !!d && typeof (d as { label?: unknown }).label === 'string')
    .slice(0, 8)
    .map((d) => ({
      label: String(d.label).trim(),
      severity: SEVERITIES.includes(d.severity as Defect['severity']) ? (d.severity as Defect['severity']) : 'leve',
      area: typeof d.area === 'string' ? d.area : undefined,
      kind: KINDS.includes(d.kind as Defect['kind']) ? (d.kind as Defect['kind']) : 'cosmetico',
    }));
  const year = new Date().getFullYear();
  const yf = num(raw.year_from);
  const yt = num(raw.year_to);
  const sane = (y: number) => (y > 1900 && y <= year ? y : 0);
  const lowUsd = num(raw.price_usd_low);
  const highUsd = num(raw.price_usd_high);
  const top = candidates[0] ? findModel(candidates[0].brand, candidates[0].model) : undefined;
  const finalCategory = top?.category ?? category;
  return {
    id: `ai_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    found: raw.found !== false,
    category: finalCategory,
    // Clave de subcategoría: la del catálogo si el modelo es conocido; si no, la que propuso la IA (si es válida).
    subcategory: top?.sub ?? subKey(finalCategory, typeof raw.subcategory === 'string' ? raw.subcategory : ''),
    candidates,
    yearFrom: sane(yf),
    yearTo: sane(yt) || sane(yf),
    era: typeof raw.era === 'string' ? raw.era : '',
    finish: typeof raw.finish === 'string' ? raw.finish : '',
    condition,
    defects,
    missingParts: strs(raw.missing_parts),
    title: typeof raw.title === 'string' ? raw.title.slice(0, 80) : '',
    description: typeof raw.description === 'string' ? raw.description.slice(0, 2000) : '',
    priceLow: lowUsd > 0 ? roundArs(lowUsd * USD_ARS) : 0,
    priceHigh: highUsd >= lowUsd && highUsd > 0 ? roundArs(highUsd * USD_ARS) : 0,
    photoTips: strs(raw.photo_tips, 3),
    authenticityFlags: strs(raw.authenticity_flags, 3),
    model: typeof raw.model_id === 'string' ? raw.model_id : '',
    photos,
    createdAt: Date.now(),
  };
}

/** Manda hasta 4 fotos del mismo instrumento y devuelve la publicación sugerida. */
export async function analyzePhotos(uris: string[], timeoutMs = 75000): Promise<AnalyzeResult> {
  if (visionAvailable) {
    const seen = (await Promise.all(uris.slice(0, 4).map((u) => seePhoto(u)))).filter((s): s is Seen => !!s);
    if (!seen.length) return { ok: false, reason: 'error' };
    const analysis = analysisFrom(matchSeen(mergeSeen(seen)), seen.length);
    if (!analysis.found) return { ok: false, reason: 'not_found' };
    return { ok: true, analysis };
  }
  if (!API || aiStatus !== 'on') return { ok: false, reason: 'disabled' };
  const prepared = (await Promise.all(uris.slice(0, 4).map((u) => prepareImage(u)))).filter(
    (x): x is { base64: string; mediaType: string } => !!x,
  );
  if (!prepared.length) return { ok: false, reason: 'error' };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(`${API}/identify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ images: prepared.map((p) => ({ data: p.base64, mediaType: p.mediaType })) }),
        signal: ctrl.signal,
      });
    } catch {
      return { ok: false, reason: 'offline' };
    }
    if (res.status === 503) {
      setAiStatus('off');
      return { ok: false, reason: 'no_credentials' };
    }
    if (!res.ok) return { ok: false, reason: 'error' };
    const analysis = parseAnalysis((await res.json()) as Record<string, unknown>, prepared.length);
    if (!analysis.found || !analysis.candidates.length) return { ok: false, reason: 'not_found' };
    return { ok: true, analysis };
  } catch {
    return { ok: false, reason: 'error' };
  } finally {
    clearTimeout(t);
  }
}
