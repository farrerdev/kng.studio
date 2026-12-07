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

-- Let PostgREST see the new tables right away.
notify pgrst, 'reload schema';
