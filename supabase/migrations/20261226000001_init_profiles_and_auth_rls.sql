-- Міграція: таблиця профілів користувачів, ролі (admin / store / seller), тригери та RLS

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null default 'seller'
    constraint profiles_role_check check (role in ('admin', 'store', 'seller')),
  store_id uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_store_self_check check (store_id is null or store_id <> id),
  constraint profiles_store_only_for_seller_check check (role = 'seller' or store_id is null)
);

comment on table public.profiles is 'Профілі та ролі користувачів SES-helper (admin, store, seller)';

create index profiles_store_id_idx on public.profiles (store_id);
create index profiles_role_idx on public.profiles (role);
create unique index profiles_email_lower_idx on public.profiles (lower(email));

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := coalesce(new.raw_app_meta_data ->> 'role', 'seller');
  if v_role not in ('admin', 'store', 'seller') then
    v_role := 'seller';
  end if;

  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    coalesce(new.email, ''),
    v_full_name,
    v_role,
    true
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

create or replace function private.is_active_admin()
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
      and role = 'admin'
      and is_active = true
  );
$$;

create or replace function private.is_active_store()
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
      and role = 'store'
      and is_active = true
  );
$$;

revoke execute on function private.is_active_admin() from public, anon;
grant execute on function private.is_active_admin() to authenticated;

revoke execute on function private.is_active_store() from public, anon;
grant execute on function private.is_active_store() to authenticated;

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon;
grant select, update on table public.profiles to authenticated;

create policy "profiles_select_authorized"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or (select private.is_active_admin())
    or ((select private.is_active_store()) and store_id = (select auth.uid()))
  );

create policy "profiles_update_admin"
  on public.profiles
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));
