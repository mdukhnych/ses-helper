-- Міграція: розширені профілі магазинів і працівників (продавці/адміни) та базова таблиця замовлень

-- 1. Таблиця профілів магазинів (1:1 до public.profiles для ролі 'store')
create table public.store_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  store_name text not null,
  work_phone text,
  corporate_phone text,
  address text,
  opened_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.store_profiles is 'Детальні дані облікових записів із роллю store (Магазин)';

create trigger store_profiles_set_updated_at
  before update on public.store_profiles
  for each row
  execute function public.set_updated_at();

-- 2. Таблиця профілів працівників (1:1 до public.profiles для ролей 'seller' та 'admin')
create table public.employee_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  last_name text not null default '',
  first_name text not null default '',
  phone text,
  birth_date date,
  hired_at date,
  store_id uuid references public.store_profiles(profile_id) on delete set null,
  residential_address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.employee_profiles is 'Детальні дані облікових записів із ролями seller (Продавець) та admin (Адміністратор)';

create index employee_profiles_store_id_idx on public.employee_profiles (store_id);

create trigger employee_profiles_set_updated_at
  before update on public.employee_profiles
  for each row
  execute function public.set_updated_at();

-- 3. Базова таблиця замовлень (зв'язана з працівником і магазином)
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null,
  title text not null,
  status text not null default 'new'
    constraint orders_status_check check (status in ('new', 'in_progress', 'completed', 'cancelled')),
  seller_id uuid not null references public.employee_profiles(profile_id) on delete restrict,
  store_id uuid references public.store_profiles(profile_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.orders is 'Базова таблиця замовлень працівників SES-helper';

create unique index orders_order_number_lower_idx on public.orders (lower(order_number));
create index orders_seller_id_created_at_idx on public.orders (seller_id, created_at desc);
create index orders_store_id_created_at_idx on public.orders (store_id, created_at desc);

create trigger orders_set_updated_at
  before update on public.orders
  for each row
  execute function public.set_updated_at();

-- 4. Перенесення наявних профілів у store_profiles та employee_profiles
insert into public.store_profiles (profile_id, store_name)
select
  p.id,
  coalesce(nullif(trim(p.full_name), ''), p.email)
from public.profiles p
where p.role = 'store'
on conflict (profile_id) do nothing;

insert into public.employee_profiles (profile_id, first_name, last_name, store_id)
select
  p.id,
  case
    when nullif(trim(p.full_name), '') is null then ''
    when position(' ' in trim(p.full_name)) > 0
      then split_part(trim(p.full_name), ' ', 1)
    else trim(p.full_name)
  end,
  case
    when nullif(trim(p.full_name), '') is null then ''
    when position(' ' in trim(p.full_name)) > 0
      then trim(substr(trim(p.full_name), position(' ' in trim(p.full_name)) + 1))
    else ''
  end,
  case
    when p.store_id is not null
      and exists (select 1 from public.store_profiles sp where sp.profile_id = p.store_id)
      then p.store_id
    else null
  end
from public.profiles p
where p.role in ('admin', 'seller')
on conflict (profile_id) do nothing;

-- 5. Приватні RLS-хелпери (без рекурсії, неекспонована схема private)
create or replace function private.is_employee_of_current_store(target_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.employee_profiles ep
    join public.profiles store_p on store_p.id = (select auth.uid())
    where ep.profile_id = target_profile_id
      and ep.store_id = (select auth.uid())
      and store_p.role = 'store'
      and store_p.is_active = true
  );
$$;

create or replace function private.current_user_store_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ep.store_id
  from public.employee_profiles ep
  join public.profiles p on p.id = ep.profile_id
  where ep.profile_id = (select auth.uid())
    and p.is_active = true;
$$;

revoke execute on function private.is_employee_of_current_store(uuid) from public, anon;
grant execute on function private.is_employee_of_current_store(uuid) to authenticated;

revoke execute on function private.current_user_store_id() from public, anon;
grant execute on function private.current_user_store_id() to authenticated;

-- 6. Оновлення тригера створення користувача з auth.users
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_full_name text;
  v_store_name text;
  v_last_name text;
  v_first_name text;
  v_display_name text;
begin
  v_role := coalesce(new.raw_app_meta_data ->> 'role', 'seller');
  if v_role not in ('admin', 'store', 'seller') then
    v_role := 'seller';
  end if;

  v_full_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  v_store_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'store_name', '')), '');
  v_last_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), '');
  v_first_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), '');

  if v_role = 'store' then
    v_display_name := coalesce(v_store_name, v_full_name, nullif(trim(coalesce(new.email, '')), ''));
  else
    v_display_name := coalesce(
      nullif(trim(concat_ws(' ', v_last_name, v_first_name)), ''),
      v_full_name
    );
  end if;

  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id,
    coalesce(new.email, ''),
    v_display_name,
    v_role,
    true
  )
  on conflict (id) do update
    set email = excluded.email;

  if v_role = 'store' then
    insert into public.store_profiles (profile_id, store_name)
    values (new.id, coalesce(v_display_name, coalesce(new.email, '')))
    on conflict (profile_id) do nothing;
  else
    insert into public.employee_profiles (profile_id, last_name, first_name)
    values (
      new.id,
      coalesce(v_last_name, ''),
      coalesce(v_first_name, coalesce(v_full_name, ''))
    )
    on conflict (profile_id) do nothing;
  end if;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

-- 7. Оновлення RLS на public.profiles і видалення застарілої колонки profiles.store_id
drop policy if exists "profiles_select_authorized" on public.profiles;

create policy "profiles_select_authorized"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or (select private.is_active_admin())
    or (select private.is_employee_of_current_store(id))
  );

alter table public.profiles
  drop constraint if exists profiles_store_only_for_seller_check,
  drop constraint if exists profiles_store_self_check;

drop index if exists public.profiles_store_id_idx;

alter table public.profiles
  drop column if exists store_id;

-- 8. RLS і права доступу для store_profiles
alter table public.store_profiles enable row level security;

revoke all on table public.store_profiles from anon;
grant select, insert, update, delete on table public.store_profiles to authenticated;

create policy "store_profiles_select_authorized"
  on public.store_profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = profile_id
    or (select private.is_active_admin())
    or profile_id = (select private.current_user_store_id())
  );

create policy "store_profiles_insert_admin"
  on public.store_profiles
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "store_profiles_update_admin"
  on public.store_profiles
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "store_profiles_delete_admin"
  on public.store_profiles
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 9. RLS і права доступу для employee_profiles
alter table public.employee_profiles enable row level security;

revoke all on table public.employee_profiles from anon;
grant select, insert, update, delete on table public.employee_profiles to authenticated;

create policy "employee_profiles_select_authorized"
  on public.employee_profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = profile_id
    or (select private.is_active_admin())
    or ((select private.is_active_store()) and store_id = (select auth.uid()))
  );

create policy "employee_profiles_insert_admin"
  on public.employee_profiles
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "employee_profiles_update_admin"
  on public.employee_profiles
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "employee_profiles_delete_admin"
  on public.employee_profiles
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- 10. RLS і права доступу для orders
alter table public.orders enable row level security;

revoke all on table public.orders from anon;
grant select, insert, update, delete on table public.orders to authenticated;

create policy "orders_select_authorized"
  on public.orders
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or seller_id = (select auth.uid())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (select private.is_employee_of_current_store(seller_id))
      )
    )
  );

create policy "orders_insert_admin"
  on public.orders
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "orders_update_admin"
  on public.orders
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "orders_delete_admin"
  on public.orders
  for delete
  to authenticated
  using ((select private.is_active_admin()));
