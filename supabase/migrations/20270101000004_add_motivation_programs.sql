-- Міграція: новий універсальний Конструктор мотивацій (мережеві та внутрішні магазинні)
-- Підтримує 3 механіки:
--   1. 'per_unit'     — премія в грн за кожну продану модель/товар (напр. A series / S26 National FSM)
--   2. 'metric_race'  — конкурс/поріг за часткою чи показником (напр. частка Послуг, план %, NPS %, або ручний)
--   3. 'sales_target' — ціль за продаж товару (шт або грн -> фіксована премія або грн/шт)
-- Права:
--   - admin: керує мережевими та будь-якими магазинними програмами й записами
--   - store (директор): створює/редагує внутрішні мотивації свого магазину і вносить факти своїх працівників
--   - employee (продавець): бачить активні програми своєї мережі/магазину та може сам вносити свої продажі й одразу бачити суму премії

-- 1. Конструкторні програми мотивацій
create table public.rating_motivation_programs (
  id uuid primary key default gen_random_uuid(),
  scope text not null default 'network'
    constraint rating_mot_programs_scope_check
    check (scope in ('network', 'store')),
  store_id uuid references public.store_profiles(profile_id) on delete cascade,
  constraint rating_mot_programs_scope_store_check
    check (
      (scope = 'network' and store_id is null)
      or (scope = 'store' and store_id is not null)
    ),
  period_month text not null
    constraint rating_mot_programs_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  starts_at date,
  ends_at date,
  constraint rating_mot_programs_dates_check
    check (starts_at is null or ends_at is null or ends_at >= starts_at),
  title text not null
    constraint rating_mot_programs_title_check
    check (length(trim(title)) > 0),
  description text not null default '',
  mechanic_type text not null
    constraint rating_mot_programs_mechanic_check
    check (mechanic_type in ('per_unit', 'metric_race', 'sales_target')),
  participant_tiers text[] not null default array['senior', 'seller']::text[]
    constraint rating_mot_programs_tiers_check
    check (
      cardinality(participant_tiers) >= 1
      and participant_tiers <@ array['dm', 'senior', 'seller']::text[]
    ),
  tax_mode text not null default 'net'
    constraint rating_mot_programs_tax_mode_check
    check (tax_mode in ('net', 'gross')),
  allow_employee_self_entry boolean not null default true,
  config jsonb not null default '{}'::jsonb
    constraint rating_mot_programs_config_check
    check (jsonb_typeof(config) = 'object'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_motivation_programs is
  'Програми додаткових мотивацій конструктора (мережеві й внутрішні магазинні: помодельні премії, конкурси за частками/KPI, цілі за продажами)';

create index rating_mot_programs_period_sort_idx
  on public.rating_motivation_programs (period_month, sort_order);

create index rating_mot_programs_store_id_idx
  on public.rating_motivation_programs (store_id);

create index rating_mot_programs_created_by_idx
  on public.rating_motivation_programs (created_by);

create index rating_mot_programs_updated_by_idx
  on public.rating_motivation_programs (updated_by);

create trigger rating_motivation_programs_set_updated_at
  before update on public.rating_motivation_programs
  for each row
  execute function public.set_updated_at();

alter table public.rating_motivation_programs enable row level security;
revoke all on table public.rating_motivation_programs from anon;
grant select, insert, update, delete on table public.rating_motivation_programs to authenticated;

create policy "rating_mot_programs_select_authorized"
  on public.rating_motivation_programs
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (scope = 'network' or store_id = (select auth.uid()))
    )
    or (
      (select private.is_active_user())
      and is_active = true
      and (
        scope = 'network'
        or store_id = (select private.current_user_store_id())
      )
    )
  );

create policy "rating_mot_programs_insert_authorized"
  on public.rating_motivation_programs
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and scope = 'store'
      and store_id = (select auth.uid())
    )
  );

create policy "rating_mot_programs_update_authorized"
  on public.rating_motivation_programs
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and scope = 'store'
      and store_id = (select auth.uid())
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and scope = 'store'
      and store_id = (select auth.uid())
    )
  );

create policy "rating_mot_programs_delete_authorized"
  on public.rating_motivation_programs
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and scope = 'store'
      and store_id = (select auth.uid())
    )
  );

