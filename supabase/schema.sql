-- Daily Purchase Log: Supabase PostgreSQL Schema
-- Run this in your Supabase project's SQL Editor.

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  purchase_date date not null,
  supplier_name text not null,
  product_name text not null,
  purchase_rate numeric not null check (purchase_rate >= 0),
  quantity integer not null check (quantity > 0),
  amount numeric generated always as (purchase_rate * quantity) stored,
  created_at timestamptz default now()
);

create index if not exists idx_purchases_date_created
  on public.purchases (purchase_date desc, created_at desc);

alter table public.purchases enable row level security;

drop policy if exists "Allow all operations for anon MVP" on public.purchases;

create policy "Allow all operations for anon MVP"
  on public.purchases
  for all
  to anon
  using (true)
  with check (true);

-- Saved Suppliers list
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  phone text,
  notes text,
  created_at timestamptz default now()
);

alter table public.suppliers enable row level security;

drop policy if exists "Allow all operations for anon suppliers" on public.suppliers;

create policy "Allow all operations for anon suppliers"
  on public.suppliers
  for all
  to anon
  using (true)
  with check (true);

-- Saved Products list
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  default_rate numeric check (default_rate is null or default_rate >= 0),
  default_supplier text,
  skus text[] not null default '{}',
  created_at timestamptz default now()
);

alter table public.products
  add column if not exists default_supplier text;

alter table public.products
  add column if not exists skus text[] not null default '{}';

alter table public.products enable row level security;

drop policy if exists "Allow all operations for anon products" on public.products;

create policy "Allow all operations for anon products"
  on public.products
  for all
  to anon
  using (true)
  with check (true);

grant usage on schema public to anon, authenticated;
grant all on table public.purchases to anon, authenticated;
grant all on table public.suppliers to anon, authenticated;
grant all on table public.products to anon, authenticated;

