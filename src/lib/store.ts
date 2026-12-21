import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ars, setDisplayCurrency, uid, type Currency } from './format';
import { ME, SEED_USERS, seedListings } from './seed';
import { useSyncExternalStore } from 'react';
import type { SchemePref } from './theme';
import type { Category, Conversation, Listing, Message, Offer, Payout, SwipeDir, User } from './types';
import { appraise, roundArs, type ValuationInput } from './valuation';
import { categoryMeta, subLabel, subOf } from './catalog';

type PublishInput = ValuationInput & {
  description: string;
  photos: string[];
  mode: Listing['mode'];
  price: number;
  /** Si viene, se usa en vez de recalcular (por ejemplo, combinada con el rango de la IA). */
  valuation?: Listing['valuation'];
} & Partial<Pick<Listing, 'subcategory' | 'title' | 'finish' | 'defects' | 'boostRate' | 'shipping' | 'aiAnalysisId'>>;

type State = {
  users: User[];
  listings: Listing[];
  decisions: Record<string, SwipeDir>;
  history: string[];
  conversations: Conversation[];
  offers: Offer[];
  filterCats: Category[];
  onlyAffordable: boolean;
  zone: string | null; // provincia o ciudad elegida; null = todo el país
  themePref: SchemePref; // apariencia: sistema, claro u oscuro
  onboarded: boolean;
  typing: Record<string, boolean>;
  currency: Currency;
  blocked: string[]; // usuarios bloqueados
  reported: string[]; // publicaciones denunciadas (se ocultan)
  aiConsent: boolean; // aceptó mandar la foto al reconocimiento con IA
  payout: Payout | null; // cómo cobra las ventas (solo en este teléfono)
  purchases: Purchase[]; // compras pagadas con Mercado Pago
};

/** Compra protegida: el dinero queda retenido en FUZZ hasta que confirmas la entrega. */
export type Purchase = { listingId: string; ref: string; paymentId: string; amount: number; at: number; status: 'approved' | 'pending' };

type Actions = {
  swipe: (id: string, dir: SwipeDir) => { matchConvoId?: string };
  undo: () => string | undefined;
  publish: (input: PublishInput) => Listing;
  updateListing: (id: string, patch: Partial<Listing>) => void;
  /** Edita tu perfil público. */
  updateProfile: (patch: Partial<Pick<User, 'name' | 'handle' | 'city' | 'bio' | 'avatar' | 'photo' | 'plays' | 'links'>>) => void;
  removeListing: (id: string) => void;
  ensureConversation: (listingId: string) => string;
  makeOffer: (o: { listingId: string; give: string[]; cash: number; kind: Offer['kind'] }) => Offer;
  respondCounter: (offerId: string, accept: boolean) => void;
  completeOffer: (offerId: string) => void;
  sendMessage: (convoId: string, text: string) => void;
  markRead: (convoId: string) => void;
  toggleCat: (c: Category) => void;
  clearCats: () => void;
  setOnlyAffordable: (v: boolean) => void;
  setZone: (z: string | null) => void;
  setThemePref: (p: SchemePref) => void;
  setOnboarded: () => void;
  setCurrency: (c: Currency) => void;
  blockUser: (userId: string) => void;
  unblockUser: (userId: string) => void;
  reportListing: (listingId: string, reason: string) => void;
  setAiConsent: (v: boolean) => void;
  setPayout: (p: Payout | null) => void;
  sendPayout: (convoId: string) => void;
  recordPurchase: (p: Omit<Purchase, 'at'>) => string;
  replayOnboarding: () => void;
  reset: () => void;
};

const initial = (): State => ({
  users: SEED_USERS,
  listings: seedListings(),
  decisions: {},
  history: [],
  conversations: [],
  offers: [],
  filterCats: [],
  onlyAffordable: false,
  zone: null,
  themePref: 'system',
  onboarded: false,
  typing: {},
  currency: 'ARS',
  blocked: [],
  reported: [],
  aiConsent: false,
  payout: null,
  purchases: [],
});

