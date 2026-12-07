-- INTILAQA CRM: initial cloud database schema
-- Apply in Supabase SQL Editor. Do not expose service_role keys in the app.

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('owner','general_manager','finance_manager','accountant','sales','customer_service','customer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plot_status as enum ('available','temporarily_reserved','reserved','sold');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.journal_status as enum ('draft','posted','reversed');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  full_name text not null default '',
  phone text,
  role public.app_role not null default 'customer',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.plots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  plot_code text not null,
  block_no text,
  area_m2 numeric(12,2) not null check (area_m2 > 0),
  street_width_m numeric(8,2),
  price_yer numeric(14,2) not null check (price_yer >= 0),
  first_payment_yer numeric(14,2) not null default 0 check (first_payment_yer >= 0),
  monthly_installment_yer numeric(14,2) not null default 0 check (monthly_installment_yer >= 0),
  status public.plot_status not null default 'available',
  created_at timestamptz not null default now(),
  unique(project_id, plot_code)
);

create table if not exists public.customer_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  customer_no text unique,
  national_id_last4 text,
  created_at timestamptz not null default now(),
  unique(user_id)
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_accounts(id),
  plot_id uuid not null references public.plots(id),
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','cancelled','converted')),
  agreed_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Prevent two active reservations from claiming the same plot.
create unique index if not exists one_active_reservation_per_plot
on public.reservations(plot_id)
where status in ('pending_review','approved','converted');

create table if not exists public.customer_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_accounts(id),
  reservation_id uuid references public.reservations(id),
  document_type text not null check (document_type in ('identity','deposit_receipt','contract','other')),
  storage_path text not null,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected')),
  uploaded_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.fiscal_periods (
  id uuid primary key default gen_random_uuid(),
  period_name text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'open' check (status in ('open','closed')),
  closed_by uuid references public.profiles(id),
  closed_at timestamptz,
  check (ends_on >= starts_on)
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique,
  account_name text not null,
  account_type text not null check (account_type in ('asset','liability','equity','revenue','expense')),
  active boolean not null default true
);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_no text unique,
  fiscal_period_id uuid not null references public.fiscal_periods(id),
  entry_date date not null,
  description text not null,
  status public.journal_status not null default 'draft',
  created_by uuid references public.profiles(id),
  posted_by uuid references public.profiles(id),
  posted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid not null references public.journal_entries(id) on delete cascade,
  account_id uuid not null references public.accounts(id),
  customer_id uuid references public.customer_accounts(id),
  project_id uuid references public.projects(id),
  debit_yer numeric(14,2) not null default 0 check (debit_yer >= 0),
  credit_yer numeric(14,2) not null default 0 check (credit_yer >= 0),
  memo text,
  check ((debit_yer > 0 and credit_yer = 0) or (credit_yer > 0 and debit_yer = 0))
);

create table if not exists public.payment_schedules (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id),
  due_date date not null,
  amount_yer numeric(14,2) not null check (amount_yer > 0),
  status text not null default 'due' check (status in ('due','partially_paid','paid','overdue')),
  created_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_accounts(id),
  reservation_id uuid references public.reservations(id),
  receipt_no text unique,
  amount_yer numeric(14,2) not null check (amount_yer > 0),
  payment_date date not null,
  payment_method text not null check (payment_method in ('bank_transfer','bank_deposit','cash','other')),
  reference_no text,
  proof_document_id uuid references public.customer_documents(id),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  journal_entry_id uuid references public.journal_entries(id),
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns public.app_role
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active = true
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() <> 'customer', false)
$$;

create or replace function public.is_finance()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('owner','general_manager','finance_manager','accountant'), false)
$$;

