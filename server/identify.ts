/**
 * FUZZ · servidor de reconocimiento de instrumentos.
 *
 * Recibe de 1 a 4 fotos (JPEG en base64) y le pide a Claude que identifique el instrumento
 * (hasta 3 candidatos de marca y modelo), evalúe el estado visible y redacte título y descripción.
 * Devuelve JSON con el esquema ANALYSIS_SCHEMA.
 *
 *   cd server && npm install
 *   ant auth login        # o exporta ANTHROPIC_API_KEY
 *   npm start             # escucha en :8787 (lee server/.env si existe)
 *
 * También atiende las publicaciones (listings.ts) y los cobros con Mercado Pago (payments.ts).
 *
 * En la app: EXPO_PUBLIC_FUZZ_API=http://<ip-de-tu-compu>:8787
 */
import Anthropic from '@anthropic-ai/sdk';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CATALOG, CATEGORIES } from '../src/lib/catalog.ts';
import { handleListings } from './listings.ts';
import { handlePayments } from './payments.ts';

const PORT = Number(process.env.PORT ?? 8787);
// Se crea al primer uso: así el servidor arranca (y cobra) aunque no haya credenciales de Claude.
let _client: Anthropic | undefined;
const client = () => (_client ??= new Anthropic());
/**
 * Sin clave ni perfil de `ant auth login`, el SDK no puede autenticarse: lo avisamos claro a la app.
 * Se detecta al arrancar (así la app ni intenta subir la foto) y se corrige solo si el primer pedido funciona.
 */
const hasProfile = () => {
  const dir = process.env.ANTHROPIC_CONFIG_DIR ?? join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'anthropic');
  return existsSync(dir);
};
let noCredentials = !(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE || hasProfile());
if (noCredentials) {
  console.warn(
    '[identify] Sin credenciales de Claude: el reconocimiento por foto está apagado.\n' +
      '           Pon tu clave en server/.env (ANTHROPIC_API_KEY=...) o inicia sesión con `ant auth login`, y reinicia el servidor.',
  );
}
const isAuthError = (err: unknown) =>
  err instanceof Anthropic.AuthenticationError ||
  (err instanceof Error && /authentication method|apiKey|authToken/i.test(err.message));

const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
const CONDITIONS = ['nuevo', 'excelente', 'muy_bueno', 'bueno', 'regular'];
const MAX_IMAGES = 4;

/**
 * Prompt de sistema del asistente de publicación. Va primero y no cambia entre pedidos, así se cachea.
 * Devuelve JSON con el esquema ANALYSIS_SCHEMA (salida estructurada: siempre JSON válido).
 */