const SELLER_REPLIES = [
  '¡Hola! Sí, sigue disponible 🙌',
  'Adelante, si quieres coordinamos para que lo pruebes.',
  'Lo tengo en casa, puedes pasar a verlo cuando quieras.',
  'Te mando más fotos más tarde, ahora estoy ensayando.',
  'Hago envío con seguro a todo el país, o nos vemos en un punto seguro.',
  '¡Adelante! Cualquier duda, pregúntame.',
];

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => {
      const userOf = (id: string) => get().users.find((u) => u.id === id);
      const listingOf = (id: string) => get().listings.find((l) => l.id === id);

      const pushMessage = (convoId: string, msg: Omit<Message, 'id' | 'at'>, unread = false) =>
        set((s) => ({
          conversations: s.conversations.map((c) =>
            c.id === convoId
              ? {
                  ...c,
                  messages: [...c.messages, { ...msg, id: uid(), at: Date.now() }],
                  unread: unread ? c.unread + 1 : c.unread,
                  updatedAt: Date.now(),
                }
              : c,
          ),
        }));

      const withTyping = (convoId: string, ms: number, fn: () => void) => {
        setTimeout(() => set((s) => ({ typing: { ...s.typing, [convoId]: true } })), Math.min(600, ms / 3));
        setTimeout(() => {
          set((s) => ({ typing: { ...s.typing, [convoId]: false } }));
          fn();
        }, ms);
      };

      const ensureConversation = (listingId: string, matched = false) => {
        const existing = get().conversations.find((c) => c.listingId === listingId);
        if (existing) {
          if (matched && !existing.matched)
            set((s) => ({ conversations: s.conversations.map((c) => (c.id === existing.id ? { ...c, matched } : c)) }));
          return existing.id;
        }
        const l = listingOf(listingId)!;
        const convo: Conversation = {
          id: uid(),
          listingId,
          withUserId: l.ownerId,
          messages: [],
          unread: 0,
          matched,
          updatedAt: Date.now(),
        };
        set((s) => ({ conversations: [convo, ...s.conversations] }));
        return convo.id;
      };

      return {
        ...initial(),

        swipe: (id, dir) => {
          set((s) => ({ decisions: { ...s.decisions, [id]: dir }, history: [...s.history, id].slice(-30) }));
          if (dir === 'pass') return {};
          const l = listingOf(id);
          if (!l) return {};
          const mine = get().listings.filter((x) => x.ownerId === ME && x.status === 'activo' && x.mode !== 'venta');
          // Match: al vendedor también le interesa algo tuyo (solo si acepta canjes)
          if (dir === 'like' && l.mode !== 'venta' && mine.length && Math.random() < 0.42) {
            const theirPick = mine[Math.floor(Math.random() * mine.length)];
            const convoId = ensureConversation(id, true);
            const seller = userOf(l.ownerId)!;
            pushMessage(convoId, {
              from: 'system',
              kind: 'system',
              text: `¡Match! A ${seller.name.split(' ')[0]} también le gustó tu ${theirPick.brand} ${theirPick.model}.`,
            });
            withTyping(convoId, 2200, () =>
              pushMessage(
                convoId,
                {
                  from: l.ownerId,
                  kind: 'text',
                  text: `¡Buenas! Vi tu ${theirPick.brand}. ¿Te interesa un canje por mi ${l.brand}? Envíame una oferta y lo hablamos.`,
                },
                true,
              ),
            );
            return { matchConvoId: convoId };
          }
          return {};
        },

        undo: () => {
          const h = get().history;
          const last = h[h.length - 1];
          if (!last) return undefined;
          set((s) => {
            const d = { ...s.decisions };
            delete d[last];
            return { decisions: d, history: s.history.slice(0, -1) };
          });
          return last;
        },

        publish: (input) => {
          const valuation = input.valuation ?? appraise(input);
          const me = userOf(ME)!;
          const listing: Listing = {
            id: uid(),
            ownerId: ME,
            category: input.category,
            subcategory: input.subcategory || undefined,
            brand: input.brand.trim(),
            model: input.model.trim(),
            year: input.year,
            condition: input.condition,
            extras: input.extras,
            description: input.description.trim(),
            photos: input.photos,
            mode: input.mode,
            price: input.price || valuation.ars,
            valuation,
            city: me.city,
            province: 'CABA',
            createdAt: Date.now(),
            status: 'activo',
            hue: Math.floor(Math.random() * 360),
            title: input.title?.trim() || undefined,
            finish: input.finish?.trim() || undefined,
            defects: input.defects?.length ? input.defects : undefined,
            boostRate: input.boostRate || undefined,
            shipping: input.shipping,
            aiAnalysisId: input.aiAnalysisId,
          };
          set((s) => ({ listings: [listing, ...s.listings] }));
          return listing;
        },

        updateProfile: (patch) => set((s) => ({ users: s.users.map((u) => (u.id === ME ? { ...u, ...patch } : u)) })),

        updateListing: (id, patch) =>
          set((s) => ({ listings: s.listings.map((l) => (l.id === id ? { ...l, ...patch } : l)) })),

        removeListing: (id) => set((s) => ({ listings: s.listings.filter((l) => l.id !== id) })),

        ensureConversation: (listingId) => ensureConversation(listingId),

        makeOffer: ({ listingId, give, cash, kind }) => {
          const l = listingOf(listingId)!;
          const convoId = ensureConversation(listingId);
          const offer: Offer = {
            id: uid(),
            listingId,
            give,
            cash: roundArs(cash),
            kind,
            status: 'pendiente',
            createdAt: Date.now(),
            convoId,
          };
          set((s) => ({ offers: [offer, ...s.offers] }));
          const giveItems = give.map((g) => listingOf(g)!).filter(Boolean);
          const desc =
            kind === 'compra'
              ? `Ofreces ${ars(offer.cash)}`
              : `Ofreces ${giveItems.map((g) => `${g.brand} ${g.model}`).join(' + ')}${
                  offer.cash > 0 ? ` + ${ars(offer.cash)}` : offer.cash < 0 ? ` (tú recibes ${ars(-offer.cash)})` : ''
                }`;
          pushMessage(convoId, { from: ME, kind: 'offer', text: desc, offerId: offer.id });

          // Respuesta simulada del vendedor
          const giveValue = giveItems.reduce((a, g) => a + g.valuation.ars, 0);
          const ratio = (giveValue + offer.cash) / l.price;
          const seller = userOf(l.ownerId)!;
          withTyping(convoId, 2600, () => {
            const cur = get().offers.find((o) => o.id === offer.id);
            if (!cur || cur.status !== 'pendiente') return;
            if (ratio >= 0.97) {
              set((s) => ({ offers: s.offers.map((o) => (o.id === offer.id ? { ...o, status: 'aceptada' } : o)) }));
              set((s) => ({ listings: s.listings.map((x) => (x.id === l.id ? { ...x, status: 'reservado' } : x)) }));
              pushMessage(
                convoId,
                {
                  from: l.ownerId,
                  kind: 'text',
                  text:
                    kind === 'compra'
                      ? '¡Trato hecho! ¿Coordinamos pago y entrega? Puedes probarlo antes.'
                      : '¡Me parece bien! Trato hecho 🤝 Coordinemos la entrega y confírmalo en la app cuando lo tengas.',
                },
                true,
              );
            } else if (ratio >= 0.78) {
              const gap = l.price - giveValue - offer.cash;
              const counterCash = roundArs(offer.cash + gap * 0.6);
              set((s) => ({
                offers: s.offers.map((o) => (o.id === offer.id ? { ...o, status: 'contraoferta', counterCash } : o)),
              }));
              pushMessage(
                convoId,
                {
                  from: l.ownerId,
                  kind: 'text',
                  text:
                    kind === 'compra'
                      ? `Está cerca, pero no llego. ¿Te va ${ars(counterCash)}? Es mi último precio.`
                      : `Me gusta la propuesta, pero me queda corta. Si sumas ${ars(counterCash)} en total lo cerramos.`,
                },
                true,
              );
            } else {
              set((s) => ({ offers: s.offers.map((o) => (o.id === offer.id ? { ...o, status: 'rechazada' } : o)) }));
              pushMessage(
                convoId,
                {
                  from: l.ownerId,
                  kind: 'text',
                  text: `Gracias, ¡de verdad! Pero estamos lejos en valor. Si quieres arma otra propuesta. — ${seller.name.split(' ')[0]}`,
                },
                true,
              );
            }
          });
          return offer;
        },

        respondCounter: (offerId, accept) => {
          const o = get().offers.find((x) => x.id === offerId);
          if (!o) return;
          if (accept) {
            set((s) => ({
              offers: s.offers.map((x) => (x.id === offerId ? { ...x, status: 'aceptada', cash: x.counterCash ?? x.cash } : x)),
              listings: s.listings.map((x) => (x.id === o.listingId ? { ...x, status: 'reservado' } : x)),
            }));
            pushMessage(o.convoId, { from: ME, kind: 'text', text: `Acepto la contraoferta de ${ars(o.counterCash ?? o.cash)} 🤝` });
            const l = listingOf(o.listingId)!;
            withTyping(o.convoId, 1600, () =>
              pushMessage(o.convoId, { from: l.ownerId, kind: 'text', text: '¡Genial! Cerramos así. Avísame cuándo te viene bien.' }, true),
            );
          } else {
            set((s) => ({ offers: s.offers.map((x) => (x.id === offerId ? { ...x, status: 'rechazada' } : x)) }));
            pushMessage(o.convoId, { from: ME, kind: 'text', text: 'Esta vez paso, ¡gracias igual!' });
          }
        },

        completeOffer: (offerId) => {
          const o = get().offers.find((x) => x.id === offerId);
          if (!o) return;
          const l = listingOf(o.listingId)!;
          set((s) => ({
            offers: s.offers.map((x) => (x.id === offerId ? { ...x, status: 'completada' } : x)),
            listings: s.listings.map((x) => {
              if (x.id === o.listingId) return { ...x, ownerId: ME, status: 'coleccion', createdAt: Date.now() };
              if (o.give.includes(x.id)) return { ...x, ownerId: l.ownerId, status: 'coleccion' };
              return x;
            }),
            users: s.users.map((u) => (u.id === ME || u.id === l.ownerId ? { ...u, trades: u.trades + 1 } : u)),
          }));
          pushMessage(o.convoId, {
            from: 'system',
            kind: 'system',
            text: `Entrega confirmada. El ${l.brand} ${l.model} ya está en tu colección.`,
          });
        },

        sendMessage: (convoId, text) => {
          const c = get().conversations.find((x) => x.id === convoId);
          if (!c || !text.trim()) return;
          pushMessage(convoId, { from: ME, kind: 'text', text: text.trim() });
          const reply = SELLER_REPLIES[Math.floor(Math.random() * SELLER_REPLIES.length)];
          withTyping(convoId, 1400 + Math.random() * 1200, () =>
            pushMessage(convoId, { from: c.withUserId, kind: 'text', text: reply }, true),
          );
        },

        markRead: (convoId) =>
          set((s) => ({ conversations: s.conversations.map((c) => (c.id === convoId ? { ...c, unread: 0 } : c)) })),

        toggleCat: (c) =>
          set((s) => ({
            filterCats: s.filterCats.includes(c) ? s.filterCats.filter((x) => x !== c) : [...s.filterCats, c],
          })),
        clearCats: () => set({ filterCats: [] }),
        setOnlyAffordable: (v) => set({ onlyAffordable: v }),
        setZone: (z) => set({ zone: z }),
        setThemePref: (p) => set({ themePref: p }),
        setOnboarded: () => set({ onboarded: true }),
        setCurrency: (c) => {
          setDisplayCurrency(c);
          set({ currency: c });
        },
        blockUser: (userId) =>
          set((s) => ({
            blocked: s.blocked.includes(userId) ? s.blocked : [...s.blocked, userId],
            conversations: s.conversations.filter((c) => c.withUserId !== userId),
          })),
        unblockUser: (userId) => set((s) => ({ blocked: s.blocked.filter((b) => b !== userId) })),
        // En producción la denuncia va al backend de moderación; aquí se oculta al instante.
        reportListing: (listingId) =>
          set((s) => ({ reported: s.reported.includes(listingId) ? s.reported : [...s.reported, listingId] })),
        setAiConsent: (v) => set({ aiConsent: v }),
        setPayout: (p) => set({ payout: p }),
        recordPurchase: (p) => {
          const l = listingOf(p.listingId);
          const convoId = ensureConversation(p.listingId);
          const already = get().purchases.find((x) => x.ref === p.ref);
          set((s) => ({
            purchases: already
              ? s.purchases.map((x) => (x.ref === p.ref ? { ...x, ...p } : x))
              : [{ ...p, at: Date.now() }, ...s.purchases],
            listings: p.status === 'approved' ? s.listings.map((x) => (x.id === p.listingId ? { ...x, status: 'reservado' } : x)) : s.listings,
          }));
          if (already?.status === p.status) return convoId;
          const amount = ars(p.amount);
          pushMessage(convoId, {
            from: 'system',
            kind: 'system',
            text:
              p.status === 'approved'
                ? `Pagaste ${amount} con Mercado Pago (operación ${p.paymentId}). El dinero queda protegido en FUZZ hasta que confirmes que recibiste el instrumento.`
                : `Tu pago de ${amount} con Mercado Pago está en proceso (operación ${p.paymentId}). Te avisamos cuando se acredite.`,
          });
          if (p.status === 'approved' && l) {
            withTyping(convoId, 1800, () =>
              pushMessage(convoId, { from: l.ownerId, kind: 'text', text: '¡Genial, ya me llegó el aviso! ¿Coordinamos la entrega? Puedo esta semana.' }, true),
            );
          }
          return convoId;
        },

        sendPayout: (convoId) => {
          const p = get().payout;
          const c = get().conversations.find((x) => x.id === convoId);
          if (!p || !c) return;
          pushMessage(convoId, { from: ME, kind: 'payout', text: 'Mis datos para el pago', payout: p });
          withTyping(convoId, 1800, () =>
            pushMessage(convoId, { from: c.withUserId, kind: 'text', text: '¡Gracias! Te aviso apenas te transfiero.' }, true),
          );
        },
        replayOnboarding: () => set({ onboarded: false }),
        reset: () => {
          setDisplayCurrency('ARS');
          set(initial());
        },
      };
    },
    {
      name: 'fuzz-v2',
      version: 3,
      // v3: categorías nuevas (MIDI, interfaces, micrófonos, DJ…) y subcategorías. Las publicaciones de ejemplo
      // se actualizan y se suman las nuevas; lo que publicaste tú queda igual.
      migrate: (persisted, version) => {
        const s = persisted as Partial<State>;
        if (version < 3 && Array.isArray(s.listings)) {
          const seeds = new Map(seedListings().map((l) => [l.id, l]));
          const have = new Set(s.listings.map((l) => l.id));
          s.listings = [
            ...s.listings.map((l) => {
              const seed = seeds.get(l.id);
              return seed && l.ownerId !== ME ? { ...l, category: seed.category, subcategory: seed.subcategory } : l;
            }),
            ...[...seeds.values()].filter((l) => !have.has(l.id) && l.ownerId !== ME),
          ];
        }
        return s as State;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ typing, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        if (state?.currency) setDisplayCurrency(state.currency);
      },
    },
  ),
);

