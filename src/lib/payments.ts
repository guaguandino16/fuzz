import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { Listing } from './types';

/**
 * Cobros con Mercado Pago (Checkout Pro) a través del servidor de /server.
 * La app nunca ve el token de Mercado Pago ni decide si un pago está aprobado:
 * eso lo consulta el servidor contra la API de Mercado Pago.
 */
const API = process.env.EXPO_PUBLIC_FUZZ_API?.replace(/\/$/, '');

export type PayStatus = 'approved' | 'pending' | 'rejected' | 'none';
export type PayResult = { status: PayStatus; ref: string; paymentId?: string; amount?: number; detail?: string };

const asStatus = (s: unknown): PayStatus =>
  s === 'approved' ? 'approved' : s === 'pending' || s === 'in_process' || s === 'authorized' ? 'pending' : s === 'none' || s == null ? 'none' : 'rejected';

async function call<T>(path: string, init?: RequestInit, timeoutMs = 15000): Promise<T> {
  if (!API) throw new Error('sin servidor');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API}${path}`, { ...init, signal: ctrl.signal, headers: { 'content-type': 'application/json', ...init?.headers } });
    const body = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new Error(body.error ?? `error ${res.status}`);
    return body;
  } finally {
    clearTimeout(t);
  }
}

/** ¿Está configurado el cobro? (hay servidor y tiene token de Mercado Pago) */
export async function paymentsAvailable(): Promise<boolean> {
  if (!API) return false;
  try {
    const c = await call<{ enabled: boolean }>('/pagos/config', undefined, 6000);
    return !!c.enabled;
  } catch {
    return false;
  }
}

/**
 * Lo que elige quien compra. El precio, el envío y las comisiones los calcula el servidor con la
 * publicación que tiene guardada: aunque alguien modifique la app, no puede pagar menos.
 */
export type CheckoutRequest = { delivery: 'envio' | 'retiro'; buyerCity?: string };

/** Crea el pago, abre Mercado Pago y devuelve la referencia para verificarlo. */
export async function payWithMercadoPago(l: Listing, req: CheckoutRequest): Promise<{ ref: string; amount: number }> {
  const returnUrl = Linking.createURL('pago');
  const { ref, url, amount } = await call<{ ref: string; url: string; amount: number }>('/pagos/checkout', {
    method: 'POST',
    body: JSON.stringify({ listingId: l.id, returnUrl, delivery: req.delivery, buyerCity: req.buyerCity }),
  });
  // Solo abrimos páginas de Mercado Pago: si el servidor devolviera otra cosa, no se abre.
  if (!isMercadoPagoUrl(url)) throw new Error('El link de pago no es de Mercado Pago.');
  // Navegador del sistema (Safari / Custom Tab): Mercado Pago no permite pagar dentro de un WebView.
  await WebBrowser.openAuthSessionAsync(url, returnUrl);
  return { ref, amount };
}

function isMercadoPagoUrl(u: unknown): u is string {
  if (typeof u !== 'string' || !u.startsWith('https://')) return false;
  const host = u.slice(8).split(/[/?#]/)[0].toLowerCase();
  return /(^|\.)mercadopago\.com(\.[a-z]{2})?$/.test(host) || /(^|\.)mercadolibre\.com(\.[a-z]{2})?$/.test(host);
}

/** Pregunta al servidor cómo quedó el pago. Reintenta unos segundos si todavía no aparece. */
export async function verifyPayment(ref: string, tries = 5): Promise<PayResult> {
  for (let i = 0; i < tries; i++) {
    const r = await call<{ status: string; paymentId?: number | string; amount?: number; detail?: string }>(`/pagos/estado?ref=${encodeURIComponent(ref)}`);
    const status = asStatus(r.status);
    if (status !== 'none' || i === tries - 1) {
      return { status, ref, paymentId: r.paymentId != null ? String(r.paymentId) : undefined, amount: r.amount, detail: r.detail };
    }
    await new Promise((ok) => setTimeout(ok, 1500));
  }
  return { status: 'none', ref };
}