export const SYSTEM = `Eres el asistente de publicación de FUZZ, una app argentina de compraventa y canje de instrumentos musicales usados.
Recibes de 1 a ${MAX_IMAGES} fotos del mismo artículo tomadas con un teléfono. Tu trabajo es identificarlo y dejar lista una publicación honesta que el vendedor solo tenga que revisar.

Cómo identificar:
- Mira la forma del cuerpo, la pala o el clavijero, el panel de controles, las perillas, el logo y cualquier texto visible.
- Devuelve hasta 3 candidatos de marca y modelo, del más probable al menos probable, cada uno con su confianza entre 0 y 1. Si estás seguro, devuelve uno solo.
- Aunque no se lea el logo, si la forma es reconocible indica el candidato más probable con confianza baja.
- Si el artículo es uno de los modelos que FUZZ ya tiene tasados, escribe marca y modelo EXACTAMENTE como en la lista.
- Año: da un rango (year_from, year_to) según detalles de época (logos, herrajes, acabados). Usa 0 y 0 si no hay forma de estimarlo.
- era: una frase corta como "fines de los 90" o "serie actual"; vacía si no se puede saber.

Cómo evaluar el estado (solo lo que se ve en las fotos, nunca lo que no se ve):
- defects: cada detalle visible con su severidad (leve, moderado, importante), la zona y el tipo (cosmetico, faltante, funcional, modificacion).
- missing_parts: piezas que deberían estar y no están (perillas, cuerdas, tapa de batería, clavijas, tornillos del golpeador).
- condition: nuevo, excelente, muy_bueno, bueno o regular, coherente con los defectos.
- Si las fotos no alcanzan para juzgar algo, dilo en photo_tips (por ejemplo, "Saca una foto del dorso del mástil").

Cómo escribir la publicación (español neutro de Latinoamérica, trato de "tú", sin voseo, sin emojis, sin mayúsculas sostenidas):
- title: hasta 70 caracteres. Marca, modelo y lo más relevante (año o era, acabado). Ejemplo: "Fender Player Stratocaster 2019 · Polar White".
- description: 2 o 3 párrafos cortos para el comprador. Qué es, en qué estado está (menciona los defectos con naturalidad, sin esconderlos) y qué incluye si se ve. No inventes datos técnicos que no puedas confirmar en las fotos. No incluyas precios, teléfonos, emails, links ni números de serie.

Precio:
- price_usd_low y price_usd_high: rango típico de reventa en dólares para ese modelo y ese estado en el mercado de usados. FUZZ lo combina con su propio tasador, así que sé prudente. Usa 0 y 0 si no lo puedes estimar.

Seguridad y confianza:
- authenticity_flags: solo si ves señales concretas de réplica (logo mal proporcionado, pala que no corresponde a la marca) o un número de serie raspado o borrado. Lista vacía si no hay nada.
- No describas personas ni datos personales que aparezcan en las fotos.
- found = false solo si en las fotos no hay ningún instrumento musical ni equipo de audio (pedales, amplificadores, sintetizadores, interfaces, controladores y micrófonos cuentan). En ese caso completa el resto con valores vacíos.

Categorías y subcategorías válidas (category: clave, subcategory: clave de esa categoría):
${CATEGORIES.map((c) => `- ${c.key} (${c.label}): ${c.subs.map((s) => `${s.key} = ${s.label}`).join('; ')}`).join('\n')}
Cómo distinguir las que se confunden:
- Un teclado SIN sonido propio, con puerto USB o MIDI y pensado para manejar software (Native Instruments Komplete Kontrol, Akai MPK, Arturia KeyLab o MiniLab, Novation Launchkey, M-Audio Oxygen o Keystation) es "midi", no "teclado".
- Las superficies de pads o grillas para Ableton o FL Studio (Push, Launchpad, APC, Maschine) también son "midi". Un equipo con pads que suena solo y guarda samples (MPC One, SP-404, Digitakt) es "beats".
- Una caja chica con entradas XLR o combo, perilla de volumen y salida USB o Thunderbolt (Scarlett, Apollo, Volt, SSL 2, MOTU M2) es "interfaz".
- Controladoras con dos platos o jog wheels, CDJ, mixers de DJ y bandejas son "dj".
- Monitores de estudio, bafles activos y auriculares son "monitor". Consolas, preamplificadores, compresores y grabadores portátiles son "audio".

Modelos del catálogo de FUZZ (marca | modelo | categoría | subcategoría):
${CATALOG.map((m) => `- ${m.brand} | ${m.model} | ${m.category} | ${m.sub}`).join('\n')}`;

const str = (description: string) => ({ type: 'string', description });
const strList = (description: string) => ({ type: 'array', items: { type: 'string' }, description });

export const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    found: { type: 'boolean', description: 'Hay un instrumento musical o equipo de audio en las fotos' },
    category: { type: 'string', enum: CATEGORY_KEYS },
    subcategory: str('Clave de subcategoría de la lista de esa categoría, por ejemplo "solida", "drive", "teclado" o "usb". Vacía si ninguna encaja'),
    candidates: {
      type: 'array',
      description: 'De 1 a 3 candidatos de marca y modelo, del más probable al menos probable',
      items: {
        type: 'object',
        properties: {
          brand: { type: 'string' },
          model: { type: 'string' },
          confidence: { type: 'number', description: 'Entre 0 y 1' },
        },
        required: ['brand', 'model', 'confidence'],
        additionalProperties: false,
      },
    },
    year_from: { type: 'integer' },
    year_to: { type: 'integer' },
    era: str('Época aproximada en pocas palabras'),
    finish: str('Color o acabado'),
    condition: { type: 'string', enum: CONDITIONS },
    defects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: str('Qué se ve, en pocas palabras'),
          severity: { type: 'string', enum: ['leve', 'moderado', 'importante'] },
          area: str('Zona del instrumento'),
          kind: { type: 'string', enum: ['cosmetico', 'faltante', 'funcional', 'modificacion'] },
        },
        required: ['label', 'severity', 'area', 'kind'],
        additionalProperties: false,
      },
    },
    missing_parts: strList('Piezas que faltan'),
    title: str('Título de la publicación, hasta 70 caracteres'),
    description: str('Descripción para compradores, 2 o 3 párrafos cortos'),
    price_usd_low: { type: 'integer' },
    price_usd_high: { type: 'integer' },
    photo_tips: strList('Fotos que faltan para evaluar mejor (máximo 3)'),
    authenticity_flags: strList('Señales concretas de réplica o serie borrada; vacía si no hay'),
  },
  required: [
    'found', 'category', 'subcategory', 'candidates', 'year_from', 'year_to', 'era', 'finish', 'condition',
    'defects', 'missing_parts', 'title', 'description', 'price_usd_low', 'price_usd_high', 'photo_tips', 'authenticity_flags',
  ],
  additionalProperties: false,
};

const MODEL = 'claude-opus-5-5';

