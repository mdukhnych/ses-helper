-- Міграція: таблиці розділу «Налаштування смартфонів» (public.setup_packages,
-- public.setup_tasks, public.setup_package_tasks) з RLS та стартовими тестовими даними

create table public.setup_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint setup_packages_name_not_empty_check check (length(trim(name)) > 0),
  price_label text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.setup_packages is 'Пакети послуг налаштування смартфонів (колонки матриці, напр. Free, Mix, Mix +)';

create index setup_packages_sort_order_idx
  on public.setup_packages (sort_order asc, created_at asc);
create index setup_packages_created_by_idx
  on public.setup_packages (created_by);
create index setup_packages_updated_by_idx
  on public.setup_packages (updated_by);

create trigger setup_packages_set_updated_at
  before update on public.setup_packages
  for each row
  execute function public.set_updated_at();

create table public.setup_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null
    constraint setup_tasks_title_not_empty_check check (length(trim(title)) > 0),
  instructions text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.setup_tasks is 'Список робіт налаштування смартфонів із детальним описом дій';

create index setup_tasks_sort_order_idx
  on public.setup_tasks (sort_order asc, created_at asc);
create index setup_tasks_created_by_idx
  on public.setup_tasks (created_by);
create index setup_tasks_updated_by_idx
  on public.setup_tasks (updated_by);

create trigger setup_tasks_set_updated_at
  before update on public.setup_tasks
  for each row
  execute function public.set_updated_at();

create table public.setup_package_tasks (
  package_id uuid not null references public.setup_packages(id) on delete cascade,
  task_id uuid not null references public.setup_tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (package_id, task_id)
);

comment on table public.setup_package_tasks is 'Зв''язок пакет × робота (галочки в матриці налаштування смартфонів)';

create index setup_package_tasks_task_id_idx
  on public.setup_package_tasks (task_id);

-- RLS для public.setup_packages
alter table public.setup_packages enable row level security;
revoke all on table public.setup_packages from anon;
grant select, insert, update, delete on table public.setup_packages to authenticated;

create policy "setup_packages_select_authorized"
  on public.setup_packages
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "setup_packages_insert_admin"
  on public.setup_packages
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "setup_packages_update_admin"
  on public.setup_packages
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "setup_packages_delete_admin"
  on public.setup_packages
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.setup_tasks
alter table public.setup_tasks enable row level security;
revoke all on table public.setup_tasks from anon;
grant select, insert, update, delete on table public.setup_tasks to authenticated;

create policy "setup_tasks_select_authorized"
  on public.setup_tasks
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "setup_tasks_insert_admin"
  on public.setup_tasks
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "setup_tasks_update_admin"
  on public.setup_tasks
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "setup_tasks_delete_admin"
  on public.setup_tasks
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.setup_package_tasks
alter table public.setup_package_tasks enable row level security;
revoke all on table public.setup_package_tasks from anon;
grant select, insert, delete on table public.setup_package_tasks to authenticated;

create policy "setup_package_tasks_select_authorized"
  on public.setup_package_tasks
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "setup_package_tasks_insert_admin"
  on public.setup_package_tasks
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "setup_package_tasks_delete_admin"
  on public.setup_package_tasks
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Налаштування заголовка таблиці
insert into public.app_page_settings (page_key, settings)
values ('smartphone_setup', '{"tableTitle": "SMART SERVICE ANDROID"}'::jsonb)
on conflict (page_key) do nothing;

-- Стартові тестові дані (3 пакети + 21 пункт робіт із галочками)
do $$
declare
  v_free_id uuid;
  v_mix_id uuid;
  v_mix_plus_id uuid;
  v_task_id uuid;
  v_entry record;
begin
  if exists (select 1 from public.setup_packages) or exists (select 1 from public.setup_tasks) then
    return;
  end if;

  insert into public.setup_packages (name, price_label, sort_order, is_active)
  values ('Free', 'Безкоштовно', 0, true)
  returning id into v_free_id;

  insert into public.setup_packages (name, price_label, sort_order, is_active)
  values ('Mix', '900 грн.', 1, true)
  returning id into v_mix_id;

  insert into public.setup_packages (name, price_label, sort_order, is_active)
  values ('Mix +', '1600 грн.', 2, true)
  returning id into v_mix_plus_id;

  for v_entry in
    select *
    from (
      values
        (0,  'Безкоштовна підтримка в магазині протягом 12 місяців', true, true, true),
        (1,  'Перший старт, налаштування для користувача мови, дати, часу та регіону', true, true, true),
        (2,  'Реєстрація та налаштування облікового запису Samsung', true, true, true),
        (3,  'Налаштування доступу до мережі Internet', true, true, true),
        (4,  'Оновлення операційної системи', true, true, true),
        (5,  'Перенесення даних користувача за допомогою Smart Switch', true, true, true),
        (6,  'Демонстрація результатів виконаної роботи та навчання', true, true, true),
        (7,  'Підключення пристроїв ТМ Samsung (смарт годинник або бездротові навушники)', true, true, true),
        (8,  'Реєстрація та налаштування облікового запису Google', false, true, true),
        (9,  'Налаштування електронної пошти', false, true, true),
        (10, 'Встановлення Internet месенджерів', false, true, true),
        (11, 'Встановлення клієнтів для соц. мереж', false, true, true),
        (12, 'Встановлення альтернативного Internet браузера', false, true, true),
        (13, 'Відновлення резервних копій до аккаунтів соц. мереж', false, true, true),
        (14, 'Встановлення та активація ліцензійного програмного забезпечення придбаного в магазині SES', false, true, true),
        (15, 'Знижка на купівлю ліцензійного програмного забезпечення представленого в магазинах SES', false, true, true),
        (16, 'Налаштування резервного копіювання (Google / Samsung Cloud / соц. мереж)', false, false, true),
        (17, 'Налаштування безпеки та захисту даних (PIN, біометрія, Find My Mobile, Secure Folder)', false, false, true),
        (18, 'Допомога у відновленні доступу до облікових записів (за можливості)', false, false, true),
        (19, 'Створення нових облікових записів у додатках пристрою', false, false, true),
        (20, 'Встановлення та налаштування необхідних безкоштовних програм з Google Play', false, false, true)
    ) as t(ord, title, in_free, in_mix, in_mix_plus)
  loop
    insert into public.setup_tasks (title, instructions, sort_order, is_active)
    values (v_entry.title, '', v_entry.ord, true)
    returning id into v_task_id;

    if v_entry.in_free then
      insert into public.setup_package_tasks (package_id, task_id) values (v_free_id, v_task_id);
    end if;
    if v_entry.in_mix then
      insert into public.setup_package_tasks (package_id, task_id) values (v_mix_id, v_task_id);
    end if;
    if v_entry.in_mix_plus then
      insert into public.setup_package_tasks (package_id, task_id) values (v_mix_plus_id, v_task_id);
    end if;
  end loop;
end;
$$;
