-- Міграція: помісячні мережеві частки категорій плану продажів
-- (дозволяє адміну задавати різні частки категорій на кожен місяць для всіх магазинів,
--  не змінюючи розрахунки за попередні місяці в історії)

create table public.rating_monthly_plan_shares (
  period_month text primary key
    constraint rating_monthly_plan_shares_period_month_check
    check (period_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  category_shares jsonb not null default '{}'::jsonb
    constraint rating_monthly_plan_shares_json_object_check
    check (jsonb_typeof(category_shares) = 'object'),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.rating_monthly_plan_shares is 'Мережеві частки категорій плану продажів (%) для конкретного звітного місяця (YYYY-MM), спільні для всіх магазинів';

create index rating_monthly_plan_shares_created_by_idx
  on public.rating_monthly_plan_shares (created_by);

create index rating_monthly_plan_shares_updated_by_idx
  on public.rating_monthly_plan_shares (updated_by);

create trigger rating_monthly_plan_shares_set_updated_at
  before update on public.rating_monthly_plan_shares
  for each row
  execute function public.set_updated_at();

alter table public.rating_monthly_plan_shares enable row level security;
revoke all on table public.rating_monthly_plan_shares from anon;
grant select, insert, update, delete on table public.rating_monthly_plan_shares to authenticated;

create policy "rating_monthly_plan_shares_select_authorized"
  on public.rating_monthly_plan_shares
  for select
  to authenticated
  using (
    (select private.is_active_admin())
    or (select private.is_active_user())
  );

create policy "rating_monthly_plan_shares_insert_admin"
  on public.rating_monthly_plan_shares
  for insert
  to authenticated
  with check ((select private.is_active_admin()));

create policy "rating_monthly_plan_shares_update_admin"
  on public.rating_monthly_plan_shares
  for update
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

create policy "rating_monthly_plan_shares_delete_admin"
  on public.rating_monthly_plan_shares
  for delete
  to authenticated
  using ((select private.is_active_admin()));
