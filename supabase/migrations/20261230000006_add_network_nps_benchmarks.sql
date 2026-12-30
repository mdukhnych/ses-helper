-- Міграція: зведена таблиця NPS та програми лояльності по всій мережі (29 магазинів + регіони + Protoria)
-- та оновлення формули «Доля відгуків» за замовчуванням на чеки з ПЛ (loyalty_checks)

create table public.rating_network_nps_entries (
  id uuid primary key default gen_random_uuid(),
  period_month text not null
    constraint rating_network_nps_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  snapshot_date date not null,
  label text not null default '',
  is_monthly_summary boolean not null default false,
  row_kind text not null default 'store'
    constraint rating_network_nps_row_kind_check
    check (row_kind in ('store', 'region', 'network')),
  canonical_key text not null
    constraint rating_network_nps_canonical_key_check
    check (length(trim(canonical_key)) > 0),
  store_name text not null
    constraint rating_network_nps_store_name_check
    check (length(trim(store_name)) > 0),
  region_name text not null default '',
  store_id uuid references public.store_profiles(profile_id) on delete set null,
  total_checks integer
    constraint rating_network_nps_total_checks_check
    check (total_checks is null or total_checks >= 0),
  loyalty_checks integer
    constraint rating_network_nps_loyalty_checks_check
    check (loyalty_checks is null or loyalty_checks >= 0),
  promoters_count integer
    constraint rating_network_nps_promoters_check
    check (promoters_count is null or promoters_count >= 0),
  passives_count integer
    constraint rating_network_nps_passives_check
    check (passives_count is null or passives_count >= 0),
  detractors_count integer
    constraint rating_network_nps_detractors_check
    check (detractors_count is null or detractors_count >= 0),
  nps_percent numeric(6,2),
  loyalty_share_percent numeric(6,2)
    constraint rating_network_nps_loyalty_share_check
    check (loyalty_share_percent is null or loyalty_share_percent >= 0),
  response_share_percent numeric(6,2)
    constraint rating_network_nps_response_share_check
    check (response_share_percent is null or response_share_percent >= 0),
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_network_nps_entries is 'Імпортовані мережеві зрізи NPS та програми лояльності по всіх магазинах мережі, регіонах і Protoria';

create unique index rating_network_nps_entries_period_date_key_uidx
  on public.rating_network_nps_entries (period_month, snapshot_date, canonical_key);

create index rating_network_nps_entries_store_id_idx
  on public.rating_network_nps_entries (store_id);

create index rating_network_nps_entries_created_by_idx
  on public.rating_network_nps_entries (created_by);

create index rating_network_nps_entries_updated_by_idx
  on public.rating_network_nps_entries (updated_by);

create trigger rating_network_nps_entries_set_updated_at
  before update on public.rating_network_nps_entries
  for each row
  execute function public.set_updated_at();

alter table public.rating_network_nps_entries enable row level security;
revoke all on table public.rating_network_nps_entries from anon;
grant select, insert, update, delete on table public.rating_network_nps_entries to authenticated;

create policy "rating_network_nps_entries_select_authorized"
  on public.rating_network_nps_entries
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (
        (select private.is_active_store())
        or (select private.is_active_user())
      )
      and (select private.get_store_ratings_visibility()) = 'network'
    )
  );

create policy "rating_network_nps_entries_insert_admin"
  on public.rating_network_nps_entries
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_network_nps_entries_update_admin"
  on public.rating_network_nps_entries
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_network_nps_entries_delete_admin"
  on public.rating_network_nps_entries
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлюємо базу розрахунку «Доля відгуків» за замовчуванням на loyalty_checks (=B/F у звіті НПС)
update public.app_page_settings
set settings = jsonb_set(
  coalesce(settings, '{}'::jsonb),
  '{npsThresholds,responseShareBase}',
  '"loyalty_checks"'::jsonb,
  true
)
where page_key = 'store_ratings'
  and coalesce(settings -> 'npsThresholds' ->> 'responseShareBase', 'total_checks') = 'total_checks';
