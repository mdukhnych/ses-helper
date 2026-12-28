-- Міграція: універсальна таблиця метаданих файлів (public.stored_files),
-- прив'язка файлу-пам'ятки до public.warranty_protections та приватний бакет Supabase Storage knowledge-files

create table public.stored_files (
  id uuid primary key default gen_random_uuid(),
  storage_provider text not null default 'supabase'
    constraint stored_files_provider_check check (storage_provider in ('supabase', 'r2')),
  storage_bucket text not null
    constraint stored_files_bucket_not_empty_check check (length(trim(storage_bucket)) > 0),
  storage_key text not null
    constraint stored_files_key_not_empty_check check (length(trim(storage_key)) > 0),
  original_name text not null
    constraint stored_files_original_name_not_empty_check check (length(trim(original_name)) > 0),
  mime_type text not null
    constraint stored_files_mime_type_not_empty_check check (length(trim(mime_type)) > 0),
  size_bytes bigint not null
    constraint stored_files_size_bytes_check check (size_bytes > 0),
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.stored_files is 'Універсальні метадані файлів сховища (StorageProvider: supabase | r2) без хардкоду URL';

create unique index stored_files_location_uidx
  on public.stored_files (storage_provider, storage_bucket, storage_key);

create index stored_files_uploaded_by_idx
  on public.stored_files (uploaded_by);

alter table public.warranty_protections
  add column memo_file_id uuid references public.stored_files(id) on delete set null;

create index warranty_protections_memo_file_id_idx
  on public.warranty_protections (memo_file_id);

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
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;

alter table public.stored_files enable row level security;

revoke all on table public.stored_files from anon;
grant select, insert, update, delete on table public.stored_files to authenticated;

create policy "stored_files_select_authorized"
  on public.stored_files
  for select
  to authenticated
  using ((select private.can_read_stored_file(id)));

create policy "stored_files_insert_admin"
  on public.stored_files
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "stored_files_update_admin"
  on public.stored_files
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "stored_files_delete_admin"
  on public.stored_files
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Приватний бакет Supabase Storage для документів бази знань (пам'ятки, інструкції, PDF)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'knowledge-files',
  'knowledge-files',
  false,
  20971520,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "knowledge_files_select_active_users"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'knowledge-files'
    and (select private.is_active_user())
  );

create policy "knowledge_files_insert_admin"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'knowledge-files'
    and (select private.is_active_admin())
  );

create policy "knowledge_files_update_admin"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'knowledge-files'
    and (select private.is_active_admin())
  )
  with check (
    bucket_id = 'knowledge-files'
    and (select private.is_active_admin())
  );

create policy "knowledge_files_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'knowledge-files'
    and (select private.is_active_admin())
  );
