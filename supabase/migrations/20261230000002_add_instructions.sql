-- Міграція: таблиці підпункту «Інформація» → «Інструкції»
-- (public.instruction_categories, public.instructions) та оновлення private.can_read_stored_file()

create table public.instruction_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint instruction_categories_name_not_empty_check check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.instruction_categories is 'Довідник категорій інструкцій (керований адміністратором)';

create unique index instruction_categories_name_lower_uidx
  on public.instruction_categories (lower(trim(name)));

create index instruction_categories_sort_order_idx
  on public.instruction_categories (sort_order asc, name asc);

create trigger instruction_categories_set_updated_at
  before update on public.instruction_categories
  for each row
  execute function public.set_updated_at();

create table public.instructions (
  id uuid primary key default gen_random_uuid(),
  title text not null
    constraint instructions_title_not_empty_check check (length(trim(title)) > 0),
  category_id uuid references public.instruction_categories(id) on delete set null,
  notes text not null default '',
  file_id uuid not null references public.stored_files(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.instructions is 'Файли інструкцій розділу «Інформація» → «Інструкції» (1 запис = 1 файл)';

create index instructions_category_id_idx
  on public.instructions (category_id);

create index instructions_file_id_idx
  on public.instructions (file_id);

create index instructions_created_by_idx
  on public.instructions (created_by);

create index instructions_updated_by_idx
  on public.instructions (updated_by);

create index instructions_title_lower_idx
  on public.instructions (lower(title));

create trigger instructions_set_updated_at
  before update on public.instructions
  for each row
  execute function public.set_updated_at();

-- RLS для public.instruction_categories
alter table public.instruction_categories enable row level security;
revoke all on table public.instruction_categories from anon;
grant select, insert, update, delete on table public.instruction_categories to authenticated;

create policy "instruction_categories_select_active_users"
  on public.instruction_categories
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "instruction_categories_insert_admin"
  on public.instruction_categories
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "instruction_categories_update_admin"
  on public.instruction_categories
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "instruction_categories_delete_admin"
  on public.instruction_categories
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.instructions
alter table public.instructions enable row level security;
revoke all on table public.instructions from anon;
grant select, insert, update, delete on table public.instructions to authenticated;

create policy "instructions_select_authorized"
  on public.instructions
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "instructions_insert_admin"
  on public.instructions
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "instructions_update_admin"
  on public.instructions
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "instructions_delete_admin"
  on public.instructions
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення доступу до stored_files: заборона читання файлів прихованих інструкцій для не-адмінів
create or replace function private.can_read_stored_file(target_file_id uuid)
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
      and not exists (
        select 1
        from public.warranty_protections wp
        where wp.memo_file_id = target_file_id
          and wp.is_active = false
      )
      and not exists (
        select 1
        from public.ekta_services es
        join public.ekta_service_groups eg on eg.id = es.group_id
        where es.regulation_file_id = target_file_id
          and (es.is_active = false or eg.is_active = false)
      )
      and not exists (
        select 1
        from public.promo_files pf
        join public.promos p on p.id = pf.promo_id
        where pf.file_id = target_file_id
          and p.is_active = false
      )
      and not exists (
        select 1
        from public.instructions ins
        where ins.file_id = target_file_id
          and ins.is_active = false
      )
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;

-- Стартові категорії інструкцій (ідемпотентно)
insert into public.instruction_categories (name, sort_order)
select v.name, v.sort_order
from (
  values
    ('Продажі та каса', 0),
    ('Сервіс і гарантія', 1),
    ('Трейд-ін / Кредит', 2),
    ('Смартфони та налаштування', 3),
    ('Стандарти магазину', 4),
    ('Загальні', 5)
) as v(name, sort_order)
where not exists (select 1 from public.instruction_categories);
