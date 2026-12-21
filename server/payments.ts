/**
 * FUZZ · cobros con Mercado Pago (Checkout Pro).
 *
 * Modelo "compra protegida": quien compra le paga a FUZZ con Mercado Pago, la dinero queda
 * retenida y se libera a la cuenta de cobro del vendedor cuando el comprador confirma que
 * recibió el instrumento.
 *
 * Variables (en server/.env):
 *   MP_ACCESS_TOKEN   Access Token de tu aplicación de Mercado Pago (de prueba mientras desarrollas).
 *   PUBLIC_URL        Opcional. URL https pública de este servidor. Mercado Pago solo acepta
 *                     back_urls https; sin ella, la app verifica el pago cuando se cierra el navegador.
 *   MP_WEBHOOK_SECRET Clave secreta de los avisos (Tus integraciones → Webhooks). Sin ella los avisos
 *                     se ignoran y el estado se consulta cuando la app lo pide.
 *
 * Reglas:
 *  - El precio, el título y quién paga el envío salen de la publicación guardada en el servidor
 *    (listings.ts), nunca del pedido del celular.
 *  - Cada cobro queda registrado con el monto esperado. Un pago solo cuenta como aprobado si
 *    Mercado Pago lo aprobó, es de esa referencia, en pesos y por ese monto.
 *  - Nunca se confía en lo que vuelve en la URL ni en el cuerpo de un aviso: el pago siempre se
 *    consulta aquí, contra la API de Mercado Pago, con el token del servidor.
 */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { FEES_AR, quoteFees, quoteShipping } from '../src/lib/fees.ts';
import { getListing, setListingStatus } from './listings.ts';

const MP = 'https://api.mercadopago.com';
const token = () => process.env.MP_ACCESS_TOKEN?.trim();
const publicUrl = () => {
  const u = process.env.PUBLIC_URL?.trim().replace(/\/$/, '');
  return u?.startsWith('https://') ? u : undefined;
};

/** Solo se rebota a la app: nunca a otro destino que llegue en la URL. */
const APP_RETURN = /^(fuzz|exp|exps):\/\/[\w.:\-/]*$/;

/** Lo único que decide quien compra: cómo lo recibe y a qué ciudad va. Todo lo demás lo fija el servidor. */
type CheckoutBody = {
  listingId?: string;
  returnUrl?: string;
  delivery?: 'envio' | 'retiro';
  buyerCity?: string;
};

/* ---------- Cobros registrados (en el backend real: tabla transactions) ---------- */

type Order = {
  ref: string;
  listingId: string;
  expected: number; // lo que tiene que pagar quien compra, en ARS
  sellerNet: number;
  createdAt: number;
  status: 'none' | 'approved' | 'pending' | 'rejected' | 'mismatch';
  paymentId?: string;
};

// FUZZ_DATA_DIR permite apuntar a otra carpeta (las pruebas usan una temporal).
const DATA_DIR = process.env.FUZZ_DATA_DIR ? pathToFileURL(process.env.FUZZ_DATA_DIR.replace(/\/?$/, '/')) : new URL('./data/', import.meta.url);
const ORDERS = new URL('orders.json', DATA_DIR);
const orders = new Map<string, Order>();
try {
  for (const o of JSON.parse(readFileSync(ORDERS, 'utf8')) as Order[]) orders.set(o.ref, o);
} catch {
  // Primer arranque.
}
function saveOrders() {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = new URL('orders.json.tmp', DATA_DIR);
  writeFileSync(tmp, JSON.stringify([...orders.values()]));
  renameSync(tmp, ORDERS);
}

/** Traduce un pago de Mercado Pago a un estado, comprobando que sea de este cobro y por el monto correcto. */
function judge(o: Order, p: Record<string, unknown>): Order['status'] {
  if (p.external_reference !== o.ref) return 'mismatch';
  const st = String(p.status);
  if (st !== 'approved') return st === 'pending' || st === 'in_process' || st === 'authorized' ? 'pending' : 'rejected';
  const amount = Number(p.transaction_amount);
  // Se tolera un peso por redondeo; nunca menos que eso.
  if (p.currency_id !== 'ARS' || !Number.isFinite(amount) || amount < o.expected - 1) return 'mismatch';
  return 'approved';
}

function settle(o: Order, p: Record<string, unknown>) {
  const status = judge(o, p);
  if (status === 'mismatch') console.error(`[pagos] pago ${String(p.id)} no coincide con ${o.ref}: ${String(p.transaction_amount)} ${String(p.currency_id)}, se esperaba ${o.expected} ARS`);
  // Un cobro aprobado no vuelve atrás por un pago viejo rechazado de la misma referencia.
  if (o.status === 'approved' && status !== 'approved') return o;
  const next: Order = { ...o, status, paymentId: p.id != null ? String(p.id) : o.paymentId };
  orders.set(o.ref, next);
  saveOrders();
  if (status === 'approved') setListingStatus(o.listingId, 'reservado');
  return next;
}

