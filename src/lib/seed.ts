import { stockUri } from './photos';
import { cutoutKey } from './cutouts';
import { findModel } from './catalog';
import { appraise, roundArs } from './valuation';
import type { Category, Condition, Extra, Listing, ListingMode, Review, User } from './types';

export const ME = 'me';

export const SEED_USERS: User[] = [
  { id: ME, name: 'Tú', handle: '@tu', city: 'Palermo, CABA', rating: 4.9, trades: 3, verified: true, avatar: '#D7FF3A', bio: 'Guitarrista de domingo. Busco buenos canjes.', responseMins: 5 },
  { id: 'u1', name: 'Lucía Benítez', handle: '@luciabajo', city: 'Rosario', rating: 4.9, trades: 27, verified: true, avatar: '#A8C7B5', bio: 'Bajista de sesión. Todo con service al día.', responseMins: 12 },
  { id: 'u2', name: 'Martín Ferreyra', handle: '@tincho.fx', city: 'Córdoba', rating: 4.7, trades: 41, verified: true, avatar: '#C4A2FF', bio: 'Coleccionista de pedales. Acepto canjes por fuzz raros.', responseMins: 20 },
  { id: 'u3', name: 'Sofía Quiroga', handle: '@sofi.keys', city: 'Mendoza', rating: 5.0, trades: 9, verified: true, avatar: '#FF7A45', bio: 'Tecladista. Me estoy pasando a lo modular.', responseMins: 35 },
  { id: 'u4', name: 'Diego Albornoz', handle: '@dieguitobatero', city: 'La Plata', rating: 4.6, trades: 15, verified: false, avatar: '#FF4D5E', bio: 'Baterista de rock. Achicando el estudio.', responseMins: 60 },
  { id: 'u5', name: 'Rocío Paz', handle: '@rociovientos', city: 'San Telmo, CABA', rating: 4.8, trades: 18, verified: true, avatar: '#FFE08A', bio: 'Saxofonista de jazz. Prueba en San Telmo cuando quieras.', responseMins: 25 },
  { id: 'u6', name: 'Don Aníbal Sosa', handle: '@anibal.tango', city: 'Villa Crespo, CABA', rating: 5.0, trades: 52, verified: true, avatar: '#E9E2D0', bio: '40 años tocando tango. Restauro bandoneones.', responseMins: 90 },
  { id: 'u7', name: 'Nico Ledesma', handle: '@nico.amps', city: 'Mar del Plata', rating: 4.5, trades: 11, verified: false, avatar: '#9BE15D', bio: 'Técnico de amplificadores a válvulas.', responseMins: 45 },
  { id: 'u8', name: 'Valen Torres', handle: '@valen.strat', city: 'Palermo, CABA', rating: 4.9, trades: 33, verified: true, avatar: '#4FB3FF', bio: 'Guitarras con historia. Todo probado.', responseMins: 8 },
  { id: 'u9', name: 'Camila Ríos', handle: '@cami.acustica', city: 'Salta', rating: 4.8, trades: 6, verified: true, avatar: '#E3A27A', bio: 'Folklore y criollas.', responseMins: 50 },
  { id: 'u10', name: 'Joaquín Méndez', handle: '@joaco.home', city: 'Neuquén', rating: 4.4, trades: 4, verified: false, avatar: '#C9CCD6', bio: 'Productor. Vendo lo que no uso.', responseMins: 120 },
];

type SeedRow = [
  id: string,
  owner: string,
  category: Category,
  brand: string,
  model: string,
  year: number,
  condition: Condition,
  extras: Extra[],
  mode: ListingMode,
  priceFactor: number,
  description: string,
];

