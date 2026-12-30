-- Міграція: загальна таблиця акцій із підтримкою кількох аркушів
-- (public.promo_table_sheets, public.promo_table_rows)

create table public.promo_table_sheets (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint promo_table_sheets_name_not_empty_check check (length(trim(name)) > 0),
  columns jsonb not null default '[]'::jsonb
    constraint promo_table_sheets_columns_array_check check (jsonb_typeof(columns) = 'array'),
  row_count integer not null default 0
    constraint promo_table_sheets_row_count_check check (row_count >= 0),
  source_file_id uuid references public.stored_files(id) on delete set null,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.promo_table_sheets is 'Аркуші загальної таблиці акцій (імпортуються зі скріншотів через AI Vision або з Excel/CSV)';

create index promo_table_sheets_sort_order_idx
  on public.promo_table_sheets (sort_order asc, created_at asc);

create index promo_table_sheets_source_file_id_idx
  on public.promo_table_sheets (source_file_id);

create index promo_table_sheets_created_by_idx
  on public.promo_table_sheets (created_by);

create index promo_table_sheets_updated_by_idx
  on public.promo_table_sheets (updated_by);

create trigger promo_table_sheets_set_updated_at
  before update on public.promo_table_sheets
  for each row
  execute function public.set_updated_at();

create table public.promo_table_rows (
  id uuid primary key default gen_random_uuid(),
  sheet_id uuid not null references public.promo_table_sheets(id) on delete cascade,
  row_index integer not null
    constraint promo_table_rows_index_check check (row_index >= 0),
  cells jsonb not null default '[]'::jsonb
    constraint promo_table_rows_cells_array_check check (jsonb_typeof(cells) = 'array'),
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.promo_table_rows is 'Рядки аркушів загальної таблиці акцій (значення комірок згідно з promo_table_sheets.columns)';

create index promo_table_rows_sheet_order_idx
  on public.promo_table_rows (sheet_id, row_index asc);

create trigger promo_table_rows_set_updated_at
  before update on public.promo_table_rows
  for each row
  execute function public.set_updated_at();

-- RLS для public.promo_table_sheets
alter table public.promo_table_sheets enable row level security;
revoke all on table public.promo_table_sheets from anon;
grant select, insert, update, delete on table public.promo_table_sheets to authenticated;

create policy "promo_table_sheets_select_active_users"
  on public.promo_table_sheets
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "promo_table_sheets_insert_admin"
  on public.promo_table_sheets
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "promo_table_sheets_update_admin"
  on public.promo_table_sheets
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "promo_table_sheets_delete_admin"
  on public.promo_table_sheets
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.promo_table_rows
alter table public.promo_table_rows enable row level security;
revoke all on table public.promo_table_rows from anon;
grant select, insert, update, delete on table public.promo_table_rows to authenticated;

create policy "promo_table_rows_select_active_users"
  on public.promo_table_rows
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "promo_table_rows_insert_admin"
  on public.promo_table_rows
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "promo_table_rows_update_admin"
  on public.promo_table_rows
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "promo_table_rows_delete_admin"
  on public.promo_table_rows
  for delete
  to authenticated
  using ((select private.is_active_admin()));
