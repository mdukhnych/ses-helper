-- Міграція: універсальна таблиця початкових налаштувань вигляду сторінок (public.app_page_settings)

create table public.app_page_settings (
  page_key text primary key
    constraint app_page_settings_page_key_not_empty_check check (length(trim(page_key)) > 0),
  settings jsonb not null default '{}'::jsonb
    constraint app_page_settings_json_object_check check (jsonb_typeof(settings) = 'object'),
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.app_page_settings is 'Глобальні налаштування вигляду сторінок за замовчуванням (задаються адміністратором)';

create index app_page_settings_updated_by_idx
  on public.app_page_settings (updated_by);

create trigger app_page_settings_set_updated_at
  before update on public.app_page_settings
  for each row
  execute function public.set_updated_at();

alter table public.app_page_settings enable row level security;

revoke all on table public.app_page_settings from anon;
grant select, insert, update, delete on table public.app_page_settings to authenticated;

create policy "app_page_settings_select_active"
  on public.app_page_settings
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "app_page_settings_insert_admin"
  on public.app_page_settings
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "app_page_settings_update_admin"
  on public.app_page_settings
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "app_page_settings_delete_admin"
  on public.app_page_settings
  for delete
  to authenticated
  using ((select private.is_active_admin()));

insert into public.app_page_settings (page_key, settings)
values ('warranty_protections', '{"layout": "list", "columns": 3}'::jsonb)
on conflict (page_key) do nothing;
