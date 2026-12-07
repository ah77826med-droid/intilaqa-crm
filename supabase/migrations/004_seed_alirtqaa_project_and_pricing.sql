-- INTILAQA CRM: seed verified Al-Irtqa'a project profile and pricing tiers
-- Apply after migrations 001, 002 and 003.
-- This seeds the project and advertised pricing categories only.
-- Individual plots are intentionally not created until plot numbers are verified.

create table if not exists public.project_price_tiers (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  tier_code text not null,
  area_label text not null,
  area_m2 numeric(12,2) not null check (area_m2 > 0),
  street_width_m numeric(8,2) not null check (street_width_m > 0),
  price_yer numeric(14,2) not null check (price_yer >= 0),
  first_payment_yer numeric(14,2) not null check (first_payment_yer >= 0),
  monthly_installment_yer numeric(14,2) not null check (monthly_installment_yer >= 0),
  active boolean not null default true,
  unique(project_id, tier_code)
);

alter table public.project_price_tiers enable row level security;

drop policy if exists "price_tiers_public_read_active" on public.project_price_tiers;
create policy "price_tiers_public_read_active" on public.project_price_tiers
for select using (
  active = true and exists (
    select 1 from public.projects p
    where p.id = project_id and p.active = true
  )
);

drop policy if exists "price_tiers_manage_management" on public.project_price_tiers;
create policy "price_tiers_manage_management" on public.project_price_tiers
for all using (public.has_app_role(array['owner','general_manager']::public.app_role[]))
with check (public.has_app_role(array['owner','general_manager']::public.app_role[]));

create unique index if not exists projects_name_city_unique on public.projects(name, city);

insert into public.projects(name, city, description, active)
values (
  'مشروع الارتقاء العقاري',
  'الحديدة',
  'شمال شرق شارع جيزان، مباشرة على شارع 160 متراً التجاري والاقتصادي الرابط بين شارع جيزان وكيلو 16.',
  true
)
on conflict (name, city) do update set description=excluded.description, active=true;

insert into public.project_price_tiers
(project_id, tier_code, area_label, area_m2, street_width_m, price_yer, first_payment_yer, monthly_installment_yer)
select p.id, v.tier_code, v.area_label, v.area_m2, v.street_width_m, v.price_yer, v.first_payment_yer, v.monthly_installment_yer
from public.projects p
cross join (values
 ('3L-10','3 لبن',132,10,1320000,20000,13000),
 ('4L-10','4 لبن',176,10,1760000,20000,17400),
 ('4L-12','4 لبن',176,12,2000000,20000,20000),
 ('5L-12','5 لبن',220,12,2500000,25000,25000),
 ('5L-14','5 لبن',220,14,2700000,27000,27000),
 ('5L-16','5 لبن',220,16,2900000,29000,29000)
) as v(tier_code,area_label,area_m2,street_width_m,price_yer,first_payment_yer,monthly_installment_yer)
where p.name = 'مشروع الارتقاء العقاري' and p.city = 'الحديدة'
on conflict (project_id, tier_code) do update set
 area_label=excluded.area_label,
 area_m2=excluded.area_m2,
 street_width_m=excluded.street_width_m,
 price_yer=excluded.price_yer,
 first_payment_yer=excluded.first_payment_yer,
 monthly_installment_yer=excluded.monthly_installment_yer,
 active=true;
