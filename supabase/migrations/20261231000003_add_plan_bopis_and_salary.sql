-- Міграція: підтримка каналу Бопіс, тарифних посад ЗП та календарних/відпрацьованих днів для розрахунку денного плану, прогнозу й ЗП

-- 1. Канал «Бопіс» у факті виконання плану (actual_amount = Факт УТ, bopis_amount = Факт Бопіс, разом = actual_amount + bopis_amount)
alter table public.rating_plan_actuals
  add column if not exists bopis_amount numeric(14,2) not null default 0
    constraint rating_plan_actuals_bopis_amount_check
    check (bopis_amount >= 0);

comment on column public.rating_plan_actuals.actual_amount is 'Факт продажів по каналу УТ (грн)';
comment on column public.rating_plan_actuals.bopis_amount is 'Факт продажів по каналу Бопіс (грн); загальний факт = actual_amount + bopis_amount';

-- 2. Тарифна категорія посади працівника для розрахунку ЗП (ДМ / Старший продавець / Продавець)
alter table public.rating_employee_plan_allocations
  add column if not exists salary_tier text
    constraint rating_employee_plan_allocations_salary_tier_check
    check (salary_tier is null or salary_tier in ('dm', 'senior', 'seller'));

comment on column public.rating_employee_plan_allocations.salary_tier is 'Тарифна група для розрахунку ЗП: dm (ДМ), senior (С), seller (П); null = автовизначення з посади';

-- 3. Опціональне перевизначення кількості днів у місяці для плану магазину (null = авто з календаря period_month)
alter table public.rating_store_plans
  add column if not exists days_in_month smallint
    constraint rating_store_plans_days_in_month_check
    check (days_in_month is null or (days_in_month >= 1 and days_in_month <= 31));

comment on column public.rating_store_plans.days_in_month is 'Кількість днів у місяці для розрахунку денного плану і прогнозу (null = календарна кількість днів period_month)';

-- 4. Опціональна кількість відпрацьованих днів у зрізі (null = авто з дня дати зрізу snapshot_date)
alter table public.rating_snapshots
  add column if not exists worked_days smallint
    constraint rating_snapshots_worked_days_check
    check (worked_days is null or (worked_days >= 1 and worked_days <= 31));

comment on column public.rating_snapshots.worked_days is 'Кількість відпрацьованих днів у місяці станом на цей зріз (null = день із snapshot_date)';
