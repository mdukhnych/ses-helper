-- Міграція: дозвіл профілю «Магазин» редагувати KPI, мотивації та особистий NPS своїх працівників
-- (Варіант 1: офіційний загальний NPS самого магазину employee_id IS NULL залишається тільки за admin)

create or replace function private.get_employee_store_id(target_employee_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ep.store_id
  from public.employee_profiles ep
  where ep.profile_id = target_employee_id;
$$;

revoke all on function private.get_employee_store_id(uuid) from public, anon;
grant execute on function private.get_employee_store_id(uuid) to authenticated;

-- 1. public.rating_values: admin або активний store для свого зрізу й своїх працівників
drop policy if exists "rating_values_insert_admin" on public.rating_values;
drop policy if exists "rating_values_update_admin" on public.rating_values;
drop policy if exists "rating_values_delete_admin" on public.rating_values;

create policy "rating_values_insert_authorized"
  on public.rating_values
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

create policy "rating_values_update_authorized"
  on public.rating_values
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

create policy "rating_values_delete_authorized"
  on public.rating_values
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

-- 2. public.rating_motivations: admin або активний store для свого зрізу й своїх працівників
drop policy if exists "rating_motivations_insert_admin" on public.rating_motivations;
drop policy if exists "rating_motivations_update_admin" on public.rating_motivations;
drop policy if exists "rating_motivations_delete_admin" on public.rating_motivations;

create policy "rating_motivations_insert_authorized"
  on public.rating_motivations
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

create policy "rating_motivations_update_authorized"
  on public.rating_motivations
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

create policy "rating_motivations_delete_authorized"
  on public.rating_motivations
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
  );

-- 3. public.rating_nps_entries: admin може все; store — ТІЛЬКИ особистий NPS своїх працівників (employee_id IS NOT NULL)
drop policy if exists "rating_nps_entries_insert_admin" on public.rating_nps_entries;
drop policy if exists "rating_nps_entries_update_admin" on public.rating_nps_entries;
drop policy if exists "rating_nps_entries_delete_admin" on public.rating_nps_entries;

create policy "rating_nps_entries_insert_authorized"
  on public.rating_nps_entries
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_nps_entries_update_authorized"
  on public.rating_nps_entries
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );

create policy "rating_nps_entries_delete_authorized"
  on public.rating_nps_entries
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and employee_id is not null
      and private.get_rating_snapshot_store_id(snapshot_id) = (select auth.uid())
      and private.get_employee_store_id(employee_id) = (select auth.uid())
    )
  );
