-- Міграція: таблиці підпункту «Інформація» → «Рейтинги магазину»
-- (rating_metrics, rating_snapshots, rating_values, rating_motivations),
-- приватні RLS-хелпери та налаштування видимості в app_page_settings

-- 1. Довідник гнучких показників (керований адміністратором)
create table public.rating_metrics (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint rating_metrics_name_not_empty_check check (length(trim(name)) > 0),
  unit text not null default '%'
    constraint rating_metrics_unit_length_check check (length(trim(unit)) <= 20),
  scope text not null default 'both'
    constraint rating_metrics_scope_check check (scope in ('store', 'employee', 'both')),
  has_target boolean not null default true,
  higher_is_better boolean not null default true,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_metrics is 'Довідник KPI-показників для розділу «Рейтинги магазину»';

create unique index rating_metrics_name_lower_uidx
  on public.rating_metrics (lower(trim(name)));

create index rating_metrics_sort_order_idx
  on public.rating_metrics (sort_order asc, name asc);

create trigger rating_metrics_set_updated_at
  before update on public.rating_metrics
  for each row
  execute function public.set_updated_at();

-- 2. Зрізи показників (щотижневі / довільні дати + підсумок місяця)
create table public.rating_snapshots (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.store_profiles(profile_id) on delete cascade,
  period_month text not null
    constraint rating_snapshots_period_month_check check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  snapshot_date date not null,
  label text not null
    constraint rating_snapshots_label_not_empty_check check (length(trim(label)) > 0),
  is_monthly_summary boolean not null default false,
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_snapshots is 'Зрізи показників магазину за місяць (тижневі дати та підсумок місяця)';

create index rating_snapshots_store_period_idx
  on public.rating_snapshots (store_id, period_month desc, snapshot_date desc);

create index rating_snapshots_period_month_idx
  on public.rating_snapshots (period_month desc, snapshot_date desc);

create index rating_snapshots_created_by_idx
  on public.rating_snapshots (created_by);

create index rating_snapshots_updated_by_idx
  on public.rating_snapshots (updated_by);

create unique index rating_snapshots_one_summary_per_month_uidx
  on public.rating_snapshots (store_id, period_month)
  where is_monthly_summary = true;

create trigger rating_snapshots_set_updated_at
  before update on public.rating_snapshots
  for each row
  execute function public.set_updated_at();

-- 3. Значення показників у зрізі (employee_id IS NULL = магазин, UUID = працівник)
create table public.rating_values (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.rating_snapshots(id) on delete cascade,
  metric_id uuid not null references public.rating_metrics(id) on delete cascade,
  employee_id uuid references public.employee_profiles(profile_id) on delete cascade,
  actual_value numeric(14,2) not null,
  target_value numeric(14,2),
  comment text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_values is 'Фактичні та планові значення KPI-показників по магазину й працівниках';

create unique index rating_values_store_metric_uidx
  on public.rating_values (snapshot_id, metric_id)
  where employee_id is null;

create unique index rating_values_employee_metric_uidx
  on public.rating_values (snapshot_id, metric_id, employee_id)
  where employee_id is not null;

create index rating_values_snapshot_id_idx
  on public.rating_values (snapshot_id);

create index rating_values_metric_id_idx
  on public.rating_values (metric_id);

create index rating_values_employee_id_idx
  on public.rating_values (employee_id);

create index rating_values_created_by_idx
  on public.rating_values (created_by);

create index rating_values_updated_by_idx
  on public.rating_values (updated_by);

create trigger rating_values_set_updated_at
  before update on public.rating_values
  for each row
  execute function public.set_updated_at();

-- 4. Результати мотивацій у зрізі (employee_id IS NULL = магазин, UUID = особистий результат працівника)
create table public.rating_motivations (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.rating_snapshots(id) on delete cascade,
  employee_id uuid references public.employee_profiles(profile_id) on delete cascade,
  title text not null
    constraint rating_motivations_title_not_empty_check check (length(trim(title)) > 0),
  progress_text text not null default '',
  reward_text text not null default '',
  status text not null default 'in_progress'
    constraint rating_motivations_status_check check (status in ('achieved', 'in_progress', 'not_achieved')),
  comment text not null default '',
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_motivations is 'Результати мотивацій (що наразі заробив працівник або магазин у зрізі)';

create index rating_motivations_snapshot_order_idx
  on public.rating_motivations (snapshot_id, sort_order asc, created_at asc);

create index rating_motivations_employee_id_idx
  on public.rating_motivations (employee_id);

create index rating_motivations_created_by_idx
  on public.rating_motivations (created_by);

create index rating_motivations_updated_by_idx
  on public.rating_motivations (updated_by);

create trigger rating_motivations_set_updated_at
  before update on public.rating_motivations
  for each row
  execute function public.set_updated_at();

-- 5. Приватні RLS-хелпери (неекспонована схема private)
create or replace function private.get_store_ratings_visibility()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (
      select s.settings ->> 'colleagueVisibility'
      from public.app_page_settings s
      where s.page_key = 'store_ratings'
    ) in ('store', 'network')
    then (
      select s.settings ->> 'colleagueVisibility'
      from public.app_page_settings s
      where s.page_key = 'store_ratings'
    )
    else 'none'
  end;
$$;

revoke all on function private.get_store_ratings_visibility() from public, anon;
grant execute on function private.get_store_ratings_visibility() to authenticated;

create or replace function private.get_rating_snapshot_store_id(target_snapshot_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select rs.store_id
  from public.rating_snapshots rs
  where rs.id = target_snapshot_id;
$$;

revoke all on function private.get_rating_snapshot_store_id(uuid) from public, anon;
grant execute on function private.get_rating_snapshot_store_id(uuid) to authenticated;

-- 6. RLS для public.rating_metrics
alter table public.rating_metrics enable row level security;
revoke all on table public.rating_metrics from anon;
grant select, insert, update, delete on table public.rating_metrics to authenticated;

create policy "rating_metrics_select_authorized"
  on public.rating_metrics
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "rating_metrics_insert_admin"
  on public.rating_metrics
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_metrics_update_admin"
  on public.rating_metrics
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_metrics_delete_admin"
  on public.rating_metrics
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 7. RLS для public.rating_snapshots
alter table public.rating_snapshots enable row level security;
revoke all on table public.rating_snapshots from anon;
grant select, insert, update, delete on table public.rating_snapshots to authenticated;

create policy "rating_snapshots_select_authorized"
  on public.rating_snapshots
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

create policy "rating_snapshots_insert_admin"
  on public.rating_snapshots
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_snapshots_update_admin"
  on public.rating_snapshots
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_snapshots_delete_admin"
  on public.rating_snapshots
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 8. RLS для public.rating_values
alter table public.rating_values enable row level security;
revoke all on table public.rating_values from anon;
grant select, insert, update, delete on table public.rating_values to authenticated;

create policy "rating_values_select_authorized"
  on public.rating_values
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

create policy "rating_values_insert_admin"
  on public.rating_values
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_values_update_admin"
  on public.rating_values
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_values_delete_admin"
  on public.rating_values
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 9. RLS для public.rating_motivations (особисті бонуси приватні: лише admin, свій store та сам працівник)
alter table public.rating_motivations enable row level security;
revoke all on table public.rating_motivations from anon;
grant select, insert, update, delete on table public.rating_motivations to authenticated;

create policy "rating_motivations_select_authorized"
  on public.rating_motivations
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          employee_id is null
          and private.get_rating_snapshot_store_id(snapshot_id) = (select private.current_user_store_id())
        )
      )
    )
  );

create policy "rating_motivations_insert_admin"
  on public.rating_motivations
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_motivations_update_admin"
  on public.rating_motivations
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_motivations_delete_admin"
  on public.rating_motivations
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 10. Стартові налаштування видимості (вимкнено за замовчуванням)
insert into public.app_page_settings (page_key, settings)
values ('store_ratings', '{"colleagueVisibility": "none"}'::jsonb)
on conflict (page_key) do nothing;

-- 11. Стартові KPI-показники (ідемпотентно)
insert into public.rating_metrics (name, unit, scope, has_target, higher_is_better, sort_order, is_active)
select v.name, v.unit, v.scope, v.has_target, v.higher_is_better, v.sort_order, true
from (
  values
    ('NPS', '%', 'both', true, true, 0),
    ('Виконання плану продажів', '%', 'both', true, true, 1),
    ('Частка сервісів SES', '%', 'both', true, true, 2),
    ('Середній чек', 'грн', 'both', false, true, 3),
    ('Місце в рейтингу мережі', 'місце', 'store', false, false, 4)
) as v(name, unit, scope, has_target, higher_is_better, sort_order)
where not exists (select 1 from public.rating_metrics);
