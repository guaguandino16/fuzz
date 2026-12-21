/**
 * Pruebas de cobros: el precio sale del servidor, los montos se verifican y los avisos exigen firma.
 * Mercado Pago se simula reemplazando fetch; los datos van a una carpeta temporal.
 *
 *   npm test
 */
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

process.env.FUZZ_DATA_DIR = mkdtempSync(join(tmpdir(), 'fuzz-pagos-'));
process.env.MP_ACCESS_TOKEN = 'TEST-token-de-prueba';
process.env.MP_WEBHOOK_SECRET = 'secreto-de-prueba';

const { handlePayments, validSignature } = await import('./payments.ts');
const { handleListings, getListing } = await import('./listings.ts');

/* ---------- Mercado Pago simulado ---------- */
let lastPreference: { items: { unit_price: number; title: string }[]; metadata: { expected_amount: number } } | undefined;
let payments: Record<string, unknown>[] = [];
globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
  const u = String(input);
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.endsWith('/checkout/preferences')) {
    lastPreference = JSON.parse(String(init?.body));
    return ok({ init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1' });
  }
  if (u.includes('/v1/payments/search')) return ok({ results: payments });
  const m = u.match(/\/v1\/payments\/(\d+)$/);
  if (m) return ok(payments.find((p) => String(p.id) === m[1]) ?? {});
  return new Response('{}', { status: 404 });
}) as typeof fetch;

/* ---------- pedidos de mentira ---------- */
type Reply = { status: number; body: Record<string, unknown> };
async function call(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;
  Object.assign(req, { method, url, headers });
  let status = 0;
  let text = '';
  const res = {
    setHeader() {},
    writeHead(s: number) {
      status = s;
      return res;
    },
    end(t?: string) {
      text = t ?? '';
      return res;
    },
  } as unknown as ServerResponse;
  if (!(await handleListings(req, res))) await handlePayments(req, res);
  return { status, body: text ? JSON.parse(text) : {} };
}

/* 1. El precio de una publicación de ejemplo sale del servidor, aunque el celular mande otro. */
const l1 = getListing('l1')!;
assert.ok(l1 && l1.price > 100_000, 'la publicación de ejemplo l1 existe con su precio');
let r = await call('POST', '/pagos/checkout', { listingId: 'l1', price: 1, title: 'regalo', delivery: 'retiro' });
assert.equal(r.status, 200);
assert.equal(lastPreference!.items[0].unit_price, l1.price, 'Mercado Pago cobra el precio guardado, no el del pedido');
assert.equal(lastPreference!.items[0].title, l1.title);
const ref = String(r.body.ref);
const expected = Number(r.body.amount);
assert.equal(lastPreference!.metadata.expected_amount, expected);

/* 2. Publicaciones desconocidas o solo de canje no se cobran. */
assert.equal((await call('POST', '/pagos/checkout', { listingId: 'no-existe', price: 10 })).status, 404);
const canje = ['l3'].find((id) => getListing(id)?.mode === 'canje');
if (canje) assert.equal((await call('POST', '/pagos/checkout', { listingId: canje })).status, 409);

/* 3. Un pago aprobado por menos plata no cuenta como pagado. */
payments = [{ id: 111, status: 'approved', external_reference: ref, transaction_amount: expected - 5000, currency_id: 'ARS' }];
r = await call('GET', `/pagos/estado?ref=${ref}`);
assert.equal(r.body.status, 'rejected');
assert.equal(r.body.detail, 'amount_mismatch');
assert.equal(getListing('l1')!.status, 'activo', 'la publicación sigue a la venta');

/* 4. En otra moneda tampoco. */
payments = [{ id: 112, status: 'approved', external_reference: ref, transaction_amount: expected, currency_id: 'USD' }];
assert.equal((await call('GET', `/pagos/estado?ref=${ref}`)).body.status, 'rejected');

/* 5. El pago correcto se aprueba, reserva la publicación y no se puede volver a comprar. */
payments = [{ id: 113, status: 'approved', external_reference: ref, transaction_amount: expected, currency_id: 'ARS' }];
r = await call('GET', `/pagos/estado?ref=${ref}`);
assert.equal(r.body.status, 'approved');
assert.equal(r.body.paymentId, '113');
assert.equal(getListing('l1')!.status, 'reservado');
assert.equal((await call('POST', '/pagos/checkout', { listingId: 'l1' })).status, 409);

