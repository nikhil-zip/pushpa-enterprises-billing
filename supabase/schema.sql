-- Run in Supabase SQL Editor. Invoice numbers come from a PostgreSQL sequence;
-- numbers are consumed once and never reused, including after deletes.
create sequence if not exists public.invoice_serial_seq start 1;

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  invoice_no text not null,
  invoice_date date not null,
  customer_name text not null,
  customer_address text not null default '',
  total numeric(14,2) not null default 0,
  drive_file_id text,
  drive_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, invoice_no)
);
create table if not exists public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  description text not null default '',
  size text not null default '',
  quantity numeric(14,3) not null default 0,
  unit text not null default 'Pcs',
  rate numeric(14,2) not null default 0,
  amount numeric(14,2) generated always as (round(quantity * rate, 2)) stored
);
-- This singleton allowlist makes the connected account a single billing owner.
-- After creating the owner auth account, add its UUID here using the README query.
create table if not exists public.billing_owner (
  singleton boolean not null default true unique check (singleton),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.billing_owner add column if not exists singleton boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.billing_owner'::regclass and conname='billing_owner_singleton_check') then
    alter table public.billing_owner add constraint billing_owner_singleton_check check (singleton);
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.billing_owner'::regclass and conname='billing_owner_singleton_unique') then
    alter table public.billing_owner add constraint billing_owner_singleton_unique unique (singleton);
  end if;
end $$;
alter table public.billing_owner enable row level security;
revoke all on table public.billing_owner from public, anon, authenticated;

create or replace function public.is_billing_owner(p_user uuid default auth.uid())
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select p_user = auth.uid()
    and (select count(*) = 1 from public.billing_owner)
    and exists (select 1 from public.billing_owner where user_id = p_user)
$$;
revoke all on function public.is_billing_owner(uuid) from public, anon, authenticated;
grant execute on function public.is_billing_owner(uuid) to authenticated;

create index if not exists invoices_owner_date_idx on public.invoices(owner_id, invoice_date desc);
create index if not exists invoices_owner_customer_idx on public.invoices(owner_id, customer_name);
revoke all on public.invoices from public, anon, authenticated;
revoke all on public.invoice_items from public, anon, authenticated;
grant select on public.invoices to authenticated;
grant select on public.invoice_items to authenticated;

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
    where schemaname='public' and tablename in ('invoices','invoice_items')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
create policy "Owner reads invoices" on public.invoices for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_billing_owner()))
;
create policy "Owner reads invoice items" on public.invoice_items for select to authenticated
  using ((select public.is_billing_owner()) and exists (select 1 from public.invoices i where i.id = invoice_id and i.owner_id = (select auth.uid())))
;

create or replace function public.save_invoice(
  p_invoice_id uuid,
  p_invoice_date date,
  p_customer_name text,
  p_customer_address text,
  p_items jsonb
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid := auth.uid(); v_id uuid; v_no text; v_total numeric(14,2);
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if not public.is_billing_owner() then raise exception 'This account is not configured as the billing owner'; end if;
  if nullif(trim(p_customer_name), '') is null then raise exception 'Customer name is required'; end if;
  if length(trim(p_customer_name)) > 200 or length(coalesce(p_customer_address,'')) > 1000 then raise exception 'Customer name or address is too long'; end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Products must be supplied as a list'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'At least one product is required'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x) <> 'object'
    or coalesce(nullif(x->>'quantity',''),'0') !~ '^[0-9]+([.][0-9]+)?([eE][+-]?[0-9]+)?$'
    or coalesce(nullif(x->>'rate',''),'0') !~ '^[0-9]+([.][0-9]+)?([eE][+-]?[0-9]+)?$'
    or coalesce(nullif(x->>'quantity',''),'0')::numeric < 0
    or coalesce(nullif(x->>'rate',''),'0')::numeric < 0) then
    raise exception 'Product quantities and rates must be valid non-negative numbers';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where length(coalesce(x->>'description','')) > 500 or length(coalesce(x->>'size','')) > 100 or length(coalesce(x->>'unit','Pcs')) > 20) then
    raise exception 'Product description, size or unit is too long';
  end if;
  select coalesce(sum(round(round(coalesce(nullif(x->>'quantity',''),'0')::numeric, 3) * round(coalesce(nullif(x->>'rate',''),'0')::numeric, 2), 2)),0) into v_total from jsonb_array_elements(p_items) x;
  if p_invoice_id is null then
    v_no := 'PE/' || lpad(nextval('public.invoice_serial_seq')::text, 3, '0');
    insert into public.invoices(owner_id, invoice_no, invoice_date, customer_name, customer_address, total)
      values(v_owner, v_no, p_invoice_date, trim(p_customer_name), coalesce(p_customer_address,''), v_total) returning id into v_id;
  else
    update public.invoices set invoice_date=p_invoice_date, customer_name=trim(p_customer_name), customer_address=coalesce(p_customer_address,''), total=v_total, updated_at=now()
      where id=p_invoice_id and owner_id=v_owner returning id, invoice_no into v_id, v_no;
    if v_id is null then raise exception 'Invoice not found or access denied'; end if;
    delete from public.invoice_items where invoice_id=v_id;
  end if;
  insert into public.invoice_items(invoice_id, description, size, quantity, unit, rate)
    select v_id, coalesce(x->>'description',''), coalesce(x->>'size',''), coalesce(nullif(x->>'quantity',''),'0')::numeric,
      coalesce(nullif(x->>'unit',''), 'Pcs'), coalesce(nullif(x->>'rate',''),'0')::numeric
    from jsonb_array_elements(p_items) x;
  return jsonb_build_object('id',v_id,'invoice_no',v_no,'total',v_total);
end; $$;
revoke all on function public.save_invoice(uuid,date,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_invoice(uuid,date,text,text,jsonb) to authenticated;
create or replace function public.delete_invoice(p_invoice_id uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_billing_owner() then raise exception 'Billing owner access required'; end if;
  delete from public.invoices where id=p_invoice_id and owner_id=auth.uid();
  return found;
end; $$;
revoke all on function public.delete_invoice(uuid) from public, anon, authenticated;
grant execute on function public.delete_invoice(uuid) to authenticated;

drop function if exists public.set_invoice_drive_file(uuid,text,text);
create function public.set_invoice_drive_file(p_invoice_id uuid, p_drive_file_id text, p_drive_url text)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_saved_id text;
begin
  if not public.is_billing_owner() then raise exception 'Billing owner access required'; end if;
  if p_drive_file_id is null or length(p_drive_file_id) > 200 or length(coalesce(p_drive_url,'')) > 2000 then raise exception 'Invalid Drive metadata'; end if;
  update public.invoices set drive_file_id=coalesce(drive_file_id,p_drive_file_id),
    drive_url=coalesce(p_drive_url,drive_url), updated_at=now()
    where id=p_invoice_id and owner_id=auth.uid() returning drive_file_id into v_saved_id;
  return v_saved_id;
end; $$;
revoke all on function public.set_invoice_drive_file(uuid,text,text) from public, anon, authenticated;
grant execute on function public.set_invoice_drive_file(uuid,text,text) to authenticated;

revoke all on sequence public.invoice_serial_seq from public, anon, authenticated;
