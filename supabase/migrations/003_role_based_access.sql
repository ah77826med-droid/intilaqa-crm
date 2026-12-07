-- INTILAQA CRM: role-based access control hardening
-- Apply after 001_initial_schema.sql and 002_customer_portal_cloud.sql.

create or replace function public.has_app_role(allowed_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.active and p.role = any(allowed_roles)
     from public.profiles p
     where p.id = auth.uid()),
    false
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.has_app_role(array[
    'owner','general_manager','finance_manager','accountant','sales','customer_service'
  ]::public.app_role[]);
$$;

create or replace function public.is_finance()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.has_app_role(array[
    'owner','general_manager','finance_manager','accountant'
  ]::public.app_role[]);
$$;

-- PROFILES
drop policy if exists "profiles_read_own_or_staff" on public.profiles;
drop policy if exists "profiles_update_managers_only" on public.profiles;
create policy "profiles_read_own_or_management" on public.profiles
for select using (
  id = auth.uid()
  or public.has_app_role(array['owner','general_manager']::public.app_role[])
);
create policy "profiles_update_owner_only" on public.profiles
for update using (public.has_app_role(array['owner']::public.app_role[]))
with check (public.has_app_role(array['owner']::public.app_role[]));

-- PROJECTS
drop policy if exists "projects_read_active_or_staff" on public.projects;
drop policy if exists "projects_manage_by_managers" on public.projects;
create policy "projects_read_active_or_staff" on public.projects
for select using (active = true or public.is_staff());
create policy "projects_manage_by_management" on public.projects
for all using (public.has_app_role(array['owner','general_manager']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager']::public.app_role[]));

-- PLOTS
drop policy if exists "plots_public_browse_active_projects" on public.plots;
drop policy if exists "plots_manage_by_sales_or_managers" on public.plots;
create policy "plots_read_active_projects_or_staff" on public.plots
for select using (
  exists (select 1 from public.projects p where p.id = project_id and p.active = true)
  or public.is_staff()
);
create policy "plots_manage_sales_and_management" on public.plots
for all using (public.has_app_role(array['owner','general_manager','sales']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','sales']::public.app_role[]));

-- CUSTOMER ACCOUNTS
drop policy if exists "customer_account_read_self_or_staff" on public.customer_accounts;
drop policy if exists "customer_account_insert_self" on public.customer_accounts;
drop policy if exists "customer_account_manage_staff" on public.customer_accounts;
create policy "customer_accounts_read_own_or_permitted_staff" on public.customer_accounts
for select using (
  user_id = auth.uid()
  or public.has_app_role(array['owner','general_manager','sales','customer_service','finance_manager','accountant']::public.app_role[])
);
create policy "customer_accounts_insert_self" on public.customer_accounts
for insert with check (user_id = auth.uid() and public.current_app_role() = 'customer');
create policy "customer_accounts_update_management_service" on public.customer_accounts
for update using (public.has_app_role(array['owner','general_manager','customer_service']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','customer_service']::public.app_role[]));

-- RESERVATIONS
drop policy if exists "reservations_read_self_or_staff" on public.reservations;
drop policy if exists "reservations_manage_staff" on public.reservations;
create policy "reservations_read_customer_or_permitted_staff" on public.reservations
for select using (
  exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid())
  or public.has_app_role(array['owner','general_manager','sales','customer_service','finance_manager','accountant']::public.app_role[])
);
create policy "reservations_update_operations" on public.reservations
for update using (public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[]));

-- CUSTOMER DOCUMENTS
drop policy if exists "documents_read_self_or_staff" on public.customer_documents;
drop policy if exists "documents_review_staff" on public.customer_documents;
create policy "documents_read_customer_or_permitted_staff" on public.customer_documents
for select using (
  exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid())
  or public.has_app_role(array['owner','general_manager','sales','customer_service','finance_manager','accountant']::public.app_role[])
);
create policy "documents_review_operations" on public.customer_documents
for update using (public.has_app_role(array['owner','general_manager','customer_service']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','customer_service']::public.app_role[]));

-- FINANCE TABLES
drop policy if exists "periods_read_finance" on public.fiscal_periods;
drop policy if exists "periods_manage_managers" on public.fiscal_periods;
create policy "periods_read_finance" on public.fiscal_periods
for select using (public.is_finance());
create policy "periods_manage_finance_management" on public.fiscal_periods
for all using (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]));

drop policy if exists "accounts_read_finance" on public.accounts;
drop policy if exists "accounts_manage_finance_manager" on public.accounts;
create policy "accounts_read_finance" on public.accounts
for select using (public.is_finance());
create policy "accounts_manage_finance_management" on public.accounts
for all using (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]));

drop policy if exists "journals_read_finance" on public.journal_entries;
drop policy if exists "journals_create_finance" on public.journal_entries;
drop policy if exists "journals_update_finance" on public.journal_entries;
create policy "journals_read_finance" on public.journal_entries
for select using (public.is_finance());
create policy "journals_insert_finance" on public.journal_entries
for insert with check (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]));
create policy "journals_update_finance_management" on public.journal_entries
for update using (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager']::public.app_role[]));

drop policy if exists "journal_lines_read_finance" on public.journal_lines;
drop policy if exists "journal_lines_manage_finance" on public.journal_lines;
create policy "journal_lines_read_finance" on public.journal_lines
for select using (public.is_finance());
create policy "journal_lines_manage_finance" on public.journal_lines
for all using (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]));

drop policy if exists "schedules_read_self_or_finance" on public.payment_schedules;
drop policy if exists "schedules_manage_finance" on public.payment_schedules;
create policy "schedules_read_self_or_finance" on public.payment_schedules
for select using (
  exists (
    select 1 from public.reservations r
    join public.customer_accounts c on c.id = r.customer_id
    where r.id = reservation_id and c.user_id = auth.uid()
  ) or public.is_finance()
);
create policy "schedules_manage_finance" on public.payment_schedules
for all using (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]));

drop policy if exists "receipts_read_self_or_staff" on public.receipts;
drop policy if exists "receipts_submit_self" on public.receipts;
drop policy if exists "receipts_approve_finance" on public.receipts;
create policy "receipts_read_customer_or_finance" on public.receipts
for select using (
  exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid())
  or public.is_finance()
);
create policy "receipts_submit_self" on public.receipts
for insert with check (
  exists (select 1 from public.customer_accounts c where c.id = customer_id and c.user_id = auth.uid())
);
create policy "receipts_approve_finance" on public.receipts
for update using (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager','finance_manager','accountant']::public.app_role[]));

-- Staff document access in Storage follows the same active-staff check.
drop policy if exists "customer_docs_read_own_or_staff" on storage.objects;
create policy "customer_docs_read_own_or_active_staff" on storage.objects
for select to authenticated
using (
  bucket_id = 'customer-documents'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_staff()
  )
);
