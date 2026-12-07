-- INTILAQA CRM: customer in-app notifications when a reservation is approved
create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_accounts(id) on delete cascade,
  reservation_id uuid references public.reservations(id) on delete set null,
  title text not null,
  message text not null,
  notification_type text not null default 'reservation_approved',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists customer_notifications_customer_created_idx
  on public.customer_notifications(customer_id, created_at desc);

alter table public.customer_notifications enable row level security;
drop policy if exists customer_notifications_read_own on public.customer_notifications;
create policy customer_notifications_read_own on public.customer_notifications
for select to authenticated
using (exists (
  select 1 from public.customer_accounts ca
  where ca.id = customer_notifications.customer_id and ca.user_id = auth.uid()
));
drop policy if exists customer_notifications_mark_own_read on public.customer_notifications;
create policy customer_notifications_mark_own_read on public.customer_notifications
for update to authenticated
using (exists (
  select 1 from public.customer_accounts ca
  where ca.id = customer_notifications.customer_id and ca.user_id = auth.uid()
))
with check (exists (
  select 1 from public.customer_accounts ca
  where ca.id = customer_notifications.customer_id and ca.user_id = auth.uid()
));

create or replace function public.review_customer_reservation(
  p_reservation_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot_id uuid;
  v_status text;
  v_customer_id uuid;
  v_plot_code text;
  v_block_no text;
begin
  if not public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[]) then
    raise exception 'ليس لديك صلاحية مراجعة طلبات الحجز';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'قرار المراجعة غير صالح';
  end if;

  select r.plot_id, r.status, r.customer_id, p.plot_code, p.block_no
    into v_plot_id, v_status, v_customer_id, v_plot_code, v_block_no
  from public.reservations r
  join public.plots p on p.id = r.plot_id
  where r.id = p_reservation_id
  for update of r;

  if not found then raise exception 'طلب الحجز غير موجود'; end if;
  if v_status <> 'pending_review' then raise exception 'هذا الطلب تمت مراجعته مسبقاً'; end if;

  if p_decision = 'approved' then
    update public.reservations set status='approved', agreed_at=now() where id=p_reservation_id;
    update public.plots set status='reserved' where id=v_plot_id and status='temporarily_reserved';
    if not found then raise exception 'حالة القطعة لا تسمح بتأكيد الحجز'; end if;

    insert into public.customer_notifications(customer_id,reservation_id,title,message,notification_type)
    values (
      v_customer_id,p_reservation_id,'تم اعتماد طلب حجزك',
      'تم اعتماد حجزك للقطعة رقم '||coalesce(v_plot_code,'—')||' في البلك '||coalesce(v_block_no,'—')||' بمشروع الارتقاء العقاري بالحديدة. يمكنك متابعة تفاصيل الحجز والأقساط من حسابك.',
      'reservation_approved'
    );
  else
    update public.reservations set status='rejected' where id=p_reservation_id;
    update public.plots set status='available' where id=v_plot_id and status='temporarily_reserved';
  end if;
end;
$$;
revoke all on function public.review_customer_reservation(uuid,text) from public;
grant execute on function public.review_customer_reservation(uuid,text) to authenticated;