/* 6. Referencias que el servidor no creó no se consultan. */
assert.equal((await call('GET', '/pagos/estado?ref=fuzz_l2_inventada')).status, 404);

/* 7. Publicaciones de vendedores: la clave de edición protege el precio. */
const mine = { id: 'abc123xyz', title: 'Gibson Les Paul Standard', price: 3_500_000, category: 'guitarra', city: 'Rosario', mode: 'venta' };
r = await call('POST', '/publicaciones', mine);
assert.equal(r.status, 201);
const key = String(r.body.key);
assert.ok(key.length >= 30, 'devuelve una clave de edición');
assert.equal((await call('POST', '/publicaciones', { ...mine, price: 1 })).status, 403, 'sin clave no se cambia el precio');
assert.equal((await call('POST', '/publicaciones', { ...mine, price: 1, key: 'otra' })).status, 403, 'con otra clave tampoco');
assert.equal(getListing('abc123xyz')!.price, 3_500_000);
assert.equal((await call('POST', '/publicaciones', { ...mine, price: 3_200_000, key })).status, 200, 'con su clave sí');
assert.equal(getListing('abc123xyz')!.price, 3_200_000);
assert.equal((await call('POST', '/publicaciones', { ...mine, id: 'l1', price: 1 })).status, 403, 'no se pisan las de ejemplo');
assert.equal((await call('POST', '/publicaciones', { ...mine, id: 'p2', price: -3 })).status, 400);
assert.equal((await call('POST', '/publicaciones', { ...mine, id: 'p3', price: 1e12 })).status, 400);
r = await call('POST', '/pagos/checkout', { listingId: 'abc123xyz', price: 10 });
assert.equal(r.status, 200);
assert.equal(lastPreference!.items[0].unit_price, 3_200_000);
const ref2 = String(r.body.ref);
const expected2 = lastPreference!.metadata.expected_amount;

/* 8. Firma de los avisos: vectores calculados aparte con HMAC-SHA256. */
const now = 1_765_900_000_000;
const sig = 'ts=1765900000,v1=30b67a7d0e2b106496353319910d714bbae4c4123b7865dc527bad5fb45076c7';
const rid = 'bb56a2f1-6aae-46ac-982e-9dcd3581d08e';
assert.equal(validSignature(sig, rid, '123456789', 'secreto-de-prueba', now), true);
assert.equal(validSignature(sig, rid, '123456780', 'secreto-de-prueba', now), false, 'otro pago');
assert.equal(validSignature(sig, rid, '123456789', 'otra-clave', now), false, 'otra clave');
assert.equal(validSignature(sig, rid, '123456789', 'secreto-de-prueba', now + 3600_000), false, 'aviso viejo');
assert.equal(validSignature(undefined, rid, '123456789', 'secreto-de-prueba', now), false);
assert.equal(validSignature('ts=1765900000,v1=zz', rid, '123456789', 'secreto-de-prueba', now), false);
assert.equal(
  validSignature('ts=1765900000,v1=508a17eee620e50edebdbb005855845996bde14884a9bc0828c7e2e452343dac', 'abc', undefined, 'secreto-de-prueba', now),
  true,
  'sin data.id el par se omite',
);

/* 9. Un aviso sin firma válida se rechaza y no toca nada. */
r = await call('POST', '/pagos/aviso?data.id=113&type=payment', { data: { id: '113' } }, { 'x-signature': sig, 'x-request-id': rid });
assert.equal(r.status, 401);

/* 10. Un aviso firmado confirma el pago contra la API y reserva la publicación. */
const { createHmac } = await import('node:crypto');
const ts = Math.floor(Date.now() / 1000);
payments = [{ id: 200, status: 'approved', external_reference: ref2, transaction_amount: expected2, currency_id: 'ARS' }];
const v1 = createHmac('sha256', 'secreto-de-prueba').update(`id:200;request-id:r-1;ts:${ts};`).digest('hex');
r = await call('POST', '/pagos/aviso?data.id=200&type=payment', {}, { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': 'r-1' });
assert.equal(r.status, 200);
await new Promise((ok) => setTimeout(ok, 50));
assert.equal(getListing('abc123xyz')!.status, 'reservado');
assert.equal((await call('GET', `/pagos/estado?ref=${ref2}`)).body.status, 'approved');

console.log('pagos: 10 grupos de pruebas OK');
