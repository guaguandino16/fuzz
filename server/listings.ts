/**
 * FUZZ · publicaciones que conoce el servidor.
 *
 * El cobro nunca usa el precio que manda el celular de quien compra: sale de aquí.
 *  - Las publicaciones de ejemplo se calculan con el mismo código que la app (src/lib/seed.ts).
 *  - Las que crea un vendedor se registran con POST /publicaciones. La primera vez el servidor
 *    devuelve una clave de edición que solo guarda ese celular; sin ella nadie puede cambiar el
 *    precio después. Del lado del servidor solo queda el hash de la clave.
 *
 * Se guarda en server/data/listings.json. En el backend real esto es la tabla listings.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import type { Payer } from '../src/lib/fees.ts';

export type ServerListing = {
  id: string;
  title: string;
  price: number;
  category: string;
  city: string;
  mode: 'venta' | 'canje' | 'ambos';
  status: 'activo' | 'coleccion' | 'reservado' | 'vendido' | 'retirada';
  picture?: string;
  ships: boolean;
  shippingPaidBy: Payer;
  protection: boolean;
  protectionPaidBy: Payer;
  boostRate: number;
  seed?: true;
  keyHash?: string;
  updatedAt: number;
};

export const MAX_PRICE = 100_000_000; // ARS; tope de cordura para un instrumento
export const MAX_BOOST = 0.2;

// FUZZ_DATA_DIR permite apuntar a otra carpeta (las pruebas usan una temporal).
const DATA_DIR = process.env.FUZZ_DATA_DIR ? pathToFileURL(process.env.FUZZ_DATA_DIR.replace(/\/?$/, '/')) : new URL('./data/', import.meta.url);
const FILE = new URL('listings.json', DATA_DIR);

const registry = new Map<string, ServerListing>();
/** Cambios de estado de las publicaciones de ejemplo (por ejemplo, reservada tras un pago). */
const seedStatus = new Map<string, ServerListing['status']>();
const seeds = new Map<string, ServerListing>();

function load() {
  try {
    const raw = JSON.parse(readFileSync(FILE, 'utf8')) as { listings?: ServerListing[]; seedStatus?: [string, ServerListing['status']][] };
    for (const l of raw.listings ?? []) registry.set(l.id, l);
    for (const [id, st] of raw.seedStatus ?? []) seedStatus.set(id, st);
  } catch {
    // Primer arranque: no hay archivo todavía.
  }
}

function save() {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = new URL('listings.json.tmp', DATA_DIR);
  writeFileSync(tmp, JSON.stringify({ listings: [...registry.values()], seedStatus: [...seedStatus] }));
  renameSync(tmp, FILE); // escritura atómica: nunca queda un archivo a medias
}

/**
 * Carga las publicaciones de ejemplo con el código de la app. Esos módulos importan sin extensión
 * y piden fotos con require(); aquí se resuelven a .ts y las fotos no se usan.
 */
async function loadSeeds() {
  const hooks = `export async function resolve(spec, ctx, next) {
    if (/^\\.\\.?\\//.test(spec) && !/\\.[a-z]+$/i.test(spec) && ctx.parentURL && ctx.parentURL.includes('/src/lib/')) return next(spec + '.ts', ctx);
    return next(spec, ctx);
  }`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  const g = globalThis as { require?: unknown };
  const had = 'require' in g;
  if (!had) g.require = () => 0;
  try {
    type SeedListing = {
      id: string; title?: string; brand: string; model: string; price: number; category: string; city: string;
      mode: ServerListing['mode']; status: ServerListing['status']; boostRate?: number;
      shipping?: { ships: boolean; shippingPaidBy: Payer; protection: boolean; protectionPaidBy: Payer };
    };
    const { seedListings } = (await import(new URL('../src/lib/seed.ts', import.meta.url).href)) as { seedListings: () => SeedListing[] };
    for (const l of seedListings()) {
      seeds.set(l.id, {
        id: l.id,
        title: (l.title || `${l.brand} ${l.model}`).slice(0, 120),
        price: l.price,
        category: l.category,
        city: l.city,
        mode: l.mode,
        status: l.status,
        ships: l.shipping?.ships ?? false,
        shippingPaidBy: l.shipping?.shippingPaidBy ?? 'buyer',
        protection: l.shipping?.protection ?? false,
        protectionPaidBy: l.shipping?.protectionPaidBy ?? 'buyer',
        boostRate: l.boostRate ?? 0,
        seed: true,
        updatedAt: 0,
      });
    }
  } finally {
    if (!had) delete g.require;
  }
}