/** true cuando el estado guardado ya se leyó del teléfono (evita decidir con datos vacíos). */
export function useHydrated() {
  return useSyncExternalStore(
    (cb) => useStore.persist.onFinishHydration(cb),
    () => useStore.persist.hasHydrated(),
    () => false,
  );
}

/* ---------- Selectores ---------- */

export const lockedIds = (s: State) =>
  new Set(
    s.offers
      .filter((o) => o.status === 'pendiente' || o.status === 'contraoferta' || o.status === 'aceptada')
      .flatMap((o) => o.give),
  );

export function useMyListings() {
  const listings = useStore((s) => s.listings);
  return listings.filter((l) => l.ownerId === ME);
}

/** Saldo de canje: lo que valen tus instrumentos disponibles para canjear. */
export function useCredit() {
  const listings = useStore((s) => s.listings);
  const offers = useStore((s) => s.offers);
  const locked = lockedIds({ offers } as State);
  const tradeable = listings.filter(
    (l) => l.ownerId === ME && (l.status === 'activo' || l.status === 'coleccion') && l.mode !== 'venta',
  );
  const total = tradeable.reduce((a, l) => a + l.valuation.ars, 0);
  const available = tradeable.filter((l) => !locked.has(l.id)).reduce((a, l) => a + l.valuation.ars, 0);
  return { total, available, count: tradeable.length };
}

