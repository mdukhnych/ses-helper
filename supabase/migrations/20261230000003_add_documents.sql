-- Міграція: таблиці підпункту «Інформація» → «Документи та бланки»
-- (public.document_categories, public.documents) та оновлення private.can_read_stored_file()

create table public.document_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint document_categories_name_not_empty_check check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.document_categories is 'Довідник категорій документів і бланків (керований адміністратором)';

create unique index document_categories_name_lower_uidx
  on public.document_categories (lower(trim(name)));

create index document_categories_sort_order_idx
  on public.document_categories (sort_order asc, name asc);

create trigger document_categories_set_updated_at
  before update on public.document_categories
  for each row
  execute function public.set_updated_at();

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null
    constraint documents_title_not_empty_check check (length(trim(title)) > 0),
  category_id uuid references public.document_categories(id) on delete set null,
  notes text not null default '',
  file_id uuid not null references public.stored_files(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.documents is 'Файли документів і бланків розділу «Інформація» → «Документи та бланки» (1 запис = 1 файл)';

create index documents_category_id_idx
  on public.documents (category_id);

create index documents_file_id_idx
  on public.documents (file_id);

create index documents_created_by_idx
  on public.documents (created_by);

create index documents_updated_by_idx
  on public.documents (updated_by);

create index documents_title_lower_idx
  on public.documents (lower(title));

create trigger documents_set_updated_at
  before update on public.documents
  for each row
  execute function public.set_updated_at();

-- RLS для public.document_categories
alter table public.document_categories enable row level security;
revoke all on table public.document_categories from anon;
grant select, insert, update, delete on table public.document_categories to authenticated;

create policy "document_categories_select_active_users"
  on public.document_categories
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "document_categories_insert_admin"
  on public.document_categories
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "document_categories_update_admin"
  on public.document_categories
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "document_categories_delete_admin"
  on public.document_categories
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.documents
alter table public.documents enable row level security;
revoke all on table public.documents from anon;
grant select, insert, update, delete on table public.documents to authenticated;

create policy "documents_select_authorized"
  on public.documents
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "documents_insert_admin"
  on public.documents
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "documents_update_admin"
  on public.documents
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "documents_delete_admin"
  on public.documents
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення доступу до stored_files: заборона читання файлів прихованих документів для не-адмінів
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
      and not exists (
        select 1
        from public.documents doc
        where doc.file_id = target_file_id
          and doc.is_active = false
      )
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;

-- Стартові тестові категорії документів і бланків (ідемпотентно)
insert into public.document_categories (name, sort_order)
select v.name, v.sort_order
from (
  values
    ('Заяви та бланки', 0),
    ('Трейд-ін / Викуп', 1),
    ('Гарантія та повернення', 2),
    ('Каса та чеки', 3),
    ('Кредит / Оплата частинами', 4),
    ('Загальні', 5)
) as v(name, sort_order)
where not exists (select 1 from public.document_categories);
