-- Міграція: підтримка підкатегорій оплати (напр. «Смартфони преміум» у складі плану «Основний товар»).
-- Якщо parent_category_id IS NULL — категорія має власну частку плану (%) та власне виконання плану.
-- Якщо parent_category_id IS NOT NULL — категорія вводиться окремо по УТ/Бопіс і оплачується по власній ставці ДЗП,
-- але її фактичні продажі автоматично сумуються у виконання плану батьківської категорії (та використовують її коефіцієнт K).

alter table public.rating_plan_categories
  add column if not exists parent_category_id uuid
    references public.rating_plan_categories(id) on delete set null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'rating_plan_categories_no_self_parent_check'
      and conrelid = 'public.rating_plan_categories'::regclass
  ) then
    alter table public.rating_plan_categories
      add constraint rating_plan_categories_no_self_parent_check
      check (parent_category_id is null or parent_category_id <> id);
  end if;
end $$;

create index if not exists rating_plan_categories_parent_id_idx
  on public.rating_plan_categories (parent_category_id)
  where parent_category_id is not null;

comment on column public.rating_plan_categories.parent_category_id is
  'Опціональне посилання на батьківську категорію плану: підкатегорія має власну ставку ДЗП, але сумується у виконання плану батьківської категорії';