async function mp(path: string, init: RequestInit = {}) {
  const res = await fetch(`${MP}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json', ...init.headers },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw Object.assign(new Error(`mercadopago ${res.status}`), { status: res.status, body });
  return body;
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

async function readJson<T>(req: IncomingMessage, max = 64 * 1024): Promise<T> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new Error('too large');
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T;
}

/** Crea la preferencia de pago y devuelve el link de Checkout Pro. */
async function createCheckout(req: IncomingMessage, res: ServerResponse) {
  const b = await readJson<CheckoutBody>(req);
  const listingId = String(b.listingId ?? '').replace(/[^\w-]/g, '').slice(0, 40);
  const listing = listingId ? getListing(listingId) : undefined;
  if (!listing) return json(res, 404, { error: 'Esta publicación no está disponible para comprar.' });
  if (listing.status !== 'activo') return json(res, 409, { error: 'Esta publicación ya no está disponible.' });
  if (listing.mode === 'canje') return json(res, 409, { error: 'Esta publicación es solo para canje.' });
  const price = listing.price;
  const title = listing.title;

  // Liquidación con el mismo motor que ve el vendedor en la app (src/lib/fees.ts).
  const buyerCity = String(b.buyerCity ?? '').trim().slice(0, 60) || listing.city;
  const ship = b.delivery === 'envio' && listing.ships ? quoteShipping(listing.category, listing.city, buyerCity) : null;
  const quote = quoteFees(
    {
      price,
      shipping: ship?.amount ?? 0,
      shippingPaidBy: listing.shippingPaidBy,
      protection: !!ship && listing.protection,
      protectionPaidBy: listing.protectionPaidBy,
      boostRate: listing.boostRate,
      channel: 'protected',
    },
    FEES_AR,
  );
  const buyerLines = quote.lines.filter((l) => l.payer === 'buyer');

  // Referencia imposible de adivinar: con ella se consulta el estado del pago.
  const ref = `fuzz_${listingId}_${randomUUID().replace(/-/g, '')}`;
  const base = publicUrl();
  const returnUrl = b.returnUrl && APP_RETURN.test(b.returnUrl) ? b.returnUrl : 'fuzz://pago';
  const back = base ? `${base}/pagos/vuelta?app=${encodeURIComponent(returnUrl)}` : undefined;

  const pref = await mp('/checkout/preferences', {
    method: 'POST',
    body: JSON.stringify({
      items: [
        {
          id: listingId,
          title,
          quantity: 1,
          unit_price: price,
          currency_id: 'ARS',
          category_id: 'musical_instruments',
          ...(listing.picture ? { picture_url: listing.picture } : {}),
        },
        // Envío y protección van como ítems aparte: el comprador ve el detalle en Mercado Pago.
        ...buyerLines.map((l) => ({
          id: `${listingId}_${l.kind}`,
          title: l.label,
          quantity: 1,
          unit_price: l.amount,
          currency_id: 'ARS',
        })),
      ],
      external_reference: ref,
      statement_descriptor: 'FUZZ',
      ...(back ? { back_urls: { success: back, pending: back, failure: back }, auto_return: 'approved' } : {}),
      ...(base ? { notification_url: `${base}/pagos/aviso` } : {}),
      expires: true,
      expiration_date_to: new Date(Date.now() + 30 * 60_000).toISOString().replace('Z', '-00:00'),
      metadata: {
        listing_id: listingId,
        expected_amount: quote.buyerTotal,
        seller_net: quote.sellerNet,
        fee_schedule: quote.scheduleVersion,
      },
    }),
  });

  orders.set(ref, { ref, listingId, expected: quote.buyerTotal, sellerNet: quote.sellerNet, createdAt: Date.now(), status: 'none' });
  saveOrders();
  json(res, 200, { ref, url: pref.init_point, amount: quote.buyerTotal, quote, returns: !!back });
}

/** Consulta en Mercado Pago los pagos de esa compra y devuelve el estado ya verificado. */
async function status(res: ServerResponse, ref: string) {
  if (!/^fuzz_[\w-]+$/.test(ref)) return json(res, 400, { error: 'referencia inválida' });
  const order = orders.get(ref);
  if (!order) return json(res, 404, { error: 'referencia desconocida' });
  if (order.status !== 'approved') {
    const found = await mp(`/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc`);
    const results = (found.results as Record<string, unknown>[] | undefined) ?? [];
    // Si hay varios intentos, cuenta el aprobado; si no, el último.
    const p = results.find((r) => r.status === 'approved') ?? results[0];
    if (p) settle(order, p);
  }
  const o = orders.get(ref)!;
  json(res, 200, {
    ref,
    // Un pago aprobado por otro monto se informa como rechazado: la app no lo da por pagado.
    status: o.status === 'mismatch' ? 'rejected' : o.status,
    detail: o.status === 'mismatch' ? 'amount_mismatch' : undefined,
    paymentId: o.paymentId,
    amount: o.expected,
  });
}

/* ---------- Avisos de Mercado Pago (webhooks) ---------- */

const webhookSecret = () => process.env.MP_WEBHOOK_SECRET?.trim();
const TOLERANCE_S = 10 * 60;
let warnedNoSecret = false;

/**
 * Firma de Mercado Pago, igual que su SDK oficial (mercadopago/webhook/validator.py):
 * x-signature = "ts=<segundos>,v1=<hex>", y v1 = HMAC-SHA256 en hex de
 * "id:<data.id de la URL>;request-id:<x-request-id>;ts:<ts>;", omitiendo los pares vacíos.
 */
export function validSignature(signature: string | undefined, requestId: string | undefined, dataId: string | undefined, secret: string, nowMs = Date.now()) {
  if (!signature) return false;
  let ts: string | undefined;
  let v1: string | undefined;
  for (const part of signature.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).trim();
    if (k === 'ts') ts = v;
    else if (k === 'v1') v1 = v;
  }
  if (!ts || !/^\d+$/.test(ts) || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  const parts = [];
  if (dataId?.trim()) parts.push(`id:${dataId.trim()}`);
  if (requestId?.trim()) parts.push(`request-id:${requestId.trim()}`);
  parts.push(`ts:${ts}`);
  const expected = createHmac('sha256', secret).update(parts.join(';') + ';').digest();
  const got = Buffer.from(v1, 'hex');
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return false;
  // Un aviso viejo reenviado no sirve: el reloj de la firma tiene que estar cerca del nuestro.
  const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
  return Math.abs(nowMs - tsMs) <= TOLERANCE_S * 1000;
}

async function notice(req: IncomingMessage, res: ServerResponse, url: URL) {
  // El cuerpo no se usa: todo lo que importa está en la URL firmada y se confirma con la API.
  for await (const _ of req) void _;
  const secret = webhookSecret();
  if (!secret) {
    if (!warnedNoSecret) console.warn('[pagos] Sin MP_WEBHOOK_SECRET: los avisos de Mercado Pago se ignoran.');
    warnedNoSecret = true;
    return res.writeHead(200).end();
  }
  const dataId = url.searchParams.get('data.id') ?? undefined;
  const ok = validSignature(header(req, 'x-signature'), header(req, 'x-request-id'), dataId, secret);
  if (!ok) return res.writeHead(401).end();
  // Mercado Pago espera la respuesta en menos de 22 s: se contesta ya y se verifica después.
  res.writeHead(200).end();
  const type = url.searchParams.get('type') ?? url.searchParams.get('topic');
  if (type !== 'payment' || !dataId || !/^\d{1,20}$/.test(dataId) || !token()) return;
  try {
    const p = await mp(`/v1/payments/${dataId}`);
    const order = orders.get(String(p.external_reference ?? ''));
    if (order) settle(order, p);
  } catch (err) {
    console.error('[pagos] aviso', (err as Error).message);
  }
}

const header = (req: IncomingMessage, name: string) => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

/** Devuelve true si atendió el pedido. */
export async function handlePayments(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://local');
  if (!url.pathname.startsWith('/pagos')) return false;

  if (req.method === 'GET' && url.pathname === '/pagos/config') {
    json(res, 200, { enabled: !!token(), returns: !!publicUrl() });
    return true;
  }

  // Mercado Pago vuelve aquí (https) y rebotamos a la app. Los datos de la URL no se usan para nada.
  if (req.method === 'GET' && url.pathname === '/pagos/vuelta') {
    const app = url.searchParams.get('app') ?? 'fuzz://pago';
    const ref = url.searchParams.get('external_reference') ?? '';
    const target = APP_RETURN.test(app) ? app : 'fuzz://pago';
    res.writeHead(302, { location: `${target}?ref=${encodeURIComponent(ref)}` }).end();
    return true;
  }

  // Aviso de Mercado Pago: solo se acepta con firma válida y el pago se confirma con la API.
  if (url.pathname === '/pagos/aviso') {
    if (req.method !== 'POST') res.writeHead(405).end();
    else await notice(req, res, url);
    return true;
  }

  if (!token()) {
    json(res, 503, { error: 'Mercado Pago no está configurado en el servidor' });
    return true;
  }

  try {
    if (req.method === 'POST' && url.pathname === '/pagos/checkout') await createCheckout(req, res);
    else if (req.method === 'GET' && url.pathname === '/pagos/estado') await status(res, url.searchParams.get('ref') ?? '');
    else res.writeHead(404).end();
  } catch (err) {
    const e = err as Error & { status?: number; body?: unknown };
    console.error('[pagos]', e.message, e.body ?? '');
    json(res, e.status === 401 ? 502 : e.message === 'too large' ? 413 : 502, { error: 'no se pudo hablar con Mercado Pago' });
  }
  return true;
}
