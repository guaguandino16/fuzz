-- FUZZ · esquema de base de datos (PostgreSQL 15+, listo para Supabase).
--
-- Hoy las publicaciones, chats y saldos viven en el teléfono. Este esquema es el que necesita el
-- backend real. Los nombres de campos coinciden con src/lib/types.ts.
--
-- Montos: enteros en la unidad mínima de la moneda (pesos enteros en ARS; centavos donde aplique).
-- Todo es local: cada fila tiene una sola moneda y nunca se convierte.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Usuarios y perfil público
-- ---------------------------------------------------------------------------
create table users (
  id              uuid primary key default gen_random_uuid(),
  auth_provider   text not null check (auth_provider in ('apple', 'google')),
  auth_subject    text not null,                    -- "sub" del proveedor
  email           text,                             -- privado: nunca se muestra en el perfil
  name            text not null check (char_length(name) between 2 and 60),
  handle          text unique not null check (handle ~ '^@[a-z0-9._]{3,24}$'),
  bio             text not null default '' check (char_length(bio) <= 280),
  city            text not null default '',
  province        text not null default '',
  country         char(2) not null default 'AR',
  photo_url       text,
  avatar_color    text not null default '#D7FF3A',
  plays           text[] not null default '{}',     -- categorías que toca
  links           text[] not null default '{}' check (cardinality(links) <= 4),
  verified        boolean not null default false,   -- identidad validada (p. ej. con Mercado Pago)
  rating_avg      numeric(2,1) not null default 0,  -- se recalcula al cargar reseñas
  rating_count    int not null default 0,
  trades_count    int not null default 0,
  response_mins   int not null default 0,
  deleted_at      timestamptz,                      -- baja de cuenta: se anonimiza
  created_at      timestamptz not null default now(),
  unique (auth_provider, auth_subject)
);

