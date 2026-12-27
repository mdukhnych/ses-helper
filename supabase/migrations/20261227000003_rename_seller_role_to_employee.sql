-- Міграція: перейменування ролі seller -> employee («Працівник») та orders.seller_id -> employee_id

-- 1. Оновлення ролі у public.profiles
alter table public.profiles
  drop constraint if exists profiles_role_check;

update public.profiles
  set role = 'employee'
  where role = 'seller';

alter table public.profiles
  alter column role set default 'employee',
  add constraint profiles_role_check check (role in ('admin', 'store', 'employee'));

comment on table public.profiles is 'Профілі та ролі користувачів SES-helper (admin, store, employee)';
comment on table public.employee_profiles is 'Детальні дані облікових записів із ролями employee (Працівник) та admin (Адміністратор)';

-- 2. Синхронізація app_metadata у auth.users для існуючих акаунтів із роллю seller
update auth.users
  set raw_app_meta_data = jsonb_set(
    coalesce(raw_app_meta_data, '{}'::jsonb),
    '{role}',
    '"employee"'::jsonb
  )
  where raw_app_meta_data ->> 'role' = 'seller';

-- 3. Оновлення тригера створення користувача під роль employee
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
  v_role := coalesce(new.raw_app_meta_data ->> 'role', 'employee');
  if v_role = 'seller' then
    v_role := 'employee';
  end if;
  if v_role not in ('admin', 'store', 'employee') then
    v_role := 'employee';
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

-- 4. Перейменування public.orders.seller_id -> employee_id та оновлення RLS
drop policy if exists "orders_select_authorized" on public.orders;

alter table public.orders
  rename column seller_id to employee_id;

alter table public.orders
  rename constraint orders_seller_id_fkey to orders_employee_id_fkey;

alter index public.orders_seller_id_created_at_idx
  rename to orders_employee_id_created_at_idx;

create policy "orders_select_authorized"
  on public.orders
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or employee_id = (select auth.uid())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (select private.is_employee_of_current_store(employee_id))
      )
    )
  );
