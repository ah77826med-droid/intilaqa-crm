-- INTILAQA CRM: reservation review workflow for authorized staff
-- Apply after migrations 001-004.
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
begin
  if not public.has_app_role(array['owner','general_manager','sales','customer_service']::public.app_role[]) then
    raise exception 'ليس لديك صلاحية مراجعة طلبات الحجز';
  end if;

  if p_decision not in ('approved','rejected') then
    raise exception 'قرار المراجعة غير صالح';
  end if;

  select plot_id, status into v_plot_id, v_status
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'طلب الحجز غير موجود';
  end if;

  if v_status <> 'pending_review' then
    raise exception 'هذا الطلب تمت مراجعته مسبقاً';
  end if;

  if p_decision = 'approved' then
    update public.reservations
      set status = 'approved', agreed_at = now()
      where id = p_reservation_id;
    update public.plots
      set status = 'reserved'
      where id = v_plot_id and status = 'temporarily_reserved';
    if not found then
      raise exception 'حالة القطعة لا تسمح بتأكيد الحجز';
    end if;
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
