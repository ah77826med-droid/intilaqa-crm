-- INTILAQA CRM: save customer's explicit acknowledgement of the land contract summary
create table if not exists public.reservation_agreements (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null unique references public.reservations(id) on delete cascade,
  customer_user_id uuid not null references auth.users(id),
  contract_version text not null,
  contract_snapshot jsonb not null,
  accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.reservation_agreements enable row level security;

drop policy if exists "reservation_agreements_read_self_or_staff" on public.reservation_agreements;
create policy "reservation_agreements_read_self_or_staff"
on public.reservation_agreements for select to authenticated
using (
  customer_user_id = auth.uid()
  or public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[])
);

create or replace function public.create_customer_reservation_with_agreement(
  p_plot_id uuid,
  p_contract_version text,
  p_contract_snapshot jsonb,
  p_accepted boolean
)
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
  if p_accepted is distinct from true then
    raise exception 'يجب الإقرار بالموافقة على بيانات وشروط اتفاق التمليك';
  end if;
  if p_contract_version is null or p_contract_snapshot is null then
    raise exception 'بيانات اتفاق التمليك غير مكتملة';
  end if;

  select id into v_customer_id
  from public.customer_accounts where user_id = v_user_id;
  if v_customer_id is null then
    raise exception 'ملف العميل غير موجود؛ أكمل بيانات العميل أولاً';
  end if;

  select status into v_status
  from public.plots where id = p_plot_id for update;
  if not found then
    raise exception 'القطعة غير موجودة';
  end if;
  if v_status <> 'available' then
    raise exception 'عذراً، هذه القطعة لم تعد متاحة';
  end if;

  insert into public.reservations(customer_id, plot_id, status, created_by)
  values (v_customer_id, p_plot_id, 'pending_review', v_user_id)
  returning id into v_reservation_id;

  insert into public.reservation_agreements
    (reservation_id, customer_user_id, contract_version, contract_snapshot)
  values
    (v_reservation_id, v_user_id, p_contract_version, p_contract_snapshot);

  update public.plots set status = 'temporarily_reserved'
  where id = p_plot_id;

  return v_reservation_id;
end;
$$;

revoke all on function public.create_customer_reservation_with_agreement(uuid,text,jsonb,boolean) from public;
grant execute on function public.create_customer_reservation_with_agreement(uuid,text,jsonb,boolean) to authenticated;