const ROWS: SeedRow[] = [
  ['l1', 'u8', 'guitarra', 'Fender', 'Stratocaster American Professional II', 2021, 'excelente', ['estuche', 'garantia'], 'ambos', 1.02, 'Color Miami Blue, mástil de arce con perfil Deep C. Tocada en casa, nunca salió de gira. Trastes impecables, la entrego calibrada con 0.10.'],
  ['l2', 'u1', 'bajo', 'Fender', 'Player Jazz Bass', 2020, 'muy_bueno', ['estuche', 'service'], 'ambos', 1.0, 'Sunburst 3 tonos. Service completo hace un mes: ajuste de alma, octavación y cuerdas nuevas. Algún golpecito en el borde inferior, nada estructural.'],
  ['l3', 'u2', 'pedal', 'Strymon', 'BigSky', 2019, 'excelente', ['caja'], 'canje', 1.0, 'La reverb definitiva. Con caja y fuente original. Lo canjeo por un delay de la misma marca o un Line 6 HX.'],
  ['l4', 'u3', 'teclado', 'Korg', 'Minilogue XD', 2022, 'excelente', ['caja', 'garantia'], 'ambos', 0.98, 'Polifónico analógico de 4 voces con motor digital. Le cargué un par de osciladores de usuario. Ideal para empezar en síntesis.'],
  ['l5', 'u4', 'bateria', 'Pearl', 'Export EXX', 2017, 'bueno', [], 'venta', 0.95, 'Bombo 22, toms 10 y 12, tom de piso 16 y redoblante 14. Sin platillos. Se retira por La Plata; puedo acercarla a CABA.'],
  ['l6', 'u5', 'viento', 'Yamaha', 'YAS-280 Saxo alto', 2018, 'muy_bueno', ['estuche', 'service'], 'ambos', 1.0, 'Zapatillas cambiadas este año. Boquilla original y una Vandoren V16 de regalo. Ideal para estudiantes que quieren algo serio.'],
  ['l7', 'u6', 'bandoneon', 'Alfred Arnold', 'Doble A 142 voces', 1938, 'muy_bueno', ['estuche', 'service'], 'ambos', 1.0, 'Un Doble A de verdad, nacarado original. Fuelle restaurado por mí, voces afinadas a 442. Se prueba en Villa Crespo con mate de por medio.'],
  ['l8', 'u7', 'ampli', 'Vox', 'AC30C2', 2016, 'muy_bueno', ['service'], 'canje', 1.0, 'Válvulas nuevas JJ, bias ajustado. Suena como tiene que sonar. Pesa bastante, retiro en Mar del Plata o envío por expreso.'],
  ['l9', 'u8', 'guitarra', 'Gibson', 'Les Paul Standard 50s', 2020, 'excelente', ['estuche'], 'ambos', 1.03, 'Heritage Cherry Sunburst, Burstbucker 1 y 2. 4,3 kg. Estuche original Gibson. No apurado, acepto canje + diferencia.'],
  ['l10', 'u9', 'acustica', 'Fonseca', 'Modelo 41 Criolla', 2015, 'bueno', ['estuche'], 'ambos', 0.92, 'Tapa de cedro, suena con mucho cuerpo. Acompañó muchas peñas. Tiene algunas marcas de uso en la tapa.'],
  ['l11', 'u2', 'pedal', 'Ibanez', 'TS9 Tube Screamer', 2014, 'muy_bueno', [], 'canje', 1.0, 'El clásico verde, edición japonesa. Lo cambio por cualquier fuzz interesante.'],
  ['l12', 'u10', 'interfaz', 'Universal Audio', 'Apollo Twin X', 2021, 'excelente', ['caja', 'garantia'], 'venta', 0.97, 'Duo, Thunderbolt 3. Con licencias del bundle básico. Paso a un setup más grande.'],
  ['l13', 'u1', 'bajo', 'Music Man', 'StingRay Special', 2019, 'excelente', ['estuche'], 'ambos', 1.0, 'Preamp de 3 bandas, liviano para lo que es. El slap más gordo de Rosario.'],
  ['l14', 'u3', 'teclado', 'Nord', 'Stage 4 88', 2021, 'muy_bueno', ['estuche', 'garantia'], 'venta', 0.97, 'Teclado de 88 contrapesado. Funda acolchada incluida. Solo uso en estudio.'],
  ['l15', 'u7', 'ampli', 'Marshall', 'DSL40CR', 2020, 'excelente', [], 'ambos', 0.98, 'Combo 1x12, 40 W valvular. Dos canales con dos modos cada uno. Impecable.'],
  ['l16', 'u5', 'viento', 'Bach', 'Stradivarius 180 Trompeta', 2012, 'muy_bueno', ['estuche'], 'ambos', 1.0, 'Campana 37, plateada. Algún desgaste de plateado en las bombas, nada que afecte el sonido.'],
  ['l17', 'u9', 'acustica', 'Taylor', '214ce', 2018, 'excelente', ['estuche'], 'canje', 1.0, 'Electroacústica con ES2. Muy cómoda. La cambio por una criolla de luthier.'],
  ['l18', 'u4', 'bateria', 'Roland', 'TD-17KVX', 2022, 'excelente', ['caja'], 'ambos', 0.97, 'Parches de malla, módulo con Bluetooth. Ideal para departamento. Con trono y pedal.'],
  ['l19', 'u8', 'guitarra', 'Squier', 'Classic Vibe 60s Stratocaster', 2021, 'excelente', [], 'ambos', 1.0, 'Fiesta Red. Sorprende para lo que sale. Le puse cejuela de hueso.'],
  ['l20', 'u2', 'pedal', 'Line 6', 'HX Stomp', 2020, 'muy_bueno', ['caja'], 'ambos', 0.98, 'Firmware al día, con presets armados para rock y ambient.'],
  ['l21', 'u10', 'micro', 'Shure', 'SM58', 2019, 'muy_bueno', [], 'ambos', 1.0, 'Original, con número de serie verificable. El caballito de batalla.'],
  ['l22', 'u6', 'bandoneon', 'Premier', 'Bandoneón 142', 1955, 'bueno', ['estuche'], 'venta', 0.95, 'Ideal para estudiar. Algunas voces necesitan retoque, lo hago yo antes de entregar.'],
  ['l23', 'u1', 'cuerdas', 'Stentor', 'Conservatoire', 2016, 'muy_bueno', ['estuche'], 'ambos', 1.0, 'Violín 4/4 con arco y estuche. Puente y alma ajustados por luthier.'],
  ['l24', 'u3', 'teclado', 'Moog', 'Subsequent 37', 2020, 'excelente', [], 'canje', 1.0, 'Parafónico, un monstruo para bajos. Lo cambio por un Nord Lead o similar.'],
  ['l25', 'u3', 'teclado', 'Korg', 'monologue', 2021, 'excelente', ['caja'], 'ambos', 1.0, 'Plateado, el del secuenciador de 16 pasos con motion. Monofónico pero ruge. Lo cambio por un volca drum o un drumlogue.'],
  ['l26', 'u2', 'teclado', 'Korg', 'MS-20 mini', 2019, 'muy_bueno', ['caja'], 'ambos', 1.0, 'Viene con todos los cables de patcheo. Filtro original MS-20, suena a película de terror de los 70. Perillas firmes.'],
  ['l27', 'u9', 'teclado', 'Korg', 'multi/poly', 2023, 'excelente', ['caja', 'garantia'], 'venta', 0.97, 'Prácticamente nuevo, lo usé en dos fechas. Con funda acolchada y fuente original. Factura de compra.'],
  ['l28', 'u6', 'teclado', 'Korg', 'volca keys', 2020, 'muy_bueno', [], 'canje', 1.0, 'Polifónico de 3 voces a pilas o con fuente. Ideal para armar un setup portátil. Lo canjeo por pedales.'],
  ['l29', 'u10', 'teclado', 'Korg', 'volca sample 2', 2022, 'excelente', ['caja'], 'ambos', 1.0, 'Le cargué un pack de samples de cumbia y tango. Con cable sync y fuente.'],
  ['l30', 'u4', 'teclado', 'Korg', 'phase8', 2025, 'excelente', ['caja', 'garantia'], 'ambos', 1.02, 'El secuenciador acústico con lengüetas de metal. Es una pieza rarísima por aquí, la traje de afuera. Con caja y factura.'],
  ['l31', 'u7', 'teclado', 'Korg', 'NTS-1 digital kit mkII', 2024, 'excelente', [], 'canje', 1.0, 'Armado por mí, funciona perfecto. Lo cambio por cualquier volca.'],
  ['l32', 'u5', 'bateria', 'Korg', 'volca kick', 2019, 'bueno', [], 'ambos', 0.95, 'El resonador del MS-20 para bombos. Tiene marcas de uso en la carcasa, nada que afecte.'],
  ['l33', 'u8', 'bateria', 'Korg', 'drumlogue', 2023, 'excelente', ['caja'], 'ambos', 1.0, 'Analógico + samples. Lo vendo porque me pasé a hardware modular. Con fuente original.'],
  ['l34', 'u1', 'midi', 'Korg', 'nanoKONTROL Studio', 2021, 'muy_bueno', [], 'canje', 1.0, 'Controlador bluetooth con faders. Ideal para mezclar en Ableton desde el sillón.'],
  ['l35', 'u2', 'guitarra', 'Fender', 'Player Stratocaster HSS', 2022, 'excelente', ['estuche'], 'ambos', 1.0, 'Negra con golpeador negro, humbucker en el puente. Con funda Fender y cuerdas nuevas.'],
  ['l36', 'u6', 'acustica', 'Fender', 'FA-15 3/4 Nylon', 2021, 'muy_bueno', [], 'ambos', 1.0, 'Criolla 3/4, perfecta para chicos o para viajar. Le cambié las cuerdas el mes pasado.'],
  ['l37', 'u3', 'guitarra', 'Squier', 'Classic Vibe 70s Stratocaster HSS', 2020, 'muy_bueno', ['estuche'], 'ambos', 1.0, 'Walnut, mástil de laurel. La mejor relación precio-calidad que tuve. Calibrada.'],
  ['l38', 'u9', 'guitarra', 'Squier', 'Classic Vibe 60s Jazzmaster', 2021, 'excelente', [], 'canje', 1.0, 'Sunburst 3 tonos con golpeador carey. Busco cambiarla por un bajo.'],
  ['l39', 'u10', 'guitarra', 'Fender', 'Vintera II 50s Telecaster', 2023, 'excelente', ['estuche', 'garantia'], 'ambos', 1.0, 'Butterscotch blonde con golpeador negro. Con estuche y certificado. Una joya.'],
  ['l40', 'u7', 'ampli', 'Fender', 'Mustang LT25', 2022, 'excelente', [], 'ambos', 1.0, 'Modelador para practicar en casa, con 30 presets. Liviano y con salida de auriculares.'],
  ['l41', 'u4', 'guitarra', 'Squier', 'Classic Vibe 60s Telecaster Thinline', 2021, 'muy_bueno', ['estuche'], 'ambos', 1.0, 'Natural, cuerpo semihueco con golpeador perlado. Suena abierta y dulce.'],
  ['l42', 'u5', 'bateria', 'Avatar', 'PD705 Percussion Pad', 2023, 'excelente', ['caja'], 'ambos', 1.0, 'Pad de 9 zonas con más de 600 sonidos. Ideal para sumar electrónica a una batería acústica.'],
  ['l43', 'u10', 'midi', 'Native Instruments', 'Komplete Kontrol S49 MK3', 2024, 'excelente', ['caja'], 'ambos', 0.97, 'Teclas semipesadas con aftertouch polifónico y pantalla a color. Viene con la licencia de Komplete Select registrable a tu nombre.'],
  ['l44', 'u3', 'midi', 'Arturia', 'KeyLab 61 MK3', 2024, 'excelente', ['caja', 'garantia'], 'ambos', 1.0, 'Lo usé seis meses en el home studio. Faders y pads impecables, integración directa con Analog Lab.'],
  ['l45', 'u2', 'midi', 'Akai', 'MPK Mini MK3', 2022, 'muy_bueno', [], 'canje', 1.0, 'El clásico para producir en la mochila. Lo cambio por un pedal de delay.'],
  ['l46', 'u8', 'midi', 'Novation', 'Launchpad X', 2023, 'excelente', ['caja'], 'ambos', 1.0, 'Para Ableton, pads con velocidad. Sin marcas, con el cable original.'],
  ['l47', 'u10', 'midi', 'Native Instruments', 'Maschine MK3', 2021, 'muy_bueno', [], 'ambos', 0.98, 'Funciona perfecto. Un pad con un poco de brillo de uso. Interfaz de audio integrada.'],
  ['l48', 'u1', 'beats', 'Akai', 'MPC One+', 2024, 'excelente', ['caja'], 'ambos', 1.0, 'Standalone, con Wi-Fi y Bluetooth. La vendo porque me pasé a la Live.'],
  ['l49', 'u4', 'beats', 'Roland', 'SP-404MKII', 2023, 'excelente', [], 'canje', 1.0, 'Con tarjeta de 32 GB llena de kits. Busco canje por una caja de ritmos.'],
  ['l50', 'u9', 'interfaz', 'Focusrite', 'Scarlett 2i2 4th Gen', 2024, 'excelente', ['caja'], 'ambos', 1.0, 'Dos entradas combo, Air y Auto Gain. Ideal para grabar voz y guitarra en casa.'],
  ['l51', 'u7', 'interfaz', 'Audient', 'iD14 MKII', 2023, 'muy_bueno', [], 'venta', 0.97, 'Preamps de consola, suena muy limpia. Con la fuente y el cable USB-C.'],
  ['l52', 'u5', 'micro', 'Rode', 'NT1 5th Gen', 2023, 'excelente', ['caja'], 'ambos', 1.0, 'Con araña y antipop. Salida XLR y USB-C a la vez.'],
  ['l53', 'u10', 'monitor', 'Yamaha', 'HS8', 2021, 'muy_bueno', [], 'venta', 0.96, 'El par. Se prueban en Neuquén capital. No hago envíos por el tamaño.'],
  ['l54', 'u9', 'monitor', 'Audio-Technica', 'ATH-M50x', 2022, 'muy_bueno', [], 'canje', 1.0, 'Almohadillas nuevas. Con los tres cables originales.'],
  ['l55', 'u8', 'dj', 'Pioneer DJ', 'DDJ-FLX4', 2024, 'excelente', ['caja'], 'ambos', 1.0, 'Para Rekordbox y Serato. Casi sin uso, con la caja.'],
  ['l56', 'u6', 'dj', 'Technics', 'SL-1200MK2', 1994, 'muy_bueno', ['service'], 'ambos', 1.0, 'Clásica, con service del motor y pitch calibrado. Con púa Ortofon.'],
  ['l57', 'u7', 'audio', 'Zoom', 'H6essential', 2024, 'excelente', ['caja'], 'ambos', 1.0, 'Grabador de 32 bits flotantes, con las dos cápsulas. Ideal para ensayos.'],
];