export function useDeck() {
  const listings = useStore((s) => s.listings);
  const decisions = useStore((s) => s.decisions);
  const filterCats = useStore((s) => s.filterCats);
  const onlyAffordable = useStore((s) => s.onlyAffordable);
  const zone = useStore((s) => s.zone);
  const hidden = useHidden();
  const { available } = useCredit();
  return listings.filter(
    (l) =>
      l.ownerId !== ME &&
      !hidden(l) &&
      l.status === 'activo' &&
      !decisions[l.id] &&
      (!filterCats.length || filterCats.includes(l.category)) &&
      (!onlyAffordable || (l.mode !== 'venta' && l.price <= available)) &&
      (!zone || l.province === zone),
  );
}

/** Zonas con publicaciones activas (provincia o ciudad), con cuántas hay en cada una. */
export function useZones() {
  const listings = useStore((s) => s.listings);
  const counts = new Map<string, number>();
  for (const l of listings) {
    if (l.ownerId === ME || l.status !== 'activo') continue;
    counts.set(l.province, (counts.get(l.province) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
}

/** Catálogo: todo lo publicado (aunque ya lo hayas deslizado), con los mismos filtros que el mazo. */
export function useCatalog() {
  const listings = useStore((s) => s.listings);
  const filterCats = useStore((s) => s.filterCats);
  const onlyAffordable = useStore((s) => s.onlyAffordable);
  const zone = useStore((s) => s.zone);
  const hidden = useHidden();
  const { available } = useCredit();
  return listings.filter(
    (l) =>
      l.ownerId !== ME &&
      !hidden(l) &&
      l.status === 'activo' &&
      (!filterCats.length || filterCats.includes(l.category)) &&
      (!onlyAffordable || (l.mode !== 'venta' && l.price <= available)) &&
      (!zone || l.province === zone),
  );
}

/** Destacados: las mejores oportunidades (pide menos de lo que vale) y vendedores con más canjes. */
export function featuredOf(list: Listing[], n = 5) {
  const score = (l: Listing) => (l.valuation.ars - l.price) / Math.max(1, l.valuation.ars) + (l.valuation.confidence ?? 0) * 0.05;
  return [...list].sort((a, b) => score(b) - score(a)).slice(0, n);
}

/** Oculta publicaciones denunciadas y de usuarios bloqueados. */
export function useHidden() {
  const blocked = useStore((s) => s.blocked);
  const reported = useStore((s) => s.reported);
  return (l: Pick<Listing, 'id' | 'ownerId'>) => blocked.includes(l.ownerId) || reported.includes(l.id);
}

/** Suscribe el componente a la moneda elegida para que se re-renderice al cambiarla. */
export const useCurrency = () => useStore((s) => s.currency);

export const useUser = (id: string) => useStore((s) => s.users.find((u) => u.id === id));
export const useListing = (id: string) => useStore((s) => s.listings.find((l) => l.id === id));

export function listingTitle(l: Pick<Listing, 'brand' | 'model'>) {
  return `${l.brand} ${l.model}`.trim();
}

export function listingSubtitle(l: Listing) {
  return `${subLabel(l.category, subOf(l)) || categoryMeta(l.category).label} · ${l.year}`;
}

/** Nombre que se muestra: tu perfil usa el de tu cuenta hasta que lo edites. */
export function displayName(u: User, sessionName?: string) {
  return u.id === ME && u.name === 'Tú' && sessionName ? sessionName : u.name;
}
