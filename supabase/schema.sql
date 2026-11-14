-- FLUX MOD | PostgreSQL / Supabase schema
-- Currency: EGP | Inventory: owned | Channels: online + event
-- Apply in a fresh Supabase project after reviewing with an accountant.

create extension if not exists pgcrypto;

create type public.app_role as enum ('owner','admin','finance','sales','inventory','marketing','viewer');
create type public.account_type as enum ('cash','bank','wallet','receivable','payable','equity','inventory','expense','revenue','cost_of_goods');
create type public.transaction_status as enum ('draft','posted','void');
create type public.transaction_kind as enum ('income','expense','transfer','owner_contribution','owner_draw','sale_receipt','purchase_payment','refund');
create type public.sales_channel as enum ('online','event');
create type public.order_status as enum ('draft','confirmed','paid','partially_paid','fulfilled','cancelled','refunded');
create type public.discount_scope as enum ('all_except_custom','selected_products','all_products');
create type public.card_status as enum ('active','redeemed','expired','blocked');

create table public.business_settings (
  id uuid primary key default gen_random_uuid(),
  business_name text not null default 'FLUX MOD',
  base_currency char(3) not null default 'EGP' check (base_currency = 'EGP'),
  timezone text not null default 'Africa/Cairo',
  inventory_ownership text not null default 'owned' check (inventory_ownership = 'owned'),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'viewer',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  ownership_pct numeric(7,4) not null check (ownership_pct >= 0 and ownership_pct <= 100),
  capital_contributed numeric(14,2) not null default 0 check (capital_contributed >= 0),
  joined_on date,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

-- Validate total active ownership at transaction time using a deferred constraint trigger.
create or replace function public.check_partner_ownership_total()
returns trigger language plpgsql as $$
declare total_pct numeric(9,4);
begin
  select coalesce(sum(ownership_pct),0) into total_pct from public.partners where is_active = true;
  if total_pct > 100.0000 then
    raise exception 'Active partner ownership cannot exceed 100%% (currently %)', total_pct;
  end if;
  return null;
end $$;
create constraint trigger partner_ownership_total
after insert or update or delete on public.partners
deferrable initially deferred for each row execute function public.check_partner_ownership_total();

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type public.account_type not null,
  opening_balance numeric(14,2) not null default 0,
  currency char(3) not null default 'EGP' check(currency='EGP'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  reference_no text unique not null default ('FM-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  kind public.transaction_kind not null,
  status public.transaction_status not null default 'draft',
  transaction_date timestamptz not null default now(),
  description text not null,
  amount numeric(14,2) not null check(amount > 0),
  from_account_id uuid references public.accounts(id),
  to_account_id uuid references public.accounts(id),
  related_order_id uuid,
  related_purchase_id uuid,
  created_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  attachment_path text,
  notes text,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_account_id is distinct from to_account_id)
);

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.financial_transactions(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  debit numeric(14,2) not null default 0 check(debit >= 0),
  credit numeric(14,2) not null default 0 check(credit >= 0),
  memo text,
  created_at timestamptz not null default now(),
  check (not (debit > 0 and credit > 0))
);
create index journal_entries_transaction_idx on public.journal_entries(transaction_id);
create index financial_transactions_date_idx on public.financial_transactions(transaction_date desc);

create or replace function public.assert_journal_balanced()
returns trigger language plpgsql as $$
declare tid uuid; deb numeric(16,2); cred numeric(16,2);
begin
  tid := coalesce(new.transaction_id, old.transaction_id);
  select coalesce(sum(debit),0), coalesce(sum(credit),0) into deb,cred
  from public.journal_entries where transaction_id=tid;
  if deb <> cred then raise exception 'Journal entry is not balanced: debit %, credit %', deb, cred; end if;
  return null;
end $$;
create constraint trigger journal_must_balance
after insert or update or delete on public.journal_entries
deferrable initially deferred for each row execute function public.assert_journal_balanced();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique,
  name text not null,
  category text,
  description text,
  selling_price numeric(14,2) not null default 0 check(selling_price >= 0),
  reorder_level numeric(14,3) not null default 0 check(reorder_level >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  movement_type text not null check(movement_type in ('opening','purchase','sale','sale_return','purchase_return','damage','adjustment')),
  quantity numeric(14,3) not null check(quantity > 0),
  unit_cost numeric(14,2) not null default 0 check(unit_cost >= 0),
  source_ref text,
  movement_date timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  notes text,
  created_at timestamptz not null default now()
);
create index inventory_movements_product_date_idx on public.inventory_movements(product_id,movement_date);

create table public.discount_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  discount_percent numeric(5,2) not null check(discount_percent > 0 and discount_percent <= 100),
  scope public.discount_scope not null default 'all_except_custom',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  max_uses_per_card integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check(ends_at > starts_at),
  check(max_uses_per_card is null or max_uses_per_card > 0)
);
create table public.discount_exclusions (
  campaign_id uuid not null references public.discount_campaigns(id) on delete cascade,
  product_id uuid not null references public.products(id),
  primary key(campaign_id,product_id)
);
create table public.discount_cards (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.discount_campaigns(id),
  code text not null unique,
  customer_id uuid references public.customers(id),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status public.card_status not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  check(expires_at > issued_at)
);
create table public.discount_redemptions (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.discount_cards(id),
  order_id uuid not null,
  discount_amount numeric(14,2) not null check(discount_amount >= 0),
  redeemed_at timestamptz not null default now(),
  created_by uuid references public.profiles(id)
);
create index discount_redemptions_card_idx on public.discount_redemptions(card_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique not null default ('ORD-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  customer_id uuid references public.customers(id),
  channel public.sales_channel not null,
  status public.order_status not null default 'draft',
  order_date timestamptz not null default now(),
  subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
  discount_total numeric(14,2) not null default 0 check(discount_total >= 0),
  shipping_fee numeric(14,2) not null default 0 check(shipping_fee >= 0),
  total numeric(14,2) generated always as (subtotal - discount_total + shipping_fee) stored,
  amount_paid numeric(14,2) not null default 0 check(amount_paid >= 0),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check(discount_total <= subtotal)
);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(14,3) not null check(quantity > 0),
  unit_price numeric(14,2) not null check(unit_price >= 0),
  unit_cost_snapshot numeric(14,2) not null default 0 check(unit_cost_snapshot >= 0),
  line_discount numeric(14,2) not null default 0 check(line_discount >= 0),
  line_total numeric(14,2) generated always as (quantity * unit_price - line_discount) stored,
  check(line_discount <= quantity * unit_price)
);
alter table public.financial_transactions
  add constraint financial_transactions_order_fk foreign key(related_order_id) references public.orders(id);