const MY_ROWS: SeedRow[] = [
  ['m1', ME, 'guitarra', 'Fender', 'Player Telecaster', 2020, 'muy_bueno', ['estuche'], 'ambos', 1.0, 'Butterscotch blonde. Mi primera Fender, la cuidé un montón. Le cambié la cejuela.'],
  ['m2', ME, 'ampli', 'Boss', 'Katana-100 MkII', 2021, 'excelente', [], 'canje', 1.0, 'Ideal para tocar en vivo o en casa. Con footswitch GA-FC.'],
];

function build(r: SeedRow, i: number): Listing {
  const [id, ownerId, category, brand, model, year, condition, extras, mode, priceFactor, description] = r;
  const valuation = appraise({ category, brand, model, year, condition, extras });
  const owner = SEED_USERS.find((u) => u.id === ownerId)!;
  return {
    id,
    ownerId,
    category,
    subcategory: findModel(brand, model)?.sub,
    brand,
    model,
    year,
    condition,
    extras,
    description,
    photos: stockUri(id) ? [stockUri(id)!] : [],
    cutout: cutoutKey(brand, model),
    mode,
    price: roundArs(valuation.ars * priceFactor),
    valuation,
    city: owner.city,
    province: owner.city.includes('CABA') ? 'CABA' : owner.city,
    createdAt: Date.now() - (i + 1) * 1000 * 60 * 60 * (3 + (i % 7) * 5),
    status: 'activo',
    hue: (i * 37) % 360,
  };
}

