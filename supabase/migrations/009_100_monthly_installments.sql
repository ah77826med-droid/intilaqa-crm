-- INTILAQA CRM: on reservation approval, record the first payment as paid
-- and generate exactly 100 monthly installments using the plot's configured values.
alter table public.payment_schedules
  add column if not exists installment_no integer,
  add column if not exists installment_type text,
  add column if not exists paid_at timestamptz;

create unique index if not exists payment_schedules_reservation_installment_unique
  on public.payment_schedules(reservation_id, installment_no)
  where installment_no is not null;

alter table public.payment_schedules
  drop constraint if exists payment_schedules_installment_type_check;
alter table public.payment_schedules
  add constraint payment_schedules_installment_type_check
  check (installment_type is null or installment_type in ('down_payment','monthly'));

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
  v_price numeric(14,2);
  v_down_payment numeric(14,2);
  v_monthly numeric(14,2);
  v_approved_at timestamptz := now();
  v_updated_count integer;
begin
  if not public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[]) then
    raise exception 'ليس لديك صلاحية مراجعة طلبات الحجز';
  end if;

  if p_decision not in ('approved','rejected') then
    raise exception 'قرار المراجعة غير صالح';
  end if;

  select r.plot_id, r.status, r.customer_id,
         p.price_yer, p.first_payment_yer, p.monthly_installment_yer
    into v_plot_id, v_status, v_customer_id,
         v_price, v_down_payment, v_monthly
  from public.reservations r
  join public.plots p on p.id = r.plot_id
  where r.id = p_reservation_id
  for update of r, p;

  if not found then
    raise exception 'طلب الحجز غير موجود';
  end if;

  if v_status <> 'pending_review' then
    raise exception 'هذا الطلب تمت مراجعته مسبقاً';
  end if;

  if p_decision = 'approved' then
    if coalesce(v_down_payment,0) <= 0 or coalesce(v_monthly,0) <= 0 then
      raise exception 'بيانات الدفعة الأولى أو القسط الشهري غير مكتملة للقطعة';
    end if;

    update public.reservations
      set status = 'approved', agreed_at = v_approved_at
      where id = p_reservation_id;

    update public.plots
      set status = 'reserved'
      where id = v_plot_id and status = 'temporarily_reserved';
    get diagnostics v_updated_count = row_count;
    if v_updated_count = 0 then
      raise exception 'حالة القطعة لا تسمح بتأكيد الحجز';
    end if;

    -- First payment: treated as received/paid as part of the approval process.
    insert into public.payment_schedules
      (reservation_id, due_date, amount_yer, status, installment_no, installment_type, paid_at)
    values
      (p_reservation_id, v_approved_at::date, v_down_payment, 'paid', 0, 'down_payment', v_approved_at)
    on conflict (reservation_id, installment_no)
      where installment_no is not null
    do nothing;

    -- Exactly 100 monthly installments, starting one month after approval.
    insert into public.payment_schedules
      (reservation_id, due_date, amount_yer, status, installment_no, installment_type)
    select
      p_reservation_id,
      (v_approved_at::date + (g.n || ' months')::interval)::date,
      v_monthly,
      'due',
      g.n,
      'monthly'
    from generate_series(1,100) as g(n)
    on conflict (reservation_id, installment_no)
      where installment_no is not null
    do nothing;

  else
    update public.reservations
      set status = 'rejected'
      where id = p_reservation_id;
    update public.plots
      set status = 'available'
      where id = v_plot_id and status = 'temporarily_reserved';
  end if;
end;
$$;

revoke all on function public.review_customer_reservation(uuid,text) from public;
grant execute on function public.review_customer_reservation(uuid,text) to authenticated;

-- Verification query after migration: approval creates 1 paid down-payment row + 100 monthly rows.
select installment_type, status, count(*) as row_count
from public.payment_schedules
group by installment_type, status
order by installment_type, status;