load();
await loadSeeds();

export function getListing(id: string): ServerListing | undefined {
  const s = seeds.get(id);
  if (s) return { ...s, status: seedStatus.get(id) ?? s.status };
  return registry.get(id);
}

export function setListingStatus(id: string, status: ServerListing['status']) {
  if (seeds.has(id)) seedStatus.set(id, status);
  else {
    const l = registry.get(id);
    if (!l) return;
    registry.set(id, { ...l, status, updatedAt: Date.now() });
  }
  save();
}

const hashKey = (k: string) => createHash('sha256').update(k).digest();
function keyMatches(key: unknown, stored: string | undefined) {
  if (typeof key !== 'string' || !stored || key.length > 200) return false;
  const a = hashKey(key);
  const b = Buffer.from(stored, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

const MODES = new Set(['venta', 'canje', 'ambos']);
const STATUSES = new Set(['activo', 'coleccion', 'reservado', 'vendido', 'retirada']);
const payer = (v: unknown): Payer => (v === 'seller' ? 'seller' : 'buyer');
const text = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

type UpsertBody = {
  id?: string;
  key?: string;
  title?: string;
  price?: number;
  category?: string;
  city?: string;
  mode?: string;
  status?: string;
  picture?: string;
  shipping?: { ships?: boolean; shippingPaidBy?: string; protection?: boolean; protectionPaidBy?: string };
  boostRate?: number;
};

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
}

async function readJson<T>(req: IncomingMessage, max = 16 * 1024): Promise<T> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new Error('too large');
    chunks.push(c as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T;
}

/** POST /publicaciones: crea o actualiza una publicación. Devuelve la clave de edición al crearla. */
async function upsert(req: IncomingMessage, res: ServerResponse) {
  let b: UpsertBody;
  try {
    b = await readJson<UpsertBody>(req);
  } catch {
    return json(res, 400, { error: 'pedido inválido' });
  }
  const id = String(b.id ?? '');
  if (seeds.has(id)) return json(res, 403, { error: 'publicación de ejemplo' });
  if (!/^[\w-]{4,40}$/.test(id)) return json(res, 400, { error: 'id inválido' });

  const price = Math.round(Number(b.price));
  const title = text(b.title, 120);
  const category = text(b.category, 30);
  const city = text(b.city, 60);
  if (!title || !category || !Number.isFinite(price) || price <= 0 || price > MAX_PRICE) {
    return json(res, 400, { error: 'datos de publicación inválidos' });
  }
  const existing = registry.get(id);
  if (existing && !keyMatches(b.key, existing.keyHash)) return json(res, 403, { error: 'no es tu publicación' });
  // Una publicación vendida no vuelve a venderse cambiando el estado desde el celular.
  const status = (STATUSES.has(String(b.status)) ? b.status : 'activo') as ServerListing['status'];
  const locked = existing && (existing.status === 'vendido' || existing.status === 'reservado') && status === 'activo';

  let key: string | undefined;
  let keyHash = existing?.keyHash;
  if (!existing) {
    key = randomBytes(24).toString('base64url');
    keyHash = hashKey(key).toString('hex');
  }
  registry.set(id, {
    id,
    title,
    price,
    category,
    city,
    mode: (MODES.has(String(b.mode)) ? b.mode : 'ambos') as ServerListing['mode'],
    status: locked ? existing!.status : status,
    picture: typeof b.picture === 'string' && b.picture.startsWith('https://') ? b.picture.slice(0, 500) : undefined,
    ships: !!b.shipping?.ships,
    shippingPaidBy: payer(b.shipping?.shippingPaidBy),
    protection: !!b.shipping?.protection,
    protectionPaidBy: payer(b.shipping?.protectionPaidBy),
    boostRate: Math.min(MAX_BOOST, Math.max(0, Number(b.boostRate) || 0)),
    keyHash,
    updatedAt: Date.now(),
  });
  save();
  json(res, existing ? 200 : 201, key ? { id, key } : { id });
}

/** Devuelve true si atendió el pedido. */
export async function handleListings(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const path = (req.url ?? '/').split('?')[0];
  if (path !== '/publicaciones') return false;
  if (req.method === 'POST') await upsert(req, res);
  else res.writeHead(405).end();
  return true;
}