/** Ids de las publicaciones de ejemplo: el servidor ya las conoce y no se sincronizan. */
export const SEED_LISTING_IDS: ReadonlySet<string> = new Set([...ROWS, ...MY_ROWS].map((r) => r[0]));

export function seedListings(): Listing[] {
  return [...ROWS.map(build), ...MY_ROWS.map((r, i) => build(r, i + 30))];
}

/* ---------- Reseñas de ejemplo (en el backend real salen de la tabla reviews) ---------- */

const REVIEW_TEXTS: [number, string][] = [
  [5, 'Todo tal cual la publicación. Muy buena onda y puntual.'],
  [5, 'Canje impecable. El instrumento llegó mejor de lo que esperaba.'],
  [5, 'Respondió rápido y me dejó probarlo con calma. Recomendable.'],
  [4, 'Buen trato. Tardamos un poco en coordinar, pero salió todo bien.'],
  [5, 'Muy prolijo con el embalaje del envío. Volvería a comprarle.'],
  [4, 'El estado era el descripto. Un rayón que no se veía en las fotos, nada grave.'],
  [5, 'Excelente persona, sabe muchísimo de equipos.'],
];
const ROLES: Review['role'][] = ['canje', 'comprador', 'vendedor'];
const DAY = 24 * 3600_000;
const NOW = new Date('2026-12-01T12:00:00Z').getTime();

