-- Міграція: таблиці розділу «Інформація» → «Акції та промо»
-- (public.promo_categories, public.promos, public.promo_files),
-- розширення MIME-типів бакета knowledge-files (Excel/CSV) та оновлення private.can_read_stored_file()

create table public.promo_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint promo_categories_name_not_empty_check check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.promo_categories is 'Довідник категорій акцій та промо-пропозицій (керований адміністратором)';

create unique index promo_categories_name_lower_uidx
  on public.promo_categories (lower(trim(name)));

create index promo_categories_sort_order_idx
  on public.promo_categories (sort_order asc, name asc);

create trigger promo_categories_set_updated_at
  before update on public.promo_categories
  for each row
  execute function public.set_updated_at();

create table public.promos (
  id uuid primary key default gen_random_uuid(),
  title text not null
    constraint promos_title_not_empty_check check (length(trim(title)) > 0),
  category_id uuid references public.promo_categories(id) on delete set null,
  starts_at date,
  ends_at date,
  description text not null default '',
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promos_date_range_check check (
    starts_at is null or ends_at is null or ends_at >= starts_at
  )
);

comment on table public.promos is 'Акції та промо-пропозиції розділу «Інформація» → «Акції та промо»';

create index promos_category_id_idx
  on public.promos (category_id);

create index promos_dates_idx
  on public.promos (starts_at, ends_at);

create index promos_created_by_idx
  on public.promos (created_by);

create index promos_updated_by_idx
  on public.promos (updated_by);

create trigger promos_set_updated_at
  before update on public.promos
  for each row
  execute function public.set_updated_at();

create table public.promo_files (
  id uuid primary key default gen_random_uuid(),
  promo_id uuid not null references public.promos(id) on delete cascade,
  file_id uuid not null references public.stored_files(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

comment on table public.promo_files is 'Зв''язок акцій із прикріпленими файлами (PDF, зображення/скріншоти, Word, Excel/CSV)';

create unique index promo_files_promo_file_uidx
  on public.promo_files (promo_id, file_id);

create index promo_files_promo_sort_idx
  on public.promo_files (promo_id, sort_order asc, created_at asc);

create index promo_files_file_id_idx
  on public.promo_files (file_id);

-- RLS для public.promo_categories
alter table public.promo_categories enable row level security;
revoke all on table public.promo_categories from anon;
grant select, insert, update, delete on table public.promo_categories to authenticated;

create policy "promo_categories_select_active_users"
  on public.promo_categories
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "promo_categories_insert_admin"
  on public.promo_categories
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "promo_categories_update_admin"
  on public.promo_categories
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "promo_categories_delete_admin"
  on public.promo_categories
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.promos
alter table public.promos enable row level security;
revoke all on table public.promos from anon;
grant select, insert, update, delete on table public.promos to authenticated;

create policy "promos_select_authorized"
  on public.promos
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "promos_insert_admin"
  on public.promos
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "promos_update_admin"
  on public.promos
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "promos_delete_admin"
  on public.promos
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.promo_files
alter table public.promo_files enable row level security;
revoke all on table public.promo_files from anon;
grant select, insert, update, delete on table public.promo_files to authenticated;

create policy "promo_files_select_authorized"
  on public.promo_files
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_user())
      and exists (
        select 1
        from public.promos p
        where p.id = promo_id
          and p.is_active = true
      )
    )
  );

create policy "promo_files_insert_admin"
  on public.promo_files
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "promo_files_update_admin"
  on public.promo_files
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "promo_files_delete_admin"
  on public.promo_files
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення доступу до stored_files: заборона читання файлів прихованих акцій для не-адмінів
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
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;

-- Розширення дозволених MIME-типів у приватному бакеті knowledge-files (додано Excel і CSV)
update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv'
]
where id = 'knowledge-files';

-- Стартові категорії акцій (ідемпотентно)
insert into public.promo_categories (name, sort_order)
select v.name, v.sort_order
from (
  values
    ('Смартфони', 0),
    ('ТВ та аудіо', 1),
    ('Побутова техніка', 2),
    ('Аксесуари', 3),
    ('Трейд-ін / Кредит', 4),
    ('Загальні', 5)
) as v(name, sort_order)
where not exists (select 1 from public.promo_categories);