-- Datos de cobro: tabla aparte y solo visible para su dueño.
create table payout_methods (
  user_id     uuid primary key references users(id) on delete cascade,
  method      text not null check (method in ('transfer', 'mp', 'cash')),
  account     text,                                 -- alias, CBU o CVU (cifrar en reposo)
  holder      text,
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Análisis de IA (uno por tanda de fotos)
-- ---------------------------------------------------------------------------
create table ai_analysis (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users(id) on delete cascade,
  photo_urls       text[] not null,
  found            boolean not null,
  category         text not null,
  subcategory      text not null default '',
  candidates       jsonb not null default '[]',     -- [{brand, model, confidence, known}]
  year_from        int,
  year_to          int,
  era              text not null default '',
  finish           text not null default '',
  condition        text not null,
  defects          jsonb not null default '[]',     -- [{label, severity, area, kind}]
  missing_parts    text[] not null default '{}',
  title            text not null default '',
  description      text not null default '',
  price_low        bigint,                          -- rango de la tasación FUZZ (no el de la IA sola)
  price_high       bigint,
  photo_tips       text[] not null default '{}',
  authenticity_flags text[] not null default '{}',
  model_id         text not null,                   -- modelo de IA usado, para auditar
  raw              jsonb not null,                  -- respuesta completa, para mejorar el prompt
  -- Qué cambió el vendedor antes de publicar: es la mejor señal para medir la precisión.
  accepted_candidate int,
  edited_fields    text[] not null default '{}',
  created_at       timestamptz not null default now()
);
create index on ai_analysis (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Publicaciones
-- ---------------------------------------------------------------------------
create table listings (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references users(id) on delete cascade,
  ai_analysis_id  uuid references ai_analysis(id) on delete set null,
  category        text not null,
  subcategory     text not null default '',
  brand           text not null,
  model           text not null,
  title           text not null check (char_length(title) between 4 and 80),
  year            int,
  finish          text not null default '',
  condition       text not null check (condition in ('nuevo', 'excelente', 'muy_bueno', 'bueno', 'regular')),
  defects         jsonb not null default '[]',
  extras          text[] not null default '{}',
  description     text not null default '' check (char_length(description) <= 2000),
  photo_urls      text[] not null check (cardinality(photo_urls) between 1 and 6),
  mode            text not null check (mode in ('venta', 'canje', 'ambos')),
  currency        char(3) not null default 'ARS',
  price           bigint not null check (price > 0),
  valuation       jsonb not null,                   -- {ars, low, high, confidence, factors, reference}
  -- Destacado: fracción ofrecida, se cobra solo si se vende con Compra protegida.
  boost_rate      numeric(4,3) not null default 0 check (boost_rate between 0 and 0.15),
  ships           boolean not null default false,
  shipping_paid_by   text not null default 'buyer' check (shipping_paid_by in ('buyer', 'seller')),
  protection         boolean not null default false,
  protection_paid_by text not null default 'buyer' check (protection_paid_by in ('buyer', 'seller')),
  -- Liquidación estimada al publicar, con la versión de tarifas vigente (se recalcula al vender).
  fee_estimate    jsonb,
  fee_schedule_version text not null,
  city            text not null,
  province        text not null,
  status          text not null default 'activo' check (status in ('activo', 'reservado', 'vendido', 'pausado', 'eliminado')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on listings (status, category, created_at desc);
create index on listings (owner_id);
-- Orden de búsqueda: relevancia + destacado. El destacado nunca supera a un resultado mucho más relevante.
create index on listings (status, boost_rate desc, created_at desc);

-- ---------------------------------------------------------------------------
-- Transacciones (compras con Compra protegida)
-- ---------------------------------------------------------------------------
-- Máquina de estados:
--   pendiente_pago → pagada → enviada → entregada → liberada
--                  ↘ cancelada        ↘ en_disputa → reembolsada | liberada
-- El dinero se libera al vendedor solo en "liberada" (el comprador confirma o vence el plazo).
create table transactions (
  id               uuid primary key default gen_random_uuid(),
  listing_id       uuid not null references listings(id),
  buyer_id         uuid not null references users(id),
  seller_id        uuid not null references users(id),
  status           text not null default 'pendiente_pago' check (status in
                     ('pendiente_pago', 'pagada', 'enviada', 'entregada', 'liberada', 'cancelada', 'reembolsada', 'en_disputa')),
  currency         char(3) not null,
  price            bigint not null,
  shipping         bigint not null default 0,
  shipping_paid_by text not null default 'buyer',
  protection       boolean not null default false,
  buyer_total      bigint not null,
  seller_net       bigint not null,
  platform_revenue bigint not null,
  fee_schedule_version text not null,
  payment_provider text not null default 'mercadopago',
  payment_ref      text unique,                     -- external_reference de Mercado Pago
  payment_id       text,
  shipping_label   jsonb,                           -- {carrier, tracking, label_url}
  released_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (buyer_id <> seller_id)
);
create index on transactions (seller_id, created_at desc);
create index on transactions (buyer_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Comisiones: una fila por concepto. La suma de las filas del vendedor + seller_net = price.
-- ---------------------------------------------------------------------------
create table fees (
  id              uuid primary key default gen_random_uuid(),
  transaction_id  uuid not null references transactions(id) on delete cascade,
  kind            text not null check (kind in ('selling', 'processing', 'tax', 'boost', 'shipping', 'protection')),
  label           text not null,
  payer           text not null check (payer in ('buyer', 'seller')),
  base            bigint not null,
  rate            numeric(6,4) not null,
  amount          bigint not null check (amount >= 0),
  clamped         text check (clamped in ('min', 'max')),
  created_at      timestamptz not null default now()
);
create index on fees (transaction_id);

-- Tarifas versionadas: nunca se editan, se agrega una versión nueva.
create table fee_schedules (
  version     text primary key,
  country     char(2) not null,
  currency    char(3) not null,
  schedule    jsonb not null,                        -- mismo formato que FeeSchedule en src/lib/fees.ts
  active_from timestamptz not null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Reseñas, denuncias y bloqueos (exigidos para contenido de usuarios en la App Store)
-- ---------------------------------------------------------------------------
create table reviews (
  id             uuid primary key default gen_random_uuid(),
  transaction_id uuid references transactions(id),
  user_id        uuid not null references users(id) on delete cascade,  -- a quién se califica
  from_id        uuid not null references users(id) on delete cascade,
  stars          int not null check (stars between 1 and 5),
  text           text not null default '' check (char_length(text) <= 500),
  role           text not null check (role in ('comprador', 'vendedor', 'canje')),
  created_at     timestamptz not null default now(),
  unique (transaction_id, from_id)
);

create table reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references users(id),
  listing_id  uuid references listings(id),
  user_id     uuid references users(id),
  reason      text not null,
  status      text not null default 'abierta' check (status in ('abierta', 'revisada', 'accion_tomada')),
  created_at  timestamptz not null default now()
);

create table blocks (
  user_id    uuid not null references users(id) on delete cascade,
  blocked_id uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

-- Seguridad (Supabase): activa RLS en todas las tablas. Reglas mínimas:
--   users: lectura pública de columnas de perfil; escritura solo del propio usuario. email nunca público.
--   payout_methods: solo el dueño; el comprador recibe una copia en el chat cuando el vendedor la manda.
--   listings: lectura pública de las activas; escritura solo del dueño.
--   transactions / fees: solo comprador, vendedor y el servidor (service role).
--   ai_analysis: solo el dueño y el servidor.
