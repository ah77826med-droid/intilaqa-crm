-- INTILAQA CRM: cloud-backed customer portal and atomic reservations
-- Apply after 001_initial_schema.sql.

alter table public.profiles add column if not exists email text;
update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is null;

alter table public.customer_accounts
  add column if not exists full_name text not null default '',
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists city text;

-- New customers can browse active projects and their plots before signing in.
drop policy if exists "plots_read_all_signed_in" on public.plots;
create policy "plots_public_browse_active_projects" on public.plots
for select
using (exists (
  select 1 from public.projects p
  where p.id = project_id and p.active = true
));

-- Staff can manage customer records; each customer can create/read only their own.
drop policy if exists "customer_account_read_self_or_staff" on public.customer_accounts;
create policy "customer_account_read_self_or_staff" on public.customer_accounts
for select using (user_id = auth.uid() or public.is_staff());

drop policy if exists "customer_account_insert_self" on public.customer_accounts;
create policy "customer_account_insert_self" on public.customer_accounts
for insert with check (user_id = auth.uid() and public.current_app_role() = 'customer');

drop policy if exists "customer_account_manage_staff" on public.customer_accounts;
create policy "customer_account_manage_staff" on public.customer_accounts
for update using (public.is_staff()) with check (public.is_staff());

-- Customers may create a reservation only through this transaction-safe function.
drop policy if exists "reservations_create_self" on public.reservations;
create or replace function public.create_customer_reservation(p_plot_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_customer_id uuid;
  v_status public.plot_status;
  v_reservation_id uuid;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  if public.current_app_role() <> 'customer' then
    raise exception 'هذه العملية متاحة لحسابات العملاء فقط';
  end if;

  select id into v_customer_id
  from public.customer_accounts
  where user_id = v_user_id;

  if v_customer_id is null then
    raise exception 'ملف العميل غير موجود؛ أكمل بيانات العميل أولاً';
  end if;

  select status into v_status
  from public.plots
  where id = p_plot_id
  for update;

  if not found then
    raise exception 'القطعة غير موجودة';
  end if;

  if v_status <> 'available' then
    raise exception 'عذراً، هذه القطعة لم تعد متاحة';
  end if;

  insert into public.reservations(customer_id, plot_id, status, created_by)
  values (v_customer_id, p_plot_id, 'pending_review', v_user_id)
  returning id into v_reservation_id;

  update public.plots
  set status = 'temporarily_reserved'
  where id = p_plot_id;

  return v_reservation_id;
end;
$$;

revoke all on function public.create_customer_reservation(uuid) from public;
grant execute on function public.create_customer_reservation(uuid) to authenticated;

-- Private storage for customer identity and deposit proof files.
insert into storage.buckets(id, name, public)
values ('customer-documents', 'customer-documents', false)
on conflict (id) do nothing;

drop policy if exists "customer_docs_upload_own_folder" on storage.objects;
create policy "customer_docs_upload_own_folder" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'customer-documents'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "customer_docs_read_own_or_staff" on storage.objects;
create policy "customer_docs_read_own_or_staff" on storage.objects
for select to authenticated
using (
  bucket_id = 'customer-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_staff()
  )
);

-- Customers can insert document metadata only for their own customer account.
drop policy if exists "documents_upload_self" on public.customer_documents;
create policy "documents_upload_self" on public.customer_documents
for insert with check (
  exists (
    select 1 from public.customer_accounts c
    where c.id = customer_id and c.user_id = auth.uid()
  )
  and uploaded_by = auth.uid()
);

-- Keep email and customer metadata synchronized for newly registered accounts.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, username, full_name, phone, email, role)
  values (
    new.id,
    new.raw_user_meta_data->>'username',
    coalesce(new.raw_user_meta_data->>'full_name',''),
    new.phone,
    new.email,
    'customer'
  )
  on conflict (id) do update
  set email = excluded.email,
      full_name = case when profiles.full_name = '' then excluded.full_name else profiles.full_name end;
  return new;
end;
$$;
