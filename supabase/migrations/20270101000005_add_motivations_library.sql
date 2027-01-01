-- Міграція: таблиця підпункту «Інформація» → «Мотивації»
-- (public.motivations) та оновлення private.can_read_stored_file()

create table public.motivations (
  id uuid primary key default gen_random_uuid(),
  title text not null
    constraint motivations_title_not_empty_check check (length(trim(title)) > 0),
  notes text not null default '',
  file_id uuid not null references public.stored_files(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.motivations is 'Файли діючих мотивацій розділу «Інформація» → «Мотивації» (1 запис = 1 файл)';

create index motivations_file_id_idx
  on public.motivations (file_id);

create index motivations_created_by_idx
  on public.motivations (created_by);

create index motivations_updated_by_idx
  on public.motivations (updated_by);

create index motivations_title_lower_idx
  on public.motivations (lower(title));

create trigger motivations_set_updated_at
  before update on public.motivations
  for each row
  execute function public.set_updated_at();

-- RLS для public.motivations
alter table public.motivations enable row level security;
revoke all on table public.motivations from anon;
grant select, insert, update, delete on table public.motivations to authenticated;

create policy "motivations_select_authorized"
  on public.motivations
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "motivations_insert_admin"
  on public.motivations
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "motivations_update_admin"
  on public.motivations
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "motivations_delete_admin"
  on public.motivations
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення доступу до stored_files: заборона читання файлів прихованих мотивацій для не-адмінів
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
      and not exists (
        select 1
        from public.motivations mot
        where mot.file_id = target_file_id
          and mot.is_active = false
      )
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;
