-- Міграція: структурований блок NPS та програми лояльності (public.rating_nps_entries),
-- RLS-політики та стартові мінімальні пороги в app_page_settings

create table public.rating_nps_entries (
  id uuid primary key default gen_random_uuid(),
  snapshot_id uuid not null references public.rating_snapshots(id) on delete cascade,
  employee_id uuid references public.employee_profiles(profile_id) on delete cascade,
  total_checks integer
    constraint rating_nps_total_checks_check check (total_checks is null or total_checks >= 0),
  loyalty_checks integer
    constraint rating_nps_loyalty_checks_check check (loyalty_checks is null or loyalty_checks >= 0),
  promoters_count integer
    constraint rating_nps_promoters_check check (promoters_count is null or promoters_count >= 0),
  passives_count integer
    constraint rating_nps_passives_check check (passives_count is null or passives_count >= 0),
  detractors_count integer
    constraint rating_nps_detractors_check check (detractors_count is null or detractors_count >= 0),
  nps_percent numeric(6,2),
  loyalty_share_percent numeric(6,2)
    constraint rating_nps_loyalty_share_check check (loyalty_share_percent is null or loyalty_share_percent >= 0),
  response_share_percent numeric(6,2)
    constraint rating_nps_response_share_check check (response_share_percent is null or response_share_percent >= 0),
  comment text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_nps_entries is 'Деталізовані дані NPS, чеків, програми лояльності та оцінок (employee_id IS NULL = магазин, UUID = працівник)';

create unique index rating_nps_entries_store_uidx
  on public.rating_nps_entries (snapshot_id)
  where employee_id is null;

create unique index rating_nps_entries_employee_uidx
  on public.rating_nps_entries (snapshot_id, employee_id)
  where employee_id is not null;

create index rating_nps_entries_snapshot_id_idx
  on public.rating_nps_entries (snapshot_id);

create index rating_nps_entries_employee_id_idx
  on public.rating_nps_entries (employee_id);

create index rating_nps_entries_created_by_idx
  on public.rating_nps_entries (created_by);

create index rating_nps_entries_updated_by_idx
  on public.rating_nps_entries (updated_by);

create trigger rating_nps_entries_set_updated_at
  before update on public.rating_nps_entries
  for each row
  execute function public.set_updated_at();

-- RLS для public.rating_nps_entries (читання за 3 режимами видимості, запис тільки admin)
alter table public.rating_nps_entries enable row level security;
revoke all on table public.rating_nps_entries from anon;
grant select, insert, update, delete on table public.rating_nps_entries to authenticated;

create policy "rating_nps_entries_select_authorized"
  on public.rating_nps_entries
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

create policy "rating_nps_entries_insert_admin"
  on public.rating_nps_entries
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_nps_entries_update_admin"
  on public.rating_nps_entries
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_nps_entries_delete_admin"
  on public.rating_nps_entries
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення налаштувань store_ratings: додаємо стартові пороги NPS (90 / 90 / 20) без втрати colleagueVisibility
insert into public.app_page_settings (page_key, settings)
values (
  'store_ratings',
  '{
    "colleagueVisibility": "none",
    "npsThresholds": {
      "minNpsPercent": 90,
      "minLoyaltySharePercent": 90,
      "minResponseSharePercent": 20,
      "responseShareBase": "total_checks"
    }
  }'::jsonb
)
on conflict (page_key) do update
set settings = jsonb_set(
  coalesce(public.app_page_settings.settings, '{}'::jsonb),
  '{npsThresholds}',
  coalesce(
    public.app_page_settings.settings -> 'npsThresholds',
    '{
      "minNpsPercent": 90,
      "minLoyaltySharePercent": 90,
      "minResponseSharePercent": 20,
      "responseShareBase": "total_checks"
    }'::jsonb
  ),
  true
);

-- Прибираємо простий дублюючий рядок «NPS» із rating_metrics (якщо порожній — видаляємо, інакше приховуємо)
delete from public.rating_metrics rm
where lower(trim(rm.name)) = 'nps'
  and not exists (
    select 1 from public.rating_values rv where rv.metric_id = rm.id
  );

update public.rating_metrics
set is_active = false
where lower(trim(name)) = 'nps'
  and is_active = true;
