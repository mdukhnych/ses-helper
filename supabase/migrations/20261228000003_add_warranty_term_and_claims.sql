-- Міграція: опціональні поля «Термін» і «Кількість звернень» у public.warranty_protections

alter table public.warranty_protections
  add column if not exists term text,
  add column if not exists claims_limit text;
