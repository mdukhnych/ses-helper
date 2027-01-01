-- Міграція: гнучкі мережеві додаткові мотивації (динамічні таблиці з Excel-імпортом та ручним веденням)
-- Видимість (Варіант 1):
--   - admin: повна мережа (усі таблиці, усі магазини та працівники)
--   - store: власний магазин + усі свої працівники (+ знеособлений орієнтир ТОП-N із дошки)
--   - employee: лише власні рядки + рядок свого магазину (+ знеособлений орієнтир ТОП-N із дошки)

-- 1. Дошки (окремі таблиці / аркуші мотиваційних програм у межах зрізу)
create table public.rating_motivation_boards (
  id uuid primary key default gen_random_uuid(),
  period_month text not null
    constraint rating_motivation_boards_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  snapshot_date date not null,
  label text not null default '',
  is_monthly_summary boolean not null default false,
  program_name text not null
    constraint rating_motivation_boards_program_name_check
    check (length(trim(program_name)) > 0),
  title text not null
    constraint rating_motivation_boards_title_check
    check (length(trim(title)) > 0),
  audience text not null default 'employee'
    constraint rating_motivation_boards_audience_check
    check (audience in ('employee', 'store')),
  columns jsonb not null default '[]'::jsonb
    constraint rating_motivation_boards_columns_check
    check (jsonb_typeof(columns) = 'array'),
  prize_places_count integer
    constraint rating_motivation_boards_prize_places_check
    check (prize_places_count is null or prize_places_count >= 0),
  prize_cutoff_value text not null default '',
  prize_cutoff_numeric numeric(16,4),
  prize_reward_summary text not null default '',
  total_participants integer not null default 0
    constraint rating_motivation_boards_total_participants_check
    check (total_participants >= 0),
  source_file_name text not null default '',
  notes text not null default '',
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_motivation_boards is 'Дошки (таблиці) додаткових мережевих мотивацій із динамічним набором колонок та знеособленим порогом призової зони ТОП-N';

create unique index rating_motivation_boards_slice_title_uidx
  on public.rating_motivation_boards (
    period_month,
    snapshot_date,
    lower(trim(program_name)),
    lower(trim(title)),
    audience
  );

create index rating_motivation_boards_period_date_idx
  on public.rating_motivation_boards (period_month, snapshot_date, sort_order);

create index rating_motivation_boards_created_by_idx
  on public.rating_motivation_boards (created_by);

create index rating_motivation_boards_updated_by_idx
  on public.rating_motivation_boards (updated_by);

create trigger rating_motivation_boards_set_updated_at
  before update on public.rating_motivation_boards
  for each row
  execute function public.set_updated_at();

alter table public.rating_motivation_boards enable row level security;
revoke all on table public.rating_motivation_boards from anon;
grant select, insert, update, delete on table public.rating_motivation_boards to authenticated;

create policy "rating_motivation_boards_select_active"
  on public.rating_motivation_boards
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "rating_motivation_boards_insert_admin"
  on public.rating_motivation_boards
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_motivation_boards_update_admin"
  on public.rating_motivation_boards
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_motivation_boards_delete_admin"
  on public.rating_motivation_boards
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 2. Рядки учасників у дошці мотивації (працівники або магазини)
create table public.rating_motivation_entries (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.rating_motivation_boards(id) on delete cascade,
  rank_position integer
    constraint rating_motivation_entries_rank_check
    check (rank_position is null or rank_position >= 1),
  rank_label text not null default '',
  store_name text not null default '',
  canonical_store_key text not null default '',
  store_id uuid references public.store_profiles(profile_id) on delete set null,
  employee_name text not null default '',
  employee_id uuid references public.employee_profiles(profile_id) on delete set null,
  primary_value text not null default '',
  primary_numeric numeric(16,4),
  cells jsonb not null default '{}'::jsonb
    constraint rating_motivation_entries_cells_check
    check (jsonb_typeof(cells) = 'object'),
  reward_text text not null default '',
  is_winner boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_motivation_entries is 'Учасники (працівники або магазини) дошки додаткової мотивації з довільними метриками в cells jsonb';

create index rating_motivation_entries_board_sort_idx
  on public.rating_motivation_entries (board_id, sort_order);

create index rating_motivation_entries_store_id_idx
  on public.rating_motivation_entries (store_id);

create index rating_motivation_entries_employee_id_idx
  on public.rating_motivation_entries (employee_id);

create trigger rating_motivation_entries_set_updated_at
  before update on public.rating_motivation_entries
  for each row
  execute function public.set_updated_at();

alter table public.rating_motivation_entries enable row level security;
revoke all on table public.rating_motivation_entries from anon;
grant select, insert, update, delete on table public.rating_motivation_entries to authenticated;

create policy "rating_motivation_entries_select_authorized"
  on public.rating_motivation_entries
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (
          employee_id is not null
          and private.get_employee_store_id(employee_id) = (select auth.uid())
        )
      )
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          employee_id is null
          and store_id = (select private.current_user_store_id())
        )
      )
    )
  );

create policy "rating_motivation_entries_insert_admin"
  on public.rating_motivation_entries
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_motivation_entries_update_admin"
  on public.rating_motivation_entries
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_motivation_entries_delete_admin"
  on public.rating_motivation_entries
  for delete
  to authenticated
  using ((select private.is_active_admin()));
