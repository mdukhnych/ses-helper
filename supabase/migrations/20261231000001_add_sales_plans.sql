-- Міграція: структурований модуль «Виконання плану»
-- (гнучкі категорії плану, місячний план магазину, розподіл на працівників за днями і ставкою, факт по зрізах)

-- 1. Довідник категорій плану (за замовчуванням: Основний товар 80%, Аксесуари 12%, Послуги 8%)
create table public.rating_plan_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint rating_plan_categories_name_check
    check (length(trim(name)) > 0),
  default_share_percent numeric(5,2) not null default 0
    constraint rating_plan_categories_share_check
    check (default_share_percent >= 0 and default_share_percent <= 100),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_plan_categories is 'Категорії плану продажів із мережевими частками за замовчуванням (напр. Основний товар, Аксесуари, Послуги)';

create unique index rating_plan_categories_name_lower_uidx
  on public.rating_plan_categories (lower(trim(name)));

create trigger rating_plan_categories_set_updated_at
  before update on public.rating_plan_categories
  for each row
  execute function public.set_updated_at();

alter table public.rating_plan_categories enable row level security;
revoke all on table public.rating_plan_categories from anon;
grant select, insert, update, delete on table public.rating_plan_categories to authenticated;

create policy "rating_plan_categories_select_authorized"
  on public.rating_plan_categories
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "rating_plan_categories_insert_admin"
  on public.rating_plan_categories
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_plan_categories_update_admin"
  on public.rating_plan_categories
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_plan_categories_delete_admin"
  on public.rating_plan_categories
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 2. Місячний план магазину (загальна сума в грн + опціональні індивідуальні частки категорій)
create table public.rating_store_plans (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.store_profiles(profile_id) on delete cascade,
  period_month text not null
    constraint rating_store_plans_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  total_plan_amount numeric(14,2) not null default 0
    constraint rating_store_plans_amount_check
    check (total_plan_amount >= 0),
  category_shares jsonb not null default '{}'::jsonb,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_store_plans is 'Загальний місячний план продажів магазину в грн із опціональним перевизначенням часток категорій';

create unique index rating_store_plans_store_month_uidx
  on public.rating_store_plans (store_id, period_month);

create index rating_store_plans_period_month_idx
  on public.rating_store_plans (period_month);

create index rating_store_plans_created_by_idx
  on public.rating_store_plans (created_by);

create index rating_store_plans_updated_by_idx
  on public.rating_store_plans (updated_by);

create trigger rating_store_plans_set_updated_at
  before update on public.rating_store_plans
  for each row
  execute function public.set_updated_at();

alter table public.rating_store_plans enable row level security;
revoke all on table public.rating_store_plans from anon;
grant select, insert, update, delete on table public.rating_store_plans to authenticated;

create policy "rating_store_plans_select_authorized"
  on public.rating_store_plans
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
    or (
      (select private.is_active_user())
      and (
        store_id = (select private.current_user_store_id())
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
  );

create policy "rating_store_plans_insert_admin"
  on public.rating_store_plans
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_store_plans_update_admin"
  on public.rating_store_plans
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_store_plans_delete_admin"
  on public.rating_store_plans
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 3. Розподіл місячного плану магазину між працівниками (зайнятість + робочі дні)
create table public.rating_employee_plan_allocations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.store_profiles(profile_id) on delete cascade,
  period_month text not null
    constraint rating_emp_alloc_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  employee_id uuid not null references public.employee_profiles(profile_id) on delete cascade,
  employment_rate numeric(4,2) not null default 1.00
    constraint rating_emp_alloc_rate_check
    check (employment_rate >= 0 and employment_rate <= 2),
  working_days numeric(5,1) not null default 0
    constraint rating_emp_alloc_days_check
    check (working_days >= 0 and working_days <= 31),
  manual_plan_amount numeric(14,2)
    constraint rating_emp_alloc_manual_check
    check (manual_plan_amount is null or manual_plan_amount >= 0),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_employee_plan_allocations is 'Параметри розподілу місячного плану між працівниками магазину (ставка зайнятості та робочі дні)';

create unique index rating_emp_alloc_store_month_emp_uidx
  on public.rating_employee_plan_allocations (store_id, period_month, employee_id);

create index rating_emp_alloc_employee_id_idx
  on public.rating_employee_plan_allocations (employee_id);

create index rating_emp_alloc_created_by_idx
  on public.rating_employee_plan_allocations (created_by);

create index rating_emp_alloc_updated_by_idx
  on public.rating_employee_plan_allocations (updated_by);

create trigger rating_emp_alloc_set_updated_at
  before update on public.rating_employee_plan_allocations
  for each row
  execute function public.set_updated_at();

alter table public.rating_employee_plan_allocations enable row level security;
revoke all on table public.rating_employee_plan_allocations from anon;
grant select, insert, update, delete on table public.rating_employee_plan_allocations to authenticated;

create policy "rating_emp_alloc_select_authorized"
  on public.rating_employee_plan_allocations
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          (select private.get_store_ratings_visibility()) = 'store'
          and store_id = (select private.current_user_store_id())
        )
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
  );

