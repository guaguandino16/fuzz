export type Category =
  | 'guitarra'
  | 'bajo'
  | 'acustica'
  | 'teclado'
  | 'midi'
  | 'beats'
  | 'bateria'
  | 'viento'
  | 'cuerdas'
  | 'bandoneon'
  | 'ampli'
  | 'pedal'
  | 'interfaz'
  | 'micro'
  | 'monitor'
  | 'dj'
  | 'audio';

export type Condition = 'nuevo' | 'excelente' | 'muy_bueno' | 'bueno' | 'regular';

export type ListingMode = 'venta' | 'canje' | 'ambos';

export type Extra = 'estuche' | 'caja' | 'garantia' | 'modificado' | 'service';

export type ValuationFactor = { label: string; pct: number };

export type Valuation = {
  ars: number;
  usd: number;
  low: number;
  high: number;
  confidence: number; // 0..1
  factors: ValuationFactor[];
  reference: string; // qué modelo de referencia se usó
};

export type Listing = {
  id: string;
  ownerId: string;
  category: Category;
  /** Clave de subcategoría (ver CATEGORIES[].subs en catalog.ts). */
  subcategory?: string;
  brand: string;
  model: string;
  year: number;
  condition: Condition;
  extras: Extra[];
  description: string;
  photos: string[];
  cutout?: string; // clave de foto recortada incluida en la app
  mode: ListingMode;
  price: number; // precio pedido en ARS
  valuation: Valuation;
  city: string;
  province: string;
  createdAt: number;
  status: 'activo' | 'coleccion' | 'reservado' | 'vendido';
  hue: number; // variación del arte generado
  /** Título para compradores (lo propone la IA y el vendedor lo edita). Sin él se usa marca + modelo. */
  title?: string;
  /** Color o acabado, por ejemplo "Sunburst 3 tonos". */
  finish?: string;
  /** Detalles de estado que se ven en las fotos. */
  defects?: Defect[];
  /** Fracción del precio ofrecida para destacar; solo se cobra si se vende. */
  boostRate?: number;
  shipping?: ShippingPrefs;
  /** Análisis de IA que originó la publicación, si lo hubo. */
  aiAnalysisId?: string;
};

export type Payer = 'buyer' | 'seller';

export type ShippingPrefs = {
  /** Acepta enviar (si no, solo retiro en persona). */
  ships: boolean;
  shippingPaidBy: Payer;
  /** Ofrece protección del envío contra daño o pérdida. */
  protection: boolean;
  protectionPaidBy: Payer;
};

export type DefectSeverity = 'leve' | 'moderado' | 'importante';
export type Defect = {
  /** Qué se ve: "rayones en el golpeador", "falta una perilla". */
  label: string;
  severity: DefectSeverity;
  /** Dónde: "cuerpo", "mástil", "panel"… */
  area?: string;
  kind: 'cosmetico' | 'faltante' | 'funcional' | 'modificacion';
};

/** Una candidata de la IA para marca y modelo. */
export type AiCandidate = {
  brand: string;
  model: string;
  confidence: number;
  /** true si coincide con un modelo del catálogo tasado */
  known?: boolean;
};

/** Resultado completo del análisis de fotos (se guarda aparte de la publicación, ver server/schema.sql). */
export type AiAnalysis = {
  id: string;
  found: boolean;
  category: Category;
  subcategory: string;
  candidates: AiCandidate[];
  yearFrom: number;
  yearTo: number;
  era: string;
  finish: string;
  condition: Condition;
  defects: Defect[];
  missingParts: string[];
  title: string;
  description: string;
  priceLow: number;
  priceHigh: number;
  photoTips: string[];
  /** Alerta si hay señales de réplica o de un número de serie borrado. */
  authenticityFlags: string[];
  model: string;
  photos: number;
  createdAt: number;
};

/** Estado de una compra. Ver la máquina de estados en server/schema.sql. */
export type TransactionStatus = 'pendiente_pago' | 'pagada' | 'enviada' | 'entregada' | 'liberada' | 'cancelada' | 'reembolsada' | 'en_disputa';

export type FeeLineRecord = {
  kind: 'selling' | 'processing' | 'tax' | 'boost' | 'shipping' | 'protection';
  label: string;
  amount: number;
  payer: Payer;
  rate: number;
  base: number;
};

export type Transaction = {
  id: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  status: TransactionStatus;
  currency: string;
  price: number;
  shipping: number;
  buyerTotal: number;
  sellerNet: number;
  fees: FeeLineRecord[];
  feeScheduleVersion: string;
  paymentRef?: string;
  createdAt: number;
  updatedAt: number;
};

export type Review = {
  id: string;
  /** A quién se califica. */
  userId: string;
  fromId: string;
  stars: number;
  text: string;
  role: 'comprador' | 'vendedor' | 'canje';
  listingTitle: string;
  at: number;
};

export type User = {
  id: string;
  name: string;
  handle: string;
  city: string;
  rating: number;
  trades: number;
  verified: boolean;
  avatar: string; // color
  bio: string;
  responseMins: number;
  /** Foto de perfil (uri local o https). Sin ella se usa el color con iniciales. */
  photo?: string;
  memberSince?: number;
  /** Instrumentos que toca: guitarra, bajo… */
  plays?: Category[];
  /** Links públicos (Instagram, SoundCloud, Bandcamp…). */
  links?: string[];
};

export type MessageKind = 'text' | 'system' | 'offer' | 'payout';

/** Cómo cobra el vendedor. FUZZ no mueve el dinero: estos datos se comparten en el chat. */
export type PayoutMethod = 'transfer' | 'mp' | 'cash';
export type Payout = {
  method: PayoutMethod;
  /** alias, CBU o CVU (vacío si es efectivo) */
  account?: string;
  holder?: string;
  updatedAt: number;
};

export type Message = {
  id: string;
  from: string; // userId o 'system'
  text: string;
  at: number;
  kind: MessageKind;
  offerId?: string;
  /** copia de los datos de cobro al momento de mandarlos */
  payout?: Payout;
};

export type Conversation = {
  id: string;
  listingId: string;
  withUserId: string;
  messages: Message[];
  unread: number;
  matched: boolean;
  updatedAt: number;
};

export type OfferStatus = 'pendiente' | 'aceptada' | 'rechazada' | 'contraoferta' | 'completada';

export type Offer = {
  id: string;
  listingId: string;
  give: string[]; // ids de mis instrumentos
  cash: number; // ARS que pongo yo (negativo: me pagan a mí)
  kind: 'canje' | 'compra';
  status: OfferStatus;
  counterCash?: number;
  createdAt: number;
  convoId: string;
};

export type SwipeDir = 'like' | 'pass' | 'swap';
