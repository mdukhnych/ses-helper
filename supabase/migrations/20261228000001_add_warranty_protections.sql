-- Міграція: таблиця послуг «Гарантійний захист SES» (public.warranty_protections) з RLS

create table public.warranty_protections (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint warranty_protections_name_not_empty_check check (length(trim(name)) > 0),
  percent numeric(5, 2) not null
    constraint warranty_protections_percent_check check (percent > 0 and percent <= 100),
  description text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.warranty_protections is 'Послуги розділу «Гарантійний захист SES» (розрахунок вартості за відсотком від ціни пристрою)';

create index warranty_protections_sort_order_idx
  on public.warranty_protections (sort_order asc, created_at asc);
create index warranty_protections_created_by_idx
  on public.warranty_protections (created_by);
create index warranty_protections_updated_by_idx
  on public.warranty_protections (updated_by);

create trigger warranty_protections_set_updated_at
  before update on public.warranty_protections
  for each row
  execute function public.set_updated_at();

alter table public.warranty_protections enable row level security;

revoke all on table public.warranty_protections from anon;
grant select, insert, update, delete on table public.warranty_protections to authenticated;

create policy "warranty_protections_select_authorized"
  on public.warranty_protections
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (is_active = true and (select private.is_active_user()))
  );

create policy "warranty_protections_insert_admin"
  on public.warranty_protections
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "warranty_protections_update_admin"
  on public.warranty_protections
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "warranty_protections_delete_admin"
  on public.warranty_protections
  for delete
  to authenticated
  using ((select private.is_active_admin()));
