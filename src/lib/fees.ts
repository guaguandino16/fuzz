/**
 * FUZZ · motor de comisiones.
 *
 * Función pura: la usan la app (para mostrar en vivo cuánto cobra el vendedor) y el servidor
 * (para cobrar). Mismo código en los dos lados, así lo que ve el vendedor es lo que se liquida.
 *
 * Reglas:
 *  - Publicar es gratis. Solo se cobra cuando la venta se completa con Compra protegida.
 *  - Comisión por venta: % sobre el total de la orden (precio + envío), con mínimo y tope por moneda.
 *  - Procesamiento del pago: % + fijo, configurable según la tarifa de la pasarela.
 *  - Destacado: % que el vendedor ofrece para subir en las búsquedas. Solo se descuenta si se vende.
 *  - Envío y protección: opcionales; cada uno lo paga el comprador o el vendedor.
 *  - IVA sobre comisiones, configurable por país.
 *  - Todo es local: una moneda por país, sin conversiones ni cargos internacionales.
 *
 * Los montos se calculan en unidades mínimas enteras (centavos o pesos, según `minorUnit`)
 * para que no aparezcan errores de redondeo de punto flotante.
 *
 * Importante: este archivo no puede importar nada de React Native; el servidor lo carga directo con Node.
 */

export type FeeCurrency = 'ARS' | 'CLP' | 'UYU' | 'MXN' | 'COP' | 'PEN' | 'BRL';
export type Payer = 'buyer' | 'seller';

export type FeeSchedule = {
  /** Se guarda en cada transacción: si las tarifas cambian, las ventas viejas no se recalculan. */
  version: string;
  currency: FeeCurrency;
  /** Cuántas unidades de la moneda forman la unidad mínima de cobro (1 = pesos enteros, 0.01 = centavos). */
  minorUnit: number;
  selling: {
    rate: number;
    /** Comisión mínima por venta (en la moneda). */
    min: number;
    /** Tope por venta (en la moneda). */
    max: number;
    /** Si la comisión se calcula también sobre el envío. */
    includeShipping: boolean;
  };
  processing: {
    /** Tarifa de la pasarela. Cárgala desde tu cuenta: cambia según el plazo de acreditación. */
    rate: number;
    fixed: number;
    label: string;
  };
  /** IVA u otro impuesto sobre las comisiones (0 si no aplica). */
  taxRate: number;
  taxLabel: string;
  boost: {
    /** Opciones que ve el vendedor, como fracción del precio. */
    options: number[];
    maxRate: number;
    /** Tope en moneda de lo que puede costar un destacado. */
    maxAmount: number;
  };
  protection: {
    rate: number;
    min: number;
    max: number;
  };
};

/** Argentina. Valores de ejemplo: ajústalos a tu tarifa real antes de cobrar. */
export const FEES_AR: FeeSchedule = {
  version: 'ar-2026-12',
  currency: 'ARS',
  minorUnit: 1,
  selling: { rate: 0.05, min: 1_500, max: 250_000, includeShipping: true },
  processing: { rate: 0.0629, fixed: 0, label: 'Procesamiento Mercado Pago' },
  taxRate: 0.21,
  taxLabel: 'IVA sobre comisiones',
  boost: { options: [0, 0.02, 0.04, 0.08], maxRate: 0.15, maxAmount: 400_000 },
  protection: { rate: 0.02, min: 1_000, max: 60_000 },
};

export const SCHEDULES: Record<string, FeeSchedule> = { AR: FEES_AR };

export type FeeInput = {
  /** Precio del instrumento. */
  price: number;
  /** Costo del envío (0 = retiro en persona). */
  shipping?: number;
  shippingPaidBy?: Payer;
  /** Seguro contra daño o pérdida en el envío. */
  protection?: boolean;
  protectionPaidBy?: Payer;
  /** Fracción del precio ofrecida para destacar la publicación (0 = sin destacar). */
  boostRate?: number;
  /**
   * protected: la compra pasa por FUZZ (se cobran comisiones).
   * direct: comprador y vendedor arreglan el pago entre ellos; FUZZ no cobra nada.
   */
  channel?: 'protected' | 'direct';
};