-- 2. Внесені продажі / показники учасників по програмах конструктора
create table public.rating_motivation_program_logs (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.rating_motivation_programs(id) on delete cascade,
  store_id uuid not null references public.store_profiles(profile_id) on delete cascade,
  employee_id uuid references public.employee_profiles(profile_id) on delete cascade,
  item_key text not null default '__default__'
    constraint rating_mot_prog_logs_item_key_check
    check (length(trim(item_key)) > 0),
  quantity numeric(14,2) not null default 0
    constraint rating_mot_prog_logs_quantity_check
    check (quantity >= 0),
  note text not null default '',
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_motivation_program_logs is
  'Зафіксовані продажі (шт / сума / значення) по моделях і цілях конструкторних мотивацій; підтримує самовнесення працівниками';

create unique index rating_mot_prog_logs_store_uidx
  on public.rating_motivation_program_logs (program_id, store_id, item_key)
  where employee_id is null;

create unique index rating_mot_prog_logs_emp_uidx
  on public.rating_motivation_program_logs (program_id, store_id, employee_id, item_key)
  where employee_id is not null;

create index rating_mot_prog_logs_program_store_idx
  on public.rating_motivation_program_logs (program_id, store_id);

create index rating_mot_prog_logs_store_id_idx
  on public.rating_motivation_program_logs (store_id);

create index rating_mot_prog_logs_employee_id_idx
  on public.rating_motivation_program_logs (employee_id);

create index rating_mot_prog_logs_updated_by_idx
  on public.rating_motivation_program_logs (updated_by);

create trigger rating_motivation_program_logs_set_updated_at
  before update on public.rating_motivation_program_logs
  for each row
  execute function public.set_updated_at();

alter table public.rating_motivation_program_logs enable row level security;
revoke all on table public.rating_motivation_program_logs from anon;
grant select, insert, update, delete on table public.rating_motivation_program_logs to authenticated;

create policy "rating_mot_prog_logs_select_authorized"
  on public.rating_motivation_program_logs
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
    )
    or (
      (select private.is_active_user())
      and (
        employee_id = (select auth.uid())
        or (
          employee_id is null
          and store_id = (select private.current_user_store_id())
        )
      )
    )
  );

create policy "rating_mot_prog_logs_insert_authorized"
  on public.rating_motivation_program_logs
  for insert
  to authenticated
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
    or (
      (select private.is_active_user())
      and employee_id = (select auth.uid())
      and store_id = (select private.current_user_store_id())
      and exists (
        select 1
        from public.rating_motivation_programs p
        where p.id = program_id
          and p.is_active = true
          and p.allow_employee_self_entry = true
          and (
            p.scope = 'network'
            or p.store_id = (select private.current_user_store_id())
          )
      )
    )
  );

create policy "rating_mot_prog_logs_update_authorized"
  on public.rating_motivation_program_logs
  for update
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
    or (
      (select private.is_active_user())
      and employee_id = (select auth.uid())
      and store_id = (select private.current_user_store_id())
      and exists (
        select 1
        from public.rating_motivation_programs p
        where p.id = program_id
          and p.is_active = true
          and p.allow_employee_self_entry = true
          and (
            p.scope = 'network'
            or p.store_id = (select private.current_user_store_id())
          )
      )
    )
  )
  with check (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
    or (
      (select private.is_active_user())
      and employee_id = (select auth.uid())
      and store_id = (select private.current_user_store_id())
      and exists (
        select 1
        from public.rating_motivation_programs p
        where p.id = program_id
          and p.is_active = true
          and p.allow_employee_self_entry = true
          and (
            p.scope = 'network'
            or p.store_id = (select private.current_user_store_id())
          )
      )
    )
  );

create policy "rating_mot_prog_logs_delete_authorized"
  on public.rating_motivation_program_logs
  for delete
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and store_id = (select auth.uid())
      and (
        employee_id is null
        or private.get_employee_store_id(employee_id) = (select auth.uid())
      )
    )
    or (
      (select private.is_active_user())
      and employee_id = (select auth.uid())
      and store_id = (select private.current_user_store_id())
      and exists (
        select 1
        from public.rating_motivation_programs p
        where p.id = program_id
          and p.is_active = true
          and p.allow_employee_self_entry = true
          and (
            p.scope = 'network'
            or p.store_id = (select private.current_user_store_id())
          )
      )
    )
  );
