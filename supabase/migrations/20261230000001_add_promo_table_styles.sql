-- Міграція: збереження кольорових стилів колонок і рядків для «Таблиці акцій»
-- (public.promo_table_sheets.column_styles, public.promo_table_rows.row_color)

alter table public.promo_table_sheets
  add column if not exists column_styles jsonb not null default '[]'::jsonb
    constraint promo_table_sheets_column_styles_array_check check (jsonb_typeof(column_styles) = 'array');

alter table public.promo_table_rows
  add column if not exists row_color text not null default 'none'
    constraint promo_table_rows_color_check check (
      row_color in ('none', 'lime', 'blue', 'red', 'green', 'sky', 'slate', 'emerald', 'pink', 'amber', 'violet')
    );

comment on column public.promo_table_sheets.column_styles is 'Масив стилів колонок ({ headerColor, bodyColor }) відповідно до promo_table_sheets.columns';
comment on column public.promo_table_rows.row_color is 'Опціональний колір підсвічування рядка (з розпізнаного скріншота або ручного вибору)';
