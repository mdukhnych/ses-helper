-- Міграція: довідник посад працівників (public.positions) та поле position_id у employee_profiles

-- 1. Довідник посад
create table public.positions (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint positions_name_not_empty_check check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.positions is 'Довідник посад працівників SES-helper (керується адміністратором)';

create unique index positions_name_lower_idx on public.positions (lower(name));

create trigger positions_set_updated_at
  before update on public.positions
  for each row
  execute function public.set_updated_at();

-- 2. Зв'язок employee_profiles.position_id -> public.positions(id)
alter table public.employee_profiles
  add column position_id uuid references public.positions(id) on delete set null;

create index employee_profiles_position_id_idx on public.employee_profiles (position_id);

-- 3. Приватний хелпер перевірки активності поточного користувача
create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active = true
  );
$$;

revoke execute on function private.is_active_user() from public, anon;
grant execute on function private.is_active_user() to authenticated;

-- 4. RLS та права доступу для public.positions
alter table public.positions enable row level security;

revoke all on table public.positions from anon;
grant select, insert, update, delete on table public.positions to authenticated;

create policy "positions_select_active"
  on public.positions
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "positions_insert_admin"
  on public.positions
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "positions_update_admin"
  on public.positions
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "positions_delete_admin"
  on public.positions
  for delete
  to authenticated
  using ((select private.is_active_admin()));
