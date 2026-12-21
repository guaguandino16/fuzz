import AsyncStorage from '@react-native-async-storage/async-storage';
import { ME, SEED_LISTING_IDS } from './seed';
import { useStore } from './store';
import type { Listing } from './types';

/**
 * Sube al servidor las publicaciones propias (precio, título, envío, estado). El cobro usa esos
 * datos y no los que manda quien compra. Al crear una, el servidor devuelve una clave de edición
 * que se guarda solo en este celular: sin ella nadie puede cambiar el precio.
 */
const API = process.env.EXPO_PUBLIC_FUZZ_API?.replace(/\/$/, '');
const KEYS = 'fuzz-listing-keys';

let keys: Record<string, string> = {};
let keysLoaded: Promise<void> | null = null;
const loadKeys = () =>
  (keysLoaded ??= AsyncStorage.getItem(KEYS)
    .then((raw) => {
      keys = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    })
    .catch(() => undefined));

/** Lo que el servidor necesita para cobrar. Si no cambia, no se vuelve a subir. */
const payload = (l: Listing, removed = false) => ({
  id: l.id,
  title: l.title || `${l.brand} ${l.model}`,
  price: l.price,
  category: l.category,
  city: l.city,
  mode: l.mode,
  status: removed ? 'retirada' : l.status,
  picture: l.photos[0]?.startsWith('https://') ? l.photos[0] : undefined,
  shipping: l.shipping,
  boostRate: l.boostRate ?? 0,
});

const synced = new Map<string, string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

async function push(l: Listing, removed: boolean) {
  if (!API) return;
  await loadKeys();
  const body = payload(l, removed);
  const sig = JSON.stringify(body);
  if (synced.get(l.id) === sig) return;
  try {
    const res = await fetch(`${API}/publicaciones`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, key: keys[l.id] }),
    });
    const out = (await res.json().catch(() => ({}))) as { key?: string };
    if (!res.ok) return; // sin conexión o rechazada: se reintenta en el próximo cambio o al abrir la app
    if (out.key) {
      keys = { ...keys, [l.id]: out.key };
      await AsyncStorage.setItem(KEYS, JSON.stringify(keys));
    }
    synced.set(l.id, sig);
  } catch {
    // Sin servidor: se vuelve a intentar más tarde.
  }
}

function schedule(l: Listing, removed = false) {
  if (SEED_LISTING_IDS.has(l.id)) return;
  clearTimeout(timers.get(l.id));
  // Se agrupan los cambios seguidos (por ejemplo, editar varios campos) en un solo envío.
  timers.set(l.id, setTimeout(() => push(l, removed), 1200));
}

let started = false;
/** Empieza a sincronizar. Llamar una vez, con la tienda ya cargada. */
export function startListingSync() {
  if (started || !API) return;
  started = true;
  const mine = () => useStore.getState().listings.filter((l) => l.ownerId === ME);
  mine().forEach((l) => schedule(l));
  useStore.subscribe((s, prev) => {
    if (s.listings === prev.listings) return;
    const before = new Map(prev.listings.filter((l) => l.ownerId === ME).map((l) => [l.id, l]));
    for (const l of s.listings) {
      if (l.ownerId !== ME) continue;
      if (before.get(l.id) !== l) schedule(l);
      before.delete(l.id);
    }
    before.forEach((l) => schedule(l, true)); // borradas: se retiran también del servidor
  });
}