-- Profile creation is always customer by default; staff roles must be granted by an administrator.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, username, full_name, phone, role)
  values (new.id, new.raw_user_meta_data->>'username',
          coalesce(new.raw_user_meta_data->>'full_name',''),
          new.phone, 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.plots enable row level security;
alter table public.customer_accounts enable row level security;
alter table public.reservations enable row level security;
alter table public.customer_documents enable row level security;
alter table public.fiscal_periods enable row level security;
alter table public.accounts enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.payment_schedules enable row level security;
alter table public.receipts enable row level security;

-- Employees can view profiles; customers can view only their own profile.
create policy "profiles_read_own_or_staff" on public.profiles for select
using (id = auth.uid() or public.is_staff());
-- Profile role and active status are administrator-controlled; no self-service role edits.
create policy "profiles_update_managers_only" on public.profiles for update
using (public.current_app_role() in ('owner','general_manager'))
with check (public.current_app_role() in ('owner','general_manager'));

create policy "projects_read_active_or_staff" on public.projects for select
using (active = true or public.is_staff());
create policy "projects_manage_by_managers" on public.projects for all
using (public.current_app_role() in ('owner','general_manager'))
with check (public.current_app_role() in ('owner','general_manager'));

create policy "plots_read_all_signed_in" on public.plots for select
using (auth.uid() is not null);
create policy "plots_manage_by_sales_or_managers" on public.plots for all
using (public.current_app_role() in ('owner','general_manager','sales'))
with check (public.current_app_role() in ('owner','general_manager','sales'));

create policy "customer_account_read_self_or_staff" on public.customer_accounts for select
using (user_id = auth.uid() or public.is_staff());
create policy "customer_account_insert_self" on public.customer_accounts for insert
with check (user_id = auth.uid() and public.current_app_role() = 'customer');
create policy "customer_account_manage_staff" on public.customer_accounts for update
using (public.is_staff()) with check (public.is_staff());

create policy "reservations_read_self_or_staff" on public.reservations for select
using (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()) or public.is_staff());
create policy "reservations_create_self" on public.reservations for insert
with check (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()));
create policy "reservations_manage_staff" on public.reservations for update
using (public.is_staff()) with check (public.is_staff());

create policy "documents_read_self_or_staff" on public.customer_documents for select
using (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()) or public.is_staff());
create policy "documents_upload_self" on public.customer_documents for insert
with check (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()));
create policy "documents_review_staff" on public.customer_documents for update
using (public.is_staff()) with check (public.is_staff());

create policy "periods_read_finance" on public.fiscal_periods for select using (public.is_finance());
create policy "periods_manage_managers" on public.fiscal_periods for all
using (public.current_app_role() in ('owner','general_manager','finance_manager'))
with check (public.current_app_role() in ('owner','general_manager','finance_manager'));

create policy "accounts_read_finance" on public.accounts for select using (public.is_finance());
create policy "accounts_manage_finance_manager" on public.accounts for all
using (public.current_app_role() in ('owner','general_manager','finance_manager'))
with check (public.current_app_role() in ('owner','general_manager','finance_manager'));

create policy "journals_read_finance" on public.journal_entries for select using (public.is_finance());
create policy "journals_create_finance" on public.journal_entries for insert
with check (public.is_finance());
create policy "journals_update_finance" on public.journal_entries for update
using (public.is_finance()) with check (public.is_finance());

create policy "journal_lines_read_finance" on public.journal_lines for select using (public.is_finance());
create policy "journal_lines_manage_finance" on public.journal_lines for all
using (public.is_finance()) with check (public.is_finance());

create policy "schedules_read_self_or_finance" on public.payment_schedules for select
using (exists (select 1 from public.reservations r join public.customer_accounts c on c.id = r.customer_id where r.id = reservation_id and c.user_id = auth.uid()) or public.is_finance());
create policy "schedules_manage_finance" on public.payment_schedules for all
using (public.is_finance()) with check (public.is_finance());

create policy "receipts_read_self_or_staff" on public.receipts for select
using (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()) or public.is_staff());
create policy "receipts_submit_self" on public.receipts for insert
with check (exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid()));
create policy "receipts_approve_finance" on public.receipts for update
using (public.is_finance()) with check (public.is_finance());

-- Seed starter chart of accounts (can be edited by finance manager).
insert into public.accounts(account_code, account_name, account_type) values
('1000','الصندوق','asset'),
('1010','البنك','asset'),
('1100','ذمم العملاء','asset'),
('2000','التزامات العملاء والدفعات المقدمة','liability'),
('3000','رأس المال','equity'),
('4000','إيرادات بيع الأراضي','revenue'),
('5000','مصروفات تشغيلية','expense')
on conflict (account_code) do nothing;
