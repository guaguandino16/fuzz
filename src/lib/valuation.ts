import { CATALOG, categoryMeta, conditionMeta, EXTRAS, findModel } from './catalog';
import type { Category, Condition, Extra, Valuation, ValuationFactor } from './types';

/** Cotización de referencia ARS/USD usada por el tasador (editable en un backend real). */
export const USD_ARS = 1450;
export const CURRENT_YEAR = 2026;

export type ValuationInput = {
  category: Category;
  brand: string;
  model: string;
  year: number;
  condition: Condition;
  extras: Extra[];
};

/**
 * Tasador de FUZZ.
 * Parte de un precio de referencia del modelo (o de la mediana de la categoría si no lo reconoce)
 * y aplica estado, antigüedad / vintage, extras, demanda local y prima de importación argentina.
 */
export function appraise(input: ValuationInput): Valuation {
  const cat = categoryMeta(input.category);
  const ref = findModel(input.brand, input.model);
  const sameCategory = ref && ref.category === input.category ? ref : undefined;

  let base = sameCategory?.usd ?? brandMedian(input.brand, input.category) ?? cat.fallbackUsd;
  const factors: ValuationFactor[] = [];
  let mult = 1;

  const cond = conditionMeta(input.condition);
  mult *= cond.factor;
  factors.push({ label: `Estado: ${cond.label.toLowerCase()}`, pct: cond.factor - 1 });

  const age = Math.max(0, CURRENT_YEAR - (input.year || CURRENT_YEAR));
  const premium = sameCategory?.premium ?? false;
  if (premium && age >= 25) {
    const bonus = Math.min(0.6, 0.15 + (age - 25) * 0.02);
    mult *= 1 + bonus;
    factors.push({ label: `Vintage (${age} años)`, pct: bonus });
  } else if (age > 0) {
    const dep = Math.max(0.68, 1 - age * 0.018);
    mult *= dep;
    factors.push({ label: `Antigüedad (${age} ${age === 1 ? 'año' : 'años'})`, pct: dep - 1 });
  }

  const extrasPct = input.extras.reduce((acc, e) => acc + (EXTRAS.find((x) => x.key === e)?.pct ?? 0), 0);
  if (extrasPct !== 0) {
    mult *= 1 + extrasPct;
    factors.push({ label: extrasPct > 0 ? 'Extras incluidos' : 'Modificaciones', pct: extrasPct });
  }

  if (cat.demand !== 1) {
    mult *= cat.demand;
    factors.push({ label: `Demanda de ${cat.plural.toLowerCase()} en AR`, pct: cat.demand - 1 });
  }

  if (cat.imported) {
    const prem = 0.12;
    mult *= 1 + prem;
    factors.push({ label: 'Prima por importación', pct: prem });
  }

  const usd = base * mult;
  const ars = roundArs(usd * USD_ARS);

  let confidence = sameCategory ? 0.88 : brandMedian(input.brand, input.category) ? 0.7 : 0.56;
  if (!input.year) confidence -= 0.08;
  const spread = (1 - confidence) * 0.9;

  return {
    ars,
    usd: Math.round(usd),
    low: roundArs(ars * (1 - spread)),
    high: roundArs(ars * (1 + spread)),
    confidence,
    factors,
    reference: sameCategory
      ? `${sameCategory.brand} ${sameCategory.model} · ${sameCategory.origin}`
      : `Mediana de ${cat.plural.toLowerCase()}${input.brand ? ` ${input.brand}` : ''}`,
  };
}

function brandMedian(brand: string, category: Category) {
  const list = CATALOG.filter(
    (c) => c.category === category && c.brand.toLowerCase() === brand.trim().toLowerCase(),
  ).map((c) => c.usd);
  if (!list.length) return undefined;
  list.sort((a, b) => a - b);
  return list[Math.floor(list.length / 2)];
}

export function roundArs(n: number) {
  if (n >= 1_000_000) return Math.round(n / 10_000) * 10_000;
  return Math.round(n / 1_000) * 1_000;
}

/** Qué tan parejo es un canje: valor que doy (+ efectivo) / valor que recibo. */
export function tradeBalance(giveValue: number, cash: number, targetValue: number) {
  const ratio = targetValue > 0 ? (giveValue + cash) / targetValue : 0;
  const diff = targetValue - giveValue - cash; // > 0: me falta poner
  return { ratio, diff };
}