create policy "rating_emp_alloc_insert_authorized"
  on public.rating_employee_plan_allocations
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_emp_alloc_update_authorized"
  on public.rating_employee_plan_allocations
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_emp_alloc_delete_authorized"
  on public.rating_employee_plan_allocations
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

-- 4. Фактичні продажі по категоріях у зрізі (employee_id IS NULL = магазин, UUID = працівник)
create table public.rating_plan_actuals (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.rating_snapshots(id) on delete cascade,
  employee_id uuid references public.employee_profiles(profile_id) on delete cascade,
  category_id uuid not null references public.rating_plan_categories(id) on delete cascade,
  actual_amount numeric(14,2) not null default 0
    constraint rating_plan_actuals_amount_check
    check (actual_amount >= 0),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_plan_actuals is 'Фактичні продажі в грн по категоріях плану в межах зрізу (employee_id IS NULL = офіційний факт магазину, UUID = факт працівника)';

create unique index rating_plan_actuals_store_uidx
  on public.rating_plan_actuals (snapshot_id, category_id)
  where employee_id is null;

create unique index rating_plan_actuals_emp_uidx
  on public.rating_plan_actuals (snapshot_id, employee_id, category_id)
  where employee_id is not null;

create index rating_plan_actuals_snapshot_id_idx
  on public.rating_plan_actuals (snapshot_id);

create index rating_plan_actuals_employee_id_idx
  on public.rating_plan_actuals (employee_id);

create index rating_plan_actuals_category_id_idx
  on public.rating_plan_actuals (category_id);

create index rating_plan_actuals_created_by_idx
  on public.rating_plan_actuals (created_by);

create index rating_plan_actuals_updated_by_idx
  on public.rating_plan_actuals (updated_by);

create trigger rating_plan_actuals_set_updated_at
  before update on public.rating_plan_actuals
  for each row
  execute function public.set_updated_at();

alter table public.rating_plan_actuals enable row level security;
revoke all on table public.rating_plan_actuals from anon;
grant select, insert, update, delete on table public.rating_plan_actuals to authenticated;

create policy "rating_plan_actuals_select_authorized"
  on public.rating_plan_actuals
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          employee_id is null
          and private.get_rating_snapshot_store_id(snapshot_id) = (select private.current_user_store_id())
        )
        or (
          (select private.get_store_ratings_visibility()) = 'store'
          and private.get_rating_snapshot_store_id(snapshot_id) = (select private.current_user_store_id())
        )
        or (select private.get_store_ratings_visibility()) = 'network'
      )
    )
  );

create policy "rating_plan_actuals_insert_authorized"
  on public.rating_plan_actuals
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_plan_actuals_update_authorized"
  on public.rating_plan_actuals
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_plan_actuals_delete_authorized"
  on public.rating_plan_actuals
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

-- 5. Стартові категорії плану (ідемпотентно)
insert into public.rating_plan_categories (name, default_share_percent, sort_order, is_active)
select v.name, v.share, v.sort_order, true
from (
  values
    ('Основний товар', 80.00, 0),
    ('Аксесуари', 12.00, 1),
    ('Послуги', 8.00, 2)
) as v(name, share, sort_order)
where not exists (select 1 from public.rating_plan_categories);

-- 6. Прибираємо простий дублюючий рядок «Виконання плану продажів» із rating_metrics
delete from public.rating_metrics rm
where lower(trim(rm.name)) = 'виконання плану продажів'
  and not exists (
    select 1 from public.rating_values rv where rv.metric_id = rm.id
  );

update public.rating_metrics
set is_active = false
where lower(trim(name)) = 'виконання плану продажів'
  and is_active = true;
