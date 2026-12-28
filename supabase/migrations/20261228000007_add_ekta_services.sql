-- Міграція: таблиці розділу «ЕКТА сервіс» (public.ekta_service_groups,
-- public.ekta_services), оновлення private.can_read_stored_file() та стартові дані

create table public.ekta_service_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint ekta_service_groups_name_not_empty_check check (length(trim(name)) > 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ekta_service_groups is 'Групи послуг розділу «ЕКТА сервіс» (акордеони, напр. Встановлення TV, Встановлення кондиціонерів)';

create index ekta_service_groups_sort_order_idx
  on public.ekta_service_groups (sort_order asc, created_at asc);
create index ekta_service_groups_created_by_idx
  on public.ekta_service_groups (created_by);
create index ekta_service_groups_updated_by_idx
  on public.ekta_service_groups (updated_by);

create trigger ekta_service_groups_set_updated_at
  before update on public.ekta_service_groups
  for each row
  execute function public.set_updated_at();

create table public.ekta_services (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.ekta_service_groups(id) on delete cascade,
  product_code text not null
    constraint ekta_services_product_code_not_empty_check check (length(trim(product_code)) > 0),
  name text not null
    constraint ekta_services_name_not_empty_check check (length(trim(name)) > 0),
  price numeric(12, 2) not null
    constraint ekta_services_price_non_negative_check check (price >= 0),
  regulation_file_id uuid references public.stored_files(id) on delete set null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ekta_services is 'Позиції послуг ЕКТА сервіс із кодом товару, найменуванням, ціною та необов''язковим файлом регламенту робіт';

create index ekta_services_group_sort_idx
  on public.ekta_services (group_id, sort_order asc, created_at asc);
create index ekta_services_regulation_file_id_idx
  on public.ekta_services (regulation_file_id);
create index ekta_services_created_by_idx
  on public.ekta_services (created_by);
create index ekta_services_updated_by_idx
  on public.ekta_services (updated_by);

create trigger ekta_services_set_updated_at
  before update on public.ekta_services
  for each row
  execute function public.set_updated_at();

-- RLS для public.ekta_service_groups
alter table public.ekta_service_groups enable row level security;
revoke all on table public.ekta_service_groups from anon;
grant select, insert, update, delete on table public.ekta_service_groups to authenticated;

create policy "ekta_service_groups_select_authorized"
  on public.ekta_service_groups
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "ekta_service_groups_insert_admin"
  on public.ekta_service_groups
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "ekta_service_groups_update_admin"
  on public.ekta_service_groups
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "ekta_service_groups_delete_admin"
  on public.ekta_service_groups
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- RLS для public.ekta_services
alter table public.ekta_services enable row level security;
revoke all on table public.ekta_services from anon;
grant select, insert, update, delete on table public.ekta_services to authenticated;

create policy "ekta_services_select_authorized"
  on public.ekta_services
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      is_active = true
      and (select private.is_active_user())
      and exists (
        select 1
        from public.ekta_service_groups g
        where g.id = group_id
          and g.is_active = true
      )
    )
  );

create policy "ekta_services_insert_admin"
  on public.ekta_services
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "ekta_services_update_admin"
  on public.ekta_services
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "ekta_services_delete_admin"
  on public.ekta_services
  for delete
  to authenticated
  using ((select private.is_active_admin()));

-- Оновлення доступу до stored_files: заборона читання файлів прихованих позицій або груп ЕКТА для не-адмінів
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
      and not exists (
        select 1
        from public.ekta_services es
        join public.ekta_service_groups eg on eg.id = es.group_id
        where es.regulation_file_id = target_file_id
          and (es.is_active = false or eg.is_active = false)
      )
    );
$$;

revoke all on function private.can_read_stored_file(uuid) from public, anon;
grant execute on function private.can_read_stored_file(uuid) to authenticated;

-- Стартові дані (4 групи, 24 позиції)
do $$
declare
  g_tv uuid;
  g_appliances uuid;
  g_ac uuid;
  g_dismantle uuid;
begin
  if exists (select 1 from public.ekta_service_groups) then
    return;
  end if;

  insert into public.ekta_service_groups (name, sort_order)
  values ('Встановлення TV', 0)
  returning id into g_tv;

  insert into public.ekta_service_groups (name, sort_order)
  values ('Встановлення побутової техніки', 1)
  returning id into g_appliances;

  insert into public.ekta_service_groups (name, sort_order)
  values ('Встановлення кондиціонерів', 2)
  returning id into g_ac;

  insert into public.ekta_service_groups (name, sort_order)
  values ('Демонтаж та профілактика', 3)
  returning id into g_dismantle;

  insert into public.ekta_services (group_id, product_code, name, price, sort_order) values
    (g_tv, '3023635', 'Встановлення TV (діагональ до 46'') – Стандарт', 2299.00, 0),
    (g_tv, '3023636', 'Встановлення TV (діагональ до 46'') – ВІП', 4999.00, 1),
    (g_tv, '3023633', 'Встановлення TV (діагональ 46''-65'') – Стандарт', 2999.00, 2),
    (g_tv, '3023634', 'Встановлення TV (діагональ 46''-65'') – ВІП', 5999.00, 3),
    (g_tv, '3023631', 'Встановлення TV (понад 65'') – Стандарт', 4999.00, 4),
    (g_tv, '3023632', 'Встановлення TV (понад 65'') – ВІП', 6999.00, 5),

    (g_appliances, '3023621', 'Встановлення вбудованої електричної духовки', 1399.00, 0),
    (g_appliances, '3023620', 'Встановлення вбудованої електричної поверхні', 1399.00, 1),
    (g_appliances, '3023623', 'Встановлення вбудованої електричної духовки та варильної поверхні', 1999.00, 2),
    (g_appliances, '3023582', 'Встановлення посудомийної машини - Стандарт', 1399.00, 3),
    (g_appliances, '3023578', 'Встановлення пральної машини – Стандарт', 1399.00, 4),
    (g_appliances, '3023583', 'Встановлення сушильної машини – Стандарт', 1399.00, 5),
    (g_appliances, '3023581', 'Встановлення пральної та посудомийної машини - Максимум', 2999.00, 6),
    (g_appliances, '3023618', 'Встановлення холодильника – Стандарт', 999.00, 7),
    (g_appliances, '3023579', 'Встановлення холодильника з перенавішуванням дверей', 1399.00, 8),
    (g_appliances, '3023619', 'Встановлення холодильника SBS – Стандарт', 1999.00, 9),

    (g_ac, '3023629', 'Встановлення кондиціонера на готову трасу', 4999.00, 0),
    (g_ac, '3023625', 'Встановлення кондиціонера 07-09* - Стандарт', 7499.00, 1),
    (g_ac, '3023626', 'Встановлення кондиціонера 12* - Стандарт', 7999.00, 2),
    (g_ac, '3023627', 'Встановлення кондиціонера 18* - Стандарт', 8999.00, 3),
    (g_ac, '3023628', 'Встановлення кондиціонера 24* - Стандарт', 9999.00, 4),

    (g_dismantle, '3023624', 'Демонтаж великої побутової техніки і телевізорів', 999.00, 0),
    (g_dismantle, '3023630', 'Демонтаж кондиціонера', 1999.00, 1),
    (g_dismantle, '3023622', 'Профілактика кондиціонера', 1999.00, 2);
end $$;