export type FeeKind = 'selling' | 'processing' | 'tax' | 'boost' | 'shipping' | 'protection';

export type FeeLine = {
  kind: FeeKind;
  label: string;
  amount: number;
  payer: Payer;
  /** Sobre qué monto se calculó (0 si es fijo). */
  base: number;
  rate: number;
  /** Se aplicó el mínimo o el tope. */
  clamped?: 'min' | 'max';
};

export type FeeQuote = {
  scheduleVersion: string;
  currency: FeeCurrency;
  channel: 'protected' | 'direct';
  price: number;
  /** Lo que paga el comprador. */
  buyerTotal: number;
  /** Total de la orden sobre el que se calcula la comisión de venta. */
  orderAmount: number;
  lines: FeeLine[];
  /** Todo lo que se descuenta al vendedor. */
  sellerFees: number;
  /** Lo que recibe el vendedor. Nunca negativo. */
  sellerNet: number;
  /** Ingreso de FUZZ antes de impuestos (venta + destacado + margen de protección). */
  platformRevenue: number;
  /** Comisiones de venta y destacado como fracción del precio (para mostrar "pagas X %"). */
  effectiveRate: number;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Redondea a la unidad mínima de la moneda, mitad hacia arriba. */
export function roundMoney(n: number, minorUnit = 1) {
  return Math.round(n / minorUnit + 1e-9) * minorUnit;
}

function bounded(base: number, rate: number, min: number, max: number) {
  const raw = base * rate;
  if (raw < min) return { amount: min, clamped: 'min' as const };
  if (raw > max) return { amount: max, clamped: 'max' as const };
  return { amount: raw, clamped: undefined };
}

/**
 * Calcula la liquidación completa de una venta. Pura y determinista: mismo input, mismo resultado.
 */
export function quoteFees(input: FeeInput, s: FeeSchedule = FEES_AR): FeeQuote {
  const r = (n: number) => roundMoney(n, s.minorUnit);
  const price = r(Math.max(0, input.price || 0));
  const shipping = r(Math.max(0, input.shipping || 0));
  const shippingPaidBy = input.shippingPaidBy ?? 'buyer';
  const protectionPaidBy = input.protectionPaidBy ?? 'buyer';
  const channel = input.channel ?? 'protected';

  const lines: FeeLine[] = [];

  // Envío y protección se pagan igual en los dos canales (son costos reales de un tercero).
  if (shipping > 0) {
    lines.push({ kind: 'shipping', label: 'Envío', amount: shipping, payer: shippingPaidBy, base: 0, rate: 0 });
  }
  if (input.protection && price > 0) {
    const p = bounded(price, s.protection.rate, s.protection.min, s.protection.max);
    lines.push({ kind: 'protection', label: 'Protección del envío', amount: r(p.amount), payer: protectionPaidBy, base: price, rate: s.protection.rate, clamped: p.clamped });
  }

  const buyerExtras = lines.filter((l) => l.payer === 'buyer').reduce((a, l) => a + l.amount, 0);
  const buyerTotal = price + buyerExtras;
  const orderAmount = price + shipping;

  if (channel === 'protected' && price > 0) {
    const sellingBase = s.selling.includeShipping ? orderAmount : price;
    const sell = bounded(sellingBase, s.selling.rate, s.selling.min, s.selling.max);
    const sellAmount = r(Math.min(sell.amount, sellingBase));
    lines.push({ kind: 'selling', label: 'Comisión FUZZ', amount: sellAmount, payer: 'seller', base: sellingBase, rate: s.selling.rate, clamped: sell.clamped });

    // La pasarela cobra sobre todo lo que paga el comprador.
    const proc = r(buyerTotal * s.processing.rate + s.processing.fixed);
    if (proc > 0) {
      lines.push({ kind: 'processing', label: s.processing.label, amount: proc, payer: 'seller', base: buyerTotal, rate: s.processing.rate });
    }

    const boostRate = clamp(input.boostRate ?? 0, 0, s.boost.maxRate);
    let boostAmount = 0;
    if (boostRate > 0) {
      boostAmount = r(Math.min(price * boostRate, s.boost.maxAmount));
      lines.push({ kind: 'boost', label: 'Destacado (solo si se vende)', amount: boostAmount, payer: 'seller', base: price, rate: boostRate, clamped: price * boostRate > s.boost.maxAmount ? 'max' : undefined });
    }

    if (s.taxRate > 0) {
      const taxBase = sellAmount + proc + boostAmount;
      lines.push({ kind: 'tax', label: s.taxLabel, amount: r(taxBase * s.taxRate), payer: 'seller', base: taxBase, rate: s.taxRate });
    }
  }

  const sellerFees = lines.filter((l) => l.payer === 'seller').reduce((a, l) => a + l.amount, 0);
  const sellerNet = Math.max(0, price - sellerFees);
  const platformRevenue = lines
    .filter((l) => l.kind === 'selling' || l.kind === 'boost' || l.kind === 'protection')
    .reduce((a, l) => a + l.amount, 0);
  const commission = lines.filter((l) => l.kind === 'selling' || l.kind === 'boost').reduce((a, l) => a + l.amount, 0);

  return {
    scheduleVersion: s.version,
    currency: s.currency,
    channel,
    price,
    buyerTotal,
    orderAmount,
    lines,
    sellerFees,
    sellerNet,
    platformRevenue,
    effectiveRate: price > 0 ? commission / price : 0,
  };
}

/**
 * Al revés: qué precio poner para cobrar un neto. Útil para "quiero recibir $X".
 * Búsqueda binaria sobre quoteFees, así respeta mínimos, topes e impuestos sin fórmulas aparte.
 */
export function priceForNet(net: number, input: Omit<FeeInput, 'price'> = {}, s: FeeSchedule = FEES_AR) {
  let lo = 0;
  let hi = Math.max(1, net) * 2 + s.selling.min * 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (quoteFees({ ...input, price: mid }, s).sellerNet < net) lo = mid;
    else hi = mid;
  }
  return roundMoney(Math.ceil(hi / s.minorUnit) * s.minorUnit, s.minorUnit);
}