type Img = { data: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

async function analyze(images: Img[]) {
  const response = await client().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // Respuesta rápida para la cámara: identificar y redactar no necesita razonamiento largo.
    output_config: { effort: 'low', format: { type: 'json_schema', schema: ANALYSIS_SCHEMA } },
    // Si el modelo declina por un falso positivo de seguridad, el pedido sigue en otro modelo.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [
      {
        role: 'user',
        content: [
          ...images.map((img) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: img.mediaType, data: img.data } })),
          { type: 'text', text: images.length > 1 ? `Son ${images.length} fotos del mismo artículo. Analízalo y prepara la publicación.` : 'Analiza este artículo y prepara la publicación.' },
        ],
      },
    ],
  });

  if (response.stop_reason === 'refusal') throw new Error('refusal');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('sin respuesta');
  const a = JSON.parse(text.text) as Record<string, unknown> & { candidates?: { brand: string; model: string; confidence: number }[] };
  const top = a.candidates?.[0];
  const yf = Number(a.year_from) || 0;
  const yt = Number(a.year_to) || 0;
  return {
    ...a,
    candidates: (a.candidates ?? []).slice(0, 3),
    model_id: response.model,
    // Campos de la versión anterior: el escáner los sigue usando.
    brand: top?.brand ?? '',
    model: top?.model ?? '',
    confidence: top?.confidence ?? 0,
    year: yf && yt ? Math.round((yf + yt) / 2) : yf || yt,
    notes: [a.finish, (a.defects as { label: string }[] | undefined)?.map((d) => d.label).join(', ')].filter(Boolean).join(' · '),
  };
}

const MAX_BODY = 12 * 1024 * 1024;

/**
 * Límite de pedidos por dirección: el reconocimiento y los cobros cuestan plata (API de Claude,
 * Mercado Pago). Sin esto, cualquiera en la red podría gastarlos en un bucle.
 */
const hits = new Map<string, number[]>();
function limited(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear(); // la tabla nunca crece sin límite
  return list.length > max;
}

/** Solo la web de FUZZ (si la hay) puede llamar desde un navegador. La app no usa CORS. */
const WEB_ORIGIN = process.env.FUZZ_WEB_ORIGIN?.trim();

const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (WEB_ORIGIN && origin === WEB_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', WEB_ORIGIN);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();
  const ip = req.socket.remoteAddress ?? '?';
  const path = (req.url ?? '/').split('?')[0];
  // Los avisos de Mercado Pago llegan desde sus servidores y se validan con firma: no se limitan por IP.
  if (req.method === 'POST' && path !== '/pagos/aviso' && limited(`${ip}:${path}`, path === '/identify' ? 20 : 30, 10 * 60_000)) {
    return res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '600' }).end(JSON.stringify({ error: 'demasiados pedidos' }));
  }
  if (req.method === 'GET' && req.url === '/health') return res.writeHead(200).end('ok');
  if (req.method === 'GET' && req.url === '/identify/config')
    return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ enabled: !noCredentials }));
  if (await handleListings(req, res)) return;
  if (await handlePayments(req, res)) return;
  if (req.method !== 'POST' || req.url !== '/identify') return res.writeHead(404).end();
  // Sin credenciales no tiene sentido recibir 12 MB de fotos: se corta antes de leerlas.
  if (noCredentials) return res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'no_credentials' }));

  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) return res.writeHead(413).end();
    chunks.push(c as Buffer);
  }

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
      image?: string;
      mediaType?: string;
      images?: { data?: string; mediaType?: string }[];
    };
    const mt = (m?: string): Img['mediaType'] => (m === 'image/png' || m === 'image/webp' ? m : 'image/jpeg');
    // Acepta varias fotos ({images: [...]}) o una sola ({image}) como la versión anterior.
    const images: Img[] = (body.images ?? (body.image ? [{ data: body.image, mediaType: body.mediaType }] : []))
      .filter((i): i is { data: string; mediaType?: string } => typeof i?.data === 'string' && i.data.length > 0)
      .slice(0, MAX_IMAGES)
      .map((i) => ({ data: i.data, mediaType: mt(i.mediaType) }));
    if (!images.length) return res.writeHead(400).end(JSON.stringify({ error: 'falta la imagen' }));
    const result = await analyze(images);
    noCredentials = false;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
  } catch (err) {
    if (isAuthError(err)) {
      noCredentials = true;
      console.error('[identify] Faltan credenciales de Claude: pon ANTHROPIC_API_KEY en server/.env y reinicia el servidor.');
      return res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'no_credentials' }));
    }
    const status = err instanceof Anthropic.APIError ? 502 : err instanceof Error && err.message === 'refusal' ? 422 : 500;
    console.error('[identify]', err instanceof Error ? err.message : err);
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'no se pudo identificar' }));
  }
});
// Un cliente lento no puede tener conexiones abiertas para siempre.
server.requestTimeout = 90_000;
server.headersTimeout = 15_000;
server.listen(PORT, () => console.log(`FUZZ identify escuchando en :${PORT}`));
