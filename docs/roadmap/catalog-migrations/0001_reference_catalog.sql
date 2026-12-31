-- Dedicated commercial reference project. No personal collection records.
begin;
create schema if not exists catalog_private;
revoke all on schema catalog_private from public, anon, authenticated;

create table public.catalog_products (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pipe','blend','bottle','cigar','wine')),
  canonical_key text not null check (length(trim(canonical_key)) between 1 and 255),
  maker text not null check (length(trim(maker)) between 1 and 255),
  name text not null check (length(trim(name)) between 1 and 255),
  variant_label text not null default '',
  specifications jsonb not null default '{}'::jsonb check (jsonb_typeof(specifications) = 'object'),
  status text not null default 'draft' check (status in ('draft','verified','retired')),
  source_url text check (source_url ~ '^https://[^[:space:]]+$'),
  source_name text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, canonical_key),
  check (status <> 'verified' or (verified_at is not null and source_url is not null and source_name is not null and length(trim(source_name)) > 0))
);
create index catalog_products_verified_maker_name_idx on public.catalog_products
  (kind, lower(maker), lower(name), id) where status = 'verified';

-- GTIN-8/12/13 variants normalize to GTIN-14 before insertion or lookup.
create function catalog_private.valid_gtin14(code text)
returns boolean language sql immutable strict set search_path = '' as $$
  select case when code ~ '^[0-9]{14}$' and code <> '00000000000000' then
    (select sum(substr(code,i,1)::integer * (case when i%2=1 then 3 else 1 end)) % 10 = 0
     from pg_catalog.generate_series(1,14) as g(i)) else false end
$$;

create table public.catalog_identifiers (
  product_id uuid not null references public.catalog_products(id) on delete cascade,
  scheme text not null check (scheme in ('gtin14','manufacturer_sku','source_id')),
  normalized_value text not null check (length(trim(normalized_value)) between 1 and 255),
  primary key (product_id, scheme, normalized_value),
  check (scheme <> 'gtin14' or catalog_private.valid_gtin14(normalized_value))
);
create index catalog_identifiers_lookup_idx on public.catalog_identifiers
  (scheme, normalized_value, product_id);

-- Only approved asset metadata visible; object storage holds binary files.
create table public.catalog_assets (
  id uuid primary key default gen_random_uuid(),
  sha256 text not null unique check (sha256 ~ '^[0-9a-f]{64}$'),
  object_path text not null unique check (object_path ~ '^sha256/[0-9a-f]{64}[.](jpg|png|webp|avif)$'),
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp','image/avif')),
  bytes bigint not null check (bytes > 0),
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  license_kind text not null check (license_kind in ('licensed','public_domain','creator_permission')),
  rights_verified_at timestamptz,
  publication_state text not null default 'pending' check (publication_state in ('pending','approved','withdrawn')),
  check (publication_state <> 'approved' or rights_verified_at is not null)
);
create table public.catalog_product_assets (
  product_id uuid not null references public.catalog_products(id) on delete cascade,
  asset_id uuid not null references public.catalog_assets(id) on delete cascade,
  role text not null check (role in ('product','label','logo','packaging')),
  sort_order integer not null default 0 check (sort_order >= 0),
  primary key (product_id, asset_id, role)
);

-- Private intake and field-level evidence; administered by a backend only.
create table catalog_private.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  endpoint text not null check (endpoint ~ '^https://[^[:space:]]+$'),
  permission_status text not null default 'pending' check (permission_status in ('pending','approved','revoked')),
  permission_notes text,
  refresh_enabled boolean not null default false,
  refresh_cursor text,
  last_success_at timestamptz,
  check (not refresh_enabled or permission_status = 'approved')
);
create table catalog_private.claims (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.catalog_products(id) on delete cascade,
  source_id uuid not null references catalog_private.sources(id),
  field_path text not null,
  value jsonb not null,
  source_url text not null check (source_url ~ '^https://[^[:space:]]+$'),
  observed_at timestamptz not null default now(),
  review_status text not null default 'pending' check (review_status in ('pending','verified','rejected','superseded'))
);
create index claims_product_field_idx on catalog_private.claims(product_id, field_path);
create table catalog_private.refresh_runs (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references catalog_private.sources(id),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  state text not null default 'running' check (state in ('running','success','partial','failed')),
  counts jsonb not null default '{}'::jsonb,
  error_summary text
);

alter table public.catalog_products enable row level security;
alter table public.catalog_identifiers enable row level security;
alter table public.catalog_assets enable row level security;
alter table public.catalog_product_assets enable row level security;
alter table catalog_private.sources enable row level security;
alter table catalog_private.claims enable row level security;
alter table catalog_private.refresh_runs enable row level security;
revoke all on public.catalog_products, public.catalog_identifiers, public.catalog_assets, public.catalog_product_assets from public, anon, authenticated;
grant select on public.catalog_products, public.catalog_identifiers, public.catalog_assets, public.catalog_product_assets to anon, authenticated;
create policy reference_verified_products on public.catalog_products for select to anon, authenticated using (status = 'verified');
create policy reference_verified_identifiers on public.catalog_identifiers for select to anon, authenticated
  using (exists (select 1 from public.catalog_products p where p.id=product_id and p.status='verified'));
create policy reference_approved_assets on public.catalog_assets for select to anon, authenticated using (publication_state='approved');
create policy reference_visible_product_assets on public.catalog_product_assets for select to anon, authenticated
  using (exists (select 1 from public.catalog_products p where p.id=product_id and p.status='verified')
    and exists (select 1 from public.catalog_assets a where a.id=asset_id and a.publication_state='approved'));

create function public.lookup_catalog_gtin(p_gtin text, p_kind text default null)
returns table (id uuid, kind text, maker text, name text, variant_label text, specifications jsonb, source_url text, source_name text, verified_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select p.id,p.kind,p.maker,p.name,p.variant_label,p.specifications,p.source_url,p.source_name,p.verified_at
  from public.catalog_identifiers i join public.catalog_products p on p.id = i.product_id
  where i.scheme='gtin14' and i.normalized_value=p_gtin and p.status='verified'
    and (p_kind is null or p.kind=p_kind)
  order by p.id limit 21
$$;
revoke all on function public.lookup_catalog_gtin(text,text) from public, anon, authenticated;
grant execute on function public.lookup_catalog_gtin(text,text) to anon, authenticated;
revoke all on all tables in schema catalog_private from public, anon, authenticated;
revoke all on all functions in schema catalog_private from public, anon, authenticated;
-- GTIN validation helper is intentionally not exposed as an API; only privileged ingestion writes.
commit;