/* ---------- Envíos: cotización local por zona ---------- */

export type ShipZone = 'local' | 'region' | 'nacional';
export type ShipSize = 'chico' | 'mediano' | 'grande';

/** Tarifas de referencia mientras no haya un acuerdo con un correo. Se reemplazan por la API del correo. */
export const SHIPPING_AR: Record<ShipSize, Record<ShipZone, number>> = {
  chico: { local: 6_500, region: 9_800, nacional: 13_500 }, // pedales, interfaces, vientos chicos
  mediano: { local: 12_000, region: 17_500, nacional: 24_000 }, // guitarras, bajos, teclados de 49/61
  grande: { local: 22_000, region: 34_000, nacional: 48_000 }, // amplis, baterías, teclados de 88
};

export function shipSizeFor(category: string): ShipSize {
  if (['pedal', 'audio', 'viento', 'interfaz', 'micro', 'beats'].includes(category)) return 'chico';
  if (category === 'ampli' || category === 'bateria' || category === 'bandoneon') return 'grande';
  return 'mediano';
}

/** Zona según ciudades: misma ciudad = local, misma provincia o AMBA = región, resto = nacional. */
export function shipZone(fromCity: string, toCity: string): ShipZone {
  const norm = (c: string) => c.toLowerCase();
  const amba = (c: string) => /caba|la plata|buenos aires|quilmes|lan[uú]s|mor[oó]n|tigre|san isidro|avellaneda/.test(norm(c));
  const a = norm(fromCity).split(',').pop()!.trim();
  const b = norm(toCity).split(',').pop()!.trim();
  if (a && a === b) return 'local';
  if (amba(fromCity) && amba(toCity)) return 'region';
  return 'nacional';
}

export function quoteShipping(category: string, fromCity: string, toCity: string) {
  const size = shipSizeFor(category);
  const zone = shipZone(fromCity, toCity);
  return { size, zone, amount: SHIPPING_AR[size][zone] };
}
