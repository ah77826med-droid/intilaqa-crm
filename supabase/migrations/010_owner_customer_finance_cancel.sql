-- INTILAQA CRM: owner controls for customer records, finance visibility and reservation cancellation
-- Cancellation preserves the reservation and payment history; it never deletes financial records.

create or replace function public.cancel_customer_reservation(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot_id uuid;
  v_status text;
begin
  if not public.has_app_role(array['owner','general_manager']::public.app_role[]) then
    raise exception 'إلغاء الحجوزات متاح للمالك أو المدير العام فقط';
  end if;

  select plot_id, status
    into v_plot_id, v_status
  from public.reservations
  where id = p_reservation_id
  for update;

  if not found then
    raise exception 'طلب الحجز غير موجود';
  end if;

  if v_status = 'cancelled' then
    raise exception 'الحجز ملغي مسبقاً';
  end if;

  if v_status = 'rejected' then
    raise exception 'الطلب مرفوض مسبقاً';
  end if;

  if v_status = 'converted' then
    raise exception 'لا يمكن إلغاء حجز تم استكمال التملك له؛ يلزم إجراء تسوية موثقة';
  end if;

  update public.reservations
    set status = 'cancelled'
  where id = p_reservation_id;

  update public.plots
    set status = 'available'
  where id = v_plot_id
    and status in ('temporarily_reserved','reserved');

  -- Keep payment schedules and receipts intact as an audit trail.
end;
$$;

revoke all on function public.cancel_customer_reservation(uuid) from public;
grant execute on function public.cancel_customer_reservation(uuid) to authenticated;

-- Read permissions already follow the role matrix established in migration 003:
-- customer records and reservations: owner/general_manager/sales/customer_service/finance_manager/accountant
-- financial schedules, receipts, accounts and journals: owner/general_manager/finance_manager/accountant
