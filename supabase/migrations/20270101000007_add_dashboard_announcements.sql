-- Міграція: оголошення «Фокус дня» для головної сторінки (дашборду)
-- Підтримує дві області дії:
--   - 'network' (створює admin; бачать усі магазини та працівники)
--   - 'store'   (створює admin або сам магазин store; бачать лише цей магазин і його працівники)

create table public.dashboard_announcements (
  id uuid primary key default gen_random_uuid(),
  scope text not null default 'network'
    constraint dashboard_announcements_scope_check
    check (scope in ('network', 'store')),
  store_id uuid references public.store_profiles(profile_id) on delete cascade,
  constraint dashboard_announcements_scope_store_check
    check (
      (scope = 'network' and store_id is null)
      or (scope = 'store' and store_id is not null)
    ),
  title text not null
    constraint dashboard_announcements_title_check
    check (length(trim(title)) > 0 and length(trim(title)) <= 160),
  body text not null default ''
    constraint dashboard_announcements_body_check
    check (length(body) <= 2000),
  priority text not null default 'normal'
    constraint dashboard_announcements_priority_check
    check (priority in ('normal', 'important')),
  starts_at date,
  ends_at date,
  constraint dashboard_announcements_dates_check
    check (starts_at is null or ends_at is null or ends_at >= starts_at),
  is_pinned boolean not null default false,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.dashboard_announcements is
  'Оголошення та акценти «Фокус дня» на головному дашборді (мережеві від адміна та внутрішні від магазину)';

create index dashboard_announcements_store_id_idx
  on public.dashboard_announcements (store_id);

create index dashboard_announcements_created_by_idx
  on public.dashboard_announcements (created_by);

create index dashboard_announcements_updated_by_idx
  on public.dashboard_announcements (updated_by);

create index dashboard_announcements_active_order_idx
  on public.dashboard_announcements (is_active, is_pinned desc, created_at desc);

create trigger dashboard_announcements_set_updated_at
  before update on public.dashboard_announcements
  for each row
  execute function public.set_updated_at();

alter table public.dashboard_announcements enable row level security;
revoke all on table public.dashboard_announcements from anon;
grant select, insert, update, delete on table public.dashboard_announcements to authenticated;

create policy "dashboard_announcements_select_authorized"
  on public.dashboard_announcements
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (
      (select private.is_active_store())
      and (
        (scope = 'network' and is_active = true)
        or (scope = 'store' and store_id = (select auth.uid()))
      )
    )
    or (
      (select private.is_active_user())
      and is_active = true
      and (
        scope = 'network'
        or (scope = 'store' and store_id = (select private.current_user_store_id()))
      )
    )
  );

create policy "dashboard_announcements_insert_authorized"
  on public.dashboard_announcements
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

create policy "dashboard_announcements_update_authorized"
  on public.dashboard_announcements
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

create policy "dashboard_announcements_delete_authorized"
  on public.dashboard_announcements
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