export const SEED_REVIEWS: Review[] = SEED_USERS.flatMap((u, ui) => {
  const n = u.id === ME ? 3 : 2 + (ui % 4);
  return Array.from({ length: n }, (_, k) => {
    const [stars, text] = REVIEW_TEXTS[(ui * 3 + k) % REVIEW_TEXTS.length];
    const from = SEED_USERS[(ui + k + 1) % SEED_USERS.length];
    return {
      id: `r_${u.id}_${k}`,
      userId: u.id,
      fromId: from.id === u.id ? SEED_USERS[(ui + k + 2) % SEED_USERS.length].id : from.id,
      stars,
      text,
      role: ROLES[(ui + k) % ROLES.length],
      listingTitle: ['Boss DS-1', 'Fender Player Jazz Bass', 'Korg Minilogue XD', 'Yamaha Pacifica 112V', 'Squier Classic Vibe'][(ui + k) % 5],
      at: NOW - (k * 23 + ui * 5 + 3) * DAY,
    };
  });
});

/** Fecha de alta de ejemplo (en el backend real: users.created_at). */
export function memberSinceOf(userId: string) {
  const i = Math.max(0, SEED_USERS.findIndex((u) => u.id === userId));
  return new Date(Date.UTC(2023 + (i % 3), (i * 5) % 12, 1)).getTime();
}
