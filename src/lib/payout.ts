import type { Payout } from './types';

export type AccountCheck = { ok: boolean; kind: 'alias' | 'cbu' | 'cvu' | null; normalized: string; hint: string };

/** Dígitos verificadores de una CBU (dos bloques: 8 y 14 dígitos). */
function cbuChecksumOk(d: string) {
  const block = (digits: string, weights: number[]) => {
    const sum = weights.reduce((a, w, i) => a + w * Number(digits[i]), 0);
    return (10 - (sum % 10)) % 10 === Number(digits[weights.length]);
  };
  return block(d.slice(0, 8), [7, 1, 3, 9, 7, 1, 3]) && block(d.slice(8), [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3]);
}

/** Valida alias (6 a 20 caracteres), CBU o CVU (22 dígitos). */
export function checkAccount(raw: string): AccountCheck {
  const v = raw.trim();
  const digits = v.replace(/[\s-]/g, '');
  if (!v) return { ok: false, kind: null, normalized: '', hint: 'Completa tu alias, CBU o CVU.' };
  if (/^\d+$/.test(digits)) {
    if (digits.length !== 22) return { ok: false, kind: null, normalized: digits, hint: `CBU y CVU tienen 22 números (van ${digits.length}).` };
    // Las CVU de billeteras empiezan con 000; las CBU de bancos llevan dígitos verificadores.
    if (digits.startsWith('000')) return { ok: true, kind: 'cvu', normalized: digits, hint: 'CVU de billetera virtual.' };
    if (!cbuChecksumOk(digits)) return { ok: false, kind: null, normalized: digits, hint: 'Revisa la CBU: algún número no coincide.' };
    return { ok: true, kind: 'cbu', normalized: digits, hint: 'CBU bancaria.' };
  }
  const alias = v.toLowerCase();
  if (!/^[a-z0-9.-]+$/.test(alias)) return { ok: false, kind: null, normalized: alias, hint: 'El alias solo lleva letras, números, puntos o guiones.' };
  if (alias.length < 6 || alias.length > 20) return { ok: false, kind: null, normalized: alias, hint: 'El alias tiene entre 6 y 20 caracteres.' };
  return { ok: true, kind: 'alias', normalized: alias, hint: 'Alias.' };
}

export const METHOD_LABEL: Record<Payout['method'], string> = {
  transfer: 'Transferencia',
  mp: 'Mercado Pago',
  cash: 'Efectivo en mano',
};

/** "Mercado Pago · guitarra.roja" — para mostrar en Ajustes. */
export function payoutSummary(p: Payout | null) {
  if (!p) return 'Sin configurar';
  if (p.method === 'cash') return METHOD_LABEL.cash;
  const acc = p.account ?? '';
  const short = /^\d{22}$/.test(acc) ? `···${acc.slice(-4)}` : acc;
  return `${METHOD_LABEL[p.method]} · ${short}`;
}

/** Agrupa una CBU/CVU de a 4 para leerla mejor. */
export function prettyAccount(acc?: string) {
  if (!acc) return '';
  return /^\d{22}$/.test(acc) ? acc.replace(/(\d{4})(?=\d)/g, '$1 ') : acc;
}
