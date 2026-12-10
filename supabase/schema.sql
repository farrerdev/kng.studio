create table if not exists public.product_types (
  id text primary key,
  name text not null,
  price text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  name text not null,
  price text not null,
  fit text not null default '',
  material text not null default '',
  size_chart_image_src text not null default '',
  size_chart_image_alt text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  add column if not exists product_type_id text references public.product_types(id);

alter table public.products
  add column if not exists shopee_url text not null default '';

alter table public.products
  add column if not exists discount integer not null default 0;

alter table public.product_types
  add column if not exists cover_image_src text not null default '',
  add column if not exists cover_image_alt text not null default '',
  add column if not exists size_chart_image_src text not null default '',
  add column if not exists size_chart_image_alt text not null default '';

-- The shop's fabrics (name + "… là gì?" text) live in public.fabrics (migration 202612100001).
-- A type ticks the fabrics it is sewn in, each with its price: [{"id", "price"}], the first is the default.
-- Each product picks one by id; titles end with its name ("… - Cổ sen - Vải xô muslin").
alter table public.product_types
  add column if not exists fabrics jsonb not null default '[]'::jsonb;
alter table public.products
  add column if not exists fabric_id text;

insert into public.product_types (id, name, price, sort_order)
select
  'type-' || substr(md5(
    case
      when strpos(name, ' - ') > 0 then btrim(split_part(name, ' - ', 1))
      else btrim(name)
    end || '|' || price
  ), 1, 12),
  case
    when strpos(name, ' - ') > 0 then btrim(split_part(name, ' - ', 1))
    else btrim(name)
  end,
  price,
  row_number() over (order by min(sort_order), price) - 1
from public.products
where product_type_id is null
group by 1, 2, 3
on conflict (id) do nothing;

update public.products
set product_type_id = 'type-' || substr(md5(
  case
    when strpos(name, ' - ') > 0 then btrim(split_part(name, ' - ', 1))
    else btrim(name)
  end || '|' || price
), 1, 12)
where product_type_id is null;

update public.products
set name = btrim(substring(name from position(' - ' in name) + 3))
where strpos(name, ' - ') > 0;

create table if not exists public.product_patterns (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  name text not null,
  accent text not null default '#c8b69a',
  image_src text not null default '',
  image_alt text not null default '',
  available_sizes text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_images (
  id text primary key,
  product_id text not null references public.products(id) on delete cascade,
  src text not null,
  alt text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shop_info (
  id text primary key default 'main',
  image_src text not null default '',
  image_alt text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.storefront_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (
    event_type in (
      'site_visit',
      'product_view',
      'pattern_view',
      'add_to_cart',
      'order_image_created',
      'message_click'
    )
  ),
  product_id text,
  pattern_id text,
  size_id text check (size_id is null or size_id in ('1', '2')),
  source text not null default 'web' check (source in ('web', '3d')),
  created_at timestamptz not null default now()
);

alter table public.product_types enable row level security;
alter table public.products enable row level security;
alter table public.product_patterns enable row level security;
alter table public.product_images enable row level security;
alter table public.shop_info enable row level security;
alter table public.storefront_events enable row level security;

drop policy if exists "Public can read product types" on public.product_types;
create policy "Public can read product types"
  on public.product_types for select
  using (true);

drop policy if exists "Public can read active products" on public.products;
create policy "Public can read active products"
  on public.products for select
  using (active = true);

drop policy if exists "Public can read patterns" on public.product_patterns;
create policy "Public can read patterns"
  on public.product_patterns for select
  using (true);

drop policy if exists "Public can read product images" on public.product_images;
create policy "Public can read product images"
  on public.product_images for select
  using (true);

drop policy if exists "Public can read shop info" on public.shop_info;
create policy "Public can read shop info"
  on public.shop_info for select
  using (true);

drop policy if exists "Public can insert storefront events" on public.storefront_events;
create policy "Public can insert storefront events"
  on public.storefront_events for insert
  with check (true);

drop policy if exists "Authenticated admin can read storefront events" on public.storefront_events;
create policy "Authenticated admin can read storefront events"
  on public.storefront_events for select
  using (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage product types" on public.product_types;
create policy "Authenticated admin can manage product types"
  on public.product_types for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage products" on public.products;
create policy "Authenticated admin can manage products"
  on public.products for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage patterns" on public.product_patterns;
create policy "Authenticated admin can manage patterns"
  on public.product_patterns for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage product images" on public.product_images;
create policy "Authenticated admin can manage product images"
  on public.product_images for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage shop info" on public.shop_info;
create policy "Authenticated admin can manage shop info"
  on public.shop_info for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

insert into storage.buckets (id, name, public)
values ('catalog-images', 'catalog-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can read catalog images" on storage.objects;
create policy "Public can read catalog images"
  on storage.objects for select
  using (bucket_id = 'catalog-images');

drop policy if exists "Authenticated admin can upload catalog images" on storage.objects;
create policy "Authenticated admin can upload catalog images"
  on storage.objects for insert
  with check (bucket_id = 'catalog-images' and auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can update catalog images" on storage.objects;
create policy "Authenticated admin can update catalog images"
  on storage.objects for update
  using (bucket_id = 'catalog-images' and auth.role() = 'authenticated')
  with check (bucket_id = 'catalog-images' and auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can delete catalog images" on storage.objects;
create policy "Authenticated admin can delete catalog images"
  on storage.objects for delete
  using (bucket_id = 'catalog-images' and auth.role() = 'authenticated');
-- Public, aggregate-only product popularity for storefront recommendations.
-- storefront_events stays admin-read-only; this function exposes just one score per product.
-- Weights: add to cart = 5, pattern view = 2, product view = 1, over the last `days` days.
create or replace function public.storefront_product_popularity(days integer default 30)
returns table (product_id text, score numeric)
language sql
stable
security definer
set search_path = public
as $$
  select
    events.product_id,
    sum(
      case events.event_type
        when 'add_to_cart' then 5
        when 'pattern_view' then 2
        when 'product_view' then 1
        else 0
      end
    )::numeric as score
  from public.storefront_events as events
  where events.product_id is not null
    and events.product_id <> '__site_visit'
    and events.event_type in ('product_view', 'pattern_view', 'add_to_cart')
    and events.created_at >= now() - make_interval(days => greatest(1, least(coalesce(days, 30), 365)))
  group by events.product_id
$$;

revoke all on function public.storefront_product_popularity(integer) from public;
grant execute on function public.storefront_product_popularity(integer) to anon, authenticated;

-- Fabric planner ("Tính vải" in /admin): metres of fabric one set takes for each product type,
-- the name each product goes by in the sewing message, and the sewing batches themselves.
-- Admin-only: nothing here is readable by storefront visitors.

create table if not exists public.fabric_type_rates (
  product_type_id text primary key references public.product_types(id) on delete cascade,
  meters numeric(6, 2) not null default 0 check (meters >= 0),
  updated_at timestamptz not null default now()
);

-- Empty or missing name = the product's storefront title ("Tay dài quần dài - Cổ sen").
create table if not exists public.fabric_product_names (
  product_id text primary key references public.products(id) on delete cascade,
  name text not null,
  updated_at timestamptz not null default now()
);

-- One row per sewing batch. `fabrics` is the batch's list of fabrics:
-- [{ "id", "name", "meters", "lines": [{ "id", "productId", "quantities": { "1": n, "2": n } }] }]
create table if not exists public.fabric_plans (
  id text primary key,
  title text not null default '',
  note text not null default '',
  spread_leftover boolean not null default true,
  fabrics jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.fabric_type_rates enable row level security;
alter table public.fabric_product_names enable row level security;
alter table public.fabric_plans enable row level security;

drop policy if exists "Authenticated admin can manage fabric type rates" on public.fabric_type_rates;
create policy "Authenticated admin can manage fabric type rates"
  on public.fabric_type_rates for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage fabric product names" on public.fabric_product_names;
create policy "Authenticated admin can manage fabric product names"
  on public.fabric_product_names for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated admin can manage fabric plans" on public.fabric_plans;
create policy "Authenticated admin can manage fabric plans"
  on public.fabric_plans for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');
