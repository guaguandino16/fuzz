import { USD_ARS } from './valuation';

export type Currency = 'ARS' | 'USD';
let display: Currency = 'ARS';
/** Moneda en la que se muestran los montos. Los montos se guardan siempre en pesos. */
export const setDisplayCurrency = (c: Currency) => {
  display = c;
};
export const getDisplayCurrency = () => display;

const thousands = (n: number) =>
  Math.round(Math.abs(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Pesos siempre, sin importar la moneda elegida. */
export function pesos(n: number) {
  return `${n < 0 ? '−' : ''}$\u00A0${thousands(n)}`;
}

/** Dólares siempre: recibe pesos y convierte con la cotización de referencia. */
export function dollars(nArs: number) {
  const v = nArs / USD_ARS;
  return `${v < 0 ? '−' : ''}US$\u00A0${thousands(v)}`;
}

/** Monto en la moneda elegida por el usuario (recibe pesos). */
export function ars(n: number) {
  return display === 'USD' ? dollars(n) : pesos(n);
}

/** El monto en la otra moneda, para mostrar como referencia chica. */
export function altMoney(n: number) {
  return display === 'USD' ? pesos(n) : dollars(n);
}

export function arsCompact(n: number) {
  if (display === 'USD') {
    const u = Math.abs(n) / USD_ARS;
    const sg = n < 0 ? '−' : '';
    return u >= 1000 ? `${sg}US$\u00A0${(u / 1000).toFixed(u >= 10000 ? 0 : 1).replace('.', ',')}\u00A0k` : `${sg}US$\u00A0${Math.round(u)}`;
  }
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (a >= 1_000_000) {
    const v = a / 1_000_000;
    return `${sign}$\u00A0${v.toFixed(v >= 10 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',')} M`;
  }
  if (a >= 1_000) return `${sign}$\u00A0${Math.round(a / 1_000)}\u00A0mil`;
  return `${sign}$\u00A0${Math.round(a)}`;
}

export function pct(n: number) {
  const v = Math.round(n * 100);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}%`;
}

export function timeAgo(ts: number, now = Date.now()) {
  const s = Math.max(1, Math.round((now - ts) / 1000));
  if (s < 60) return 'ahora';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `hace ${d} d`;
  return `hace ${Math.round(d / 30)} m`;
}

export function clock(ts: number) {
  const d = new Date(ts);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