alter table public.discount_redemptions
  add constraint discount_redemptions_order_fk foreign key(order_id) references public.orders(id);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  purchase_no text unique not null default ('PUR-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  supplier_id uuid references public.suppliers(id),
  purchase_date timestamptz not null default now(),
  subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
  other_costs numeric(14,2) not null default 0 check(other_costs >= 0),
  total numeric(14,2) generated always as (subtotal + other_costs) stored,
  amount_paid numeric(14,2) not null default 0 check(amount_paid >= 0),
  status text not null default 'draft' check(status in ('draft','received','partially_paid','paid','cancelled')),
  notes text,
  created_by uuid references public.profiles(id)
);
create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(14,3) not null check(quantity > 0),
  unit_cost numeric(14,2) not null check(unit_cost >= 0)
);
alter table public.financial_transactions
  add constraint financial_transactions_purchase_fk foreign key(related_purchase_id) references public.purchases(id);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.financial_transactions(id),
  category text not null,
  vendor_name text,
  is_recurring boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  platform text,
  starts_on date,
  ends_on date,
  budget numeric(14,2) not null default 0,
  actual_spend numeric(14,2) not null default 0,
  attributed_revenue numeric(14,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue text,
  starts_at timestamptz,
  ends_at timestamptz,
  booth_cost numeric(14,2) not null default 0,
  other_costs numeric(14,2) not null default 0,
  sales_total numeric(14,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text not null,
  action text not null check(action in ('INSERT','UPDATE','DELETE')),
  old_data jsonb,
  new_data jsonb,
  changed_by uuid default auth.uid(),
  changed_at timestamptz not null default now()
);

create or replace function public.audit_row()
returns trigger language plpgsql security definer as $$
begin
  if tg_op='INSERT' then
    insert into public.audit_logs(table_name,record_id,action,new_data) values(tg_table_name, new.id::text, tg_op, to_jsonb(new));
    return new;
  elsif tg_op='UPDATE' then
    insert into public.audit_logs(table_name,record_id,action,old_data,new_data) values(tg_table_name, new.id::text, tg_op, to_jsonb(old),to_jsonb(new));
    return new;
  else
    insert into public.audit_logs(table_name,record_id,action,old_data) values(tg_table_name, old.id::text, tg_op, to_jsonb(old));
    return old;
  end if;
end $$;

create trigger audit_financial_transactions after insert or update or delete on public.financial_transactions for each row execute function public.audit_row();
create trigger audit_partners after insert or update or delete on public.partners for each row execute function public.audit_row();
create trigger audit_orders after insert or update or delete on public.orders for each row execute function public.audit_row();

-- Stock balance: owned stock only. Returns and adjustments are explicit movement rows.
create or replace view public.v_inventory_balance as
select p.id product_id, p.sku, p.name,
  coalesce(sum(case
    when im.movement_type in ('opening','purchase','sale_return','adjustment') then im.quantity
    when im.movement_type in ('sale','purchase_return','damage') then -im.quantity
    else 0 end),0) as quantity_on_hand,
  coalesce(sum(case when im.movement_type in ('opening','purchase') then im.quantity*im.unit_cost else 0 end),0) as gross_receipt_value
from public.products p left join public.inventory_movements im on im.product_id=p.id
group by p.id,p.sku,p.name;

create or replace view public.v_order_balances as
select o.id,o.order_no,o.channel,o.status,o.order_date,o.subtotal,o.discount_total,o.shipping_fee,o.total,
  o.amount_paid, greatest(o.total-o.amount_paid,0) as amount_due
from public.orders o;

create or replace view public.v_partner_ownership as
select id,full_name,ownership_pct,capital_contributed,is_active,
  sum(ownership_pct) filter(where is_active) over() as active_ownership_total
from public.partners;

-- RLS baseline: enable now. Add per-role policies before exposing tables through the API.
alter table public.business_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.partners enable row level security;
alter table public.accounts enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.journal_entries enable row level security;
alter table public.customers enable row level security;
alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.discount_campaigns enable row level security;
alter table public.discount_exclusions enable row level security;
alter table public.discount_cards enable row level security;
alter table public.discount_redemptions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
alter table public.expenses enable row level security;
alter table public.marketing_campaigns enable row level security;
alter table public.events enable row level security;
alter table public.audit_logs enable row level security;

-- No permissive policies are created intentionally: API access remains denied until
-- role-specific policies are reviewed and installed. Never put service_role keys in a browser.
