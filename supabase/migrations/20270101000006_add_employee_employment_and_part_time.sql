-- Міграція: ставка зайнятості при оформленні (employment_rate) та статус «Парт-таймер» (is_part_time, K = 1,0)

alter table public.employee_profiles
  add column if not exists employment_rate numeric(4,2) not null default 1.00
    constraint employee_profiles_employment_rate_check
    check (employment_rate > 0 and employment_rate <= 2);

alter table public.employee_profiles
  add column if not exists is_part_time boolean not null default false;

comment on column public.employee_profiles.employment_rate is 'Коефіцієнт зайнятості при оформленні (1.00 / 0.75 / 0.50 / 0.25); впливає на оклад і особистий план продажів';
comment on column public.employee_profiles.is_part_time is 'Ознака оформлення як парт-таймер: при розрахунку ДЗП завжди діє фіксований коефіцієнт K = 1,0 (без 0,8..1,1)';

alter table public.rating_employee_plan_allocations
  add column if not exists is_part_time boolean;

comment on column public.rating_employee_plan_allocations.is_part_time is 'Помісячне перевизначення статусу парт-таймера (K = 1,0); null = брати з employee_profiles.is_part_time';
