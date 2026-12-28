-- Міграція: підтримка типу ціни 'price_list' у public.warranty_protections
-- та таблиці динамічних прайс-листів із Excel (public.warranty_price_lists, public.warranty_price_list_rows)

alter table public.warranty_protections
  add column pricing_type text not null default 'percent'
    constraint warranty_protections_pricing_type_check check (pricing_type in ('percent', 'price_list'));

alter table public.warranty_protections
  drop constraint if exists warranty_protections_percent_check;

alter table public.warranty_protections
  alter column percent drop not null;

alter table public.warranty_protections
  add constraint warranty_protections_pricing_consistency_check check (
    (pricing_type = 'percent' and percent is not null and percent > 0 and percent <= 100)
    or (pricing_type = 'price_list' and percent is null)
  );

create table public.warranty_price_lists (
  warranty_id uuid primary key references public.warranty_protections(id) on delete cascade,
  source_file_name text not null default '',
  sheet_name text not null default '',
  columns jsonb not null default '[]'::jsonb
    constraint warranty_price_lists_columns_array_check check (jsonb_typeof(columns) = 'array'),
  row_count integer not null default 0
    constraint warranty_price_lists_row_count_check check (row_count >= 0),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.warranty_price_lists is 'Метадані та структура колонок прайс-листа по моделях (завантажується з Excel) для послуг гарантійного захисту';

create index warranty_price_lists_updated_by_idx
  on public.warranty_price_lists (updated_by);

create trigger warranty_price_lists_set_updated_at
  before update on public.warranty_price_lists
  for each row
  execute function public.set_updated_at();

create table public.warranty_price_list_rows (
  id uuid primary key default gen_random_uuid(),
  warranty_id uuid not null references public.warranty_protections(id) on delete cascade,
  row_index integer not null
    constraint warranty_price_list_rows_index_check check (row_index >= 0),
  cells jsonb not null default '[]'::jsonb
    constraint warranty_price_list_rows_cells_array_check check (jsonb_typeof(cells) = 'array'),
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.warranty_price_list_rows is 'Рядки динамічного прайс-листа по моделях (масив значень комірок згідно з warranty_price_lists.columns)';

create index warranty_price_list_rows_warranty_order_idx
  on public.warranty_price_list_rows (warranty_id, row_index asc);

create trigger warranty_price_list_rows_set_updated_at
  before update on public.warranty_price_list_rows
  for each row
  execute function public.set_updated_at();

create or replace function private.can_read_warranty(target_warranty_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select private.is_active_admin())
    or (
      (select private.is_active_user())
      and exists (
        select 1
        from public.warranty_protections wp
        where wp.id = target_warranty_id
          and wp.is_active = true
      )
    );
$$;

revoke all on function private.can_read_warranty(uuid) from public, anon;
grant execute on function private.can_read_warranty(uuid) to authenticated;

alter table public.warranty_price_lists enable row level security;
revoke all on table public.warranty_price_lists from anon;
grant select, insert, update, delete on table public.warranty_price_lists to authenticated;

create policy "warranty_price_lists_select_authorized"
  on public.warranty_price_lists
  for select
  to authenticated
  using ((select private.can_read_warranty(warranty_id)));

create policy "warranty_price_lists_insert_admin"
  on public.warranty_price_lists
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "warranty_price_lists_update_admin"
  on public.warranty_price_lists
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "warranty_price_lists_delete_admin"
  on public.warranty_price_lists
  for delete
  to authenticated
  using ((select private.is_active_admin()));

alter table public.warranty_price_list_rows enable row level security;
revoke all on table public.warranty_price_list_rows from anon;
grant select, insert, update, delete on table public.warranty_price_list_rows to authenticated;

create policy "warranty_price_list_rows_select_authorized"
  on public.warranty_price_list_rows
  for select
  to authenticated
  using ((select private.can_read_warranty(warranty_id)));

create policy "warranty_price_list_rows_insert_admin"
  on public.warranty_price_list_rows
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "warranty_price_list_rows_update_admin"
  on public.warranty_price_list_rows
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "warranty_price_list_rows_delete_admin"
  on public.warranty_price_list_rows
  for delete
  to authenticated
  using ((select private.is_active_admin()));
