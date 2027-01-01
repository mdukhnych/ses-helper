-- Міграція: розділення аудиторій додаткових мотивацій на 3 типи
-- ('employee' = Продавці ПК/СПК, 'dm' = Директори ДМ, 'store' = Магазини колектив)
-- та перемикач видимості ДМ-мотивацій для продавців (`visible_to_employees`).

alter table public.rating_motivation_boards
  drop constraint if exists rating_motivation_boards_audience_check;

alter table public.rating_motivation_boards
  add constraint rating_motivation_boards_audience_check
  check (audience in ('employee', 'dm', 'store'));

alter table public.rating_motivation_boards
  add column if not exists visible_to_employees boolean not null default true;

comment on column public.rating_motivation_boards.visible_to_employees is
  'Для дощок audience = dm: чи бачать продавці (employee) місце свого магазину в цій мотивації (за замовч. true)';

-- Оновлюємо SELECT-політику на дошки: приховані ДМ-мотивації бачать лише admin та store (директор магазину)
drop policy if exists "rating_motivation_boards_select_active"
  on public.rating_motivation_boards;

create policy "rating_motivation_boards_select_active"
  on public.rating_motivation_boards
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (select private.is_active_store())
    or (
      (select private.is_active_user())
      and (audience <> 'dm' or visible_to_employees = true)
    )
  );

-- Оновлюємо SELECT-політику на рядки учасників відповідно до 3 аудиторій
drop policy if exists "rating_motivation_entries_select_authorized"
  on public.rating_motivation_entries;

create policy "rating_motivation_entries_select_authorized"
  on public.rating_motivation_entries
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        store_id = (select auth.uid())
        or (
          employee_id is not null
          and private.get_employee_store_id(employee_id) = (select auth.uid())
        )
      )
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          store_id = (select private.current_user_store_id())
          and exists (
            select 1
            from public.rating_motivation_boards b
            where b.id = board_id
              and (
                b.audience = 'store'
                or (b.audience = 'dm' and b.visible_to_employees = true)
              )
          )
        )
      )
    )
  );
