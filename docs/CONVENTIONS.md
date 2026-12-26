# Стандарти коду, дизайну та безпеки — SES-helper

## 1. TypeScript і структура коду

- Увімкнено `strict: true` у всіх трьох пакетах (`shared`, `web`, `mobile`). Уникайте `any`; використовуйте `unknown` і типові перевірки.
- **Іменування файлів:** `kebab-case` (`app-shell.tsx`, `theme-toggle.tsx`, `supabase-provider.ts`).
- **Іменування сутностей:** `PascalCase` для React-компонентів і типів/інтерфейсів, `camelCase` для функцій і змінних, `UPPER_SNAKE_CASE` для глобальних констант.
- **Імпорти:**
  - Усередині `apps/web` та `apps/mobile` — аліас `@/*` (вказує на `./src/*`).
  - Спільний код між Web і Mobile — лише через `@ses-helper/shared`.
- **Мова інтерфейсу:** українська (всі підписи, заголовки, повідомлення про помилки для користувача). Коментарі у коді та документація — українською; ідентифікатори в коді та назви комітів — англійською.

---

## 2. UI, тема та адаптивність

- **Палітра:** нейтральна (`neutral` від `shadcn/ui`), єдине джерело значень — `packages/shared/src/config/theme-tokens.ts`.
- **Синхронізація Web і Mobile:** при зміні базових кольорів оновлюйте одночасно:
  1. `packages/shared/src/config/theme-tokens.ts`
  2. `apps/web/src/app/globals.css`
  3. `apps/mobile/src/global.css`
- **Теми:** усі нові компоненти повинні використовувати семантичні класи (`bg-background`, `text-foreground`, `bg-card`, `text-muted-foreground`, `border-border`) замість хардкоду кольорів, щоб однаково коректно виглядати у світлій і темній темах.
- **Mobile-first адаптивність (Web):** кожну нову сторінку проєктуємо з урахуванням вузьких екранів (від 360px) і зручних клікабельних зон.
- **Анімації (Web):** використовуємо стримані швидкі CSS-анімації (150–300ms) на базі `tw-animate-css` і класів `animate-page-enter` / `animate-card-enter` у `globals.css`; важкі JS-бібліотеки анімацій не додаємо без окремого узгодження. Усі анімації підпорядковуються `@media (prefers-reduced-motion: reduce)`.

---

## 3. Чекліст безпеки Supabase (обов'язково при роботі з БД, Auth і Storage)

1. **Ключі API:**
   - У клієнтському коді (`NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`) використовуємо **тільки publishable key**.
   - `service_role` / secret key дозволений виключно у серверному коді й ніколи не потрапляє в клієнтський бандл або Git.
2. **Сесії та перевірка користувача (SSR):**
   - У серверному коді (Next.js `src/proxy.ts`, Server Components, Server Actions, Route Handlers) **завжди** використовуємо `supabase.auth.getClaims()` (або `getUser()`), **ніколи** не довіряємо `supabase.auth.getSession()`.
   - У Server Components Next.js 16 (з `cacheComponents` та `partialPrefetching`) перед викликами, які читають поточний час (`Date.now()` всередині `getClaims()`), викликаємо `await io()` з `next/cache` за межею `<Suspense>` (реалізовано централізовано в `getCurrentUserProfile()`).
   - У `src/proxy.ts` обов'язково передаємо cache-headers від `@supabase/ssr` у відповідь.
3. **Ролі та авторизація:**
   - **Ніколи** не використовувати `user_metadata` (`raw_user_meta_data`) у RLS або перевірках прав — користувач може змінити його самостійно. Зберігати ролі у захищених таблицях або `app_metadata`.
4. **Row Level Security (RLS):**
   - Кожна таблиця в експонованій схемі `public` **мусить** мати `ENABLE ROW LEVEL SECURITY`.
   - Використовувати `TO authenticated` / `TO anon` замість застарілого `auth.role()`.
   - Пам'ятати, що `TO authenticated` без умови в `USING` відкриває доступ до всіх рядків; для `UPDATE` потрібні обидва вирази — `USING` і `WITH CHECK` (та наявна `SELECT`-політика).
   - Для `VIEW` використовувати `WITH (security_invoker = true)`.
   - Уникати `SECURITY DEFINER` у схемі `public`.
5. **Storage:**
   - Працювати з файлами через `StorageProvider`, не хардкодити прямі URL бакета в UI.
   - Для `upsert` у Supabase Storage політики повинні дозволяти `INSERT`, `SELECT` і `UPDATE`.
6. **Залежності:**
   - Версії `@supabase/supabase-js` та `@supabase/ssr` фіксуються точними значеннями (без `^` / `~`), а `package-lock.json` обов'язково комітиться.

---

## 4. Git і коміти

- Формат повідомлень комітів — **Conventional Commits**:
  - `feat(web): ...` — нова функціональність
  - `fix(mobile): ...` — виправлення помилки
  - `docs: ...` — оновлення документації
  - `refactor(shared): ...` — рефакторинг
  - `chore: ...` — інфраструктура, залежності, конфігурація
- Перед кожним комітом обов'язково виконати [docs/COMMIT_CHECKLIST.md](./COMMIT_CHECKLIST.md).
