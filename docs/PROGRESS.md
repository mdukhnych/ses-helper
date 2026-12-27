# Прогрес та дорожня карта — SES-helper

> **Останнє оновлення:** 2026-12-27
> **Поточний етап:** `v0.3.1` — Сторінка налаштувань (`/settings`), анімації компонентів та редагування користувачів (`/admin/users`)

---

## Поточний стан модулів

| Модуль | Статус | Короткий опис |
| :--- | :--- | :--- |
| Корінь монорепозиторію | Готово | `npm workspaces`, `.gitignore`, `.editorconfig`, `git` (`main`) |
| `supabase/migrations/` | Готово (Auth/RBAC) | Проєкт `ses-helper` (`eu-central-1`), таблиця `public.profiles` (`admin`/`store`/`seller`, `store_id`, `is_active`), `private` RLS-хелпери, Security Advisors: 0 попереджень |
| `packages/shared` | Готово | Оновлені ролі `admin`/`store`/`seller`, автогенеровані типи `Database`, `StorageProvider` (`SupabaseStorageProvider` + заготовка `R2StorageProvider`), токени Light/Dark |
| `apps/web` | Готово (Auth + Settings + Animations) | Next.js 16 App Router, `(auth)` і `(app)`, `/login`, `/forgot-password`, `/reset-password`, `/settings` (тема, зміна пароля, вихід), `/admin/users`, `tw-animate-css` анімації |
| `apps/mobile` | Каркас + `.env` | Expo SDK 58 (CNG / `expo-dev-client`), NativeWind v4, підключено локальний `.env` до проєкту Supabase (екран входу адаптуємо на етапі Android) |
| Документація (`AGENTS.md`, `docs/`) | Актуально | Повна документація, ADR-001..ADR-007, конвенції безпеки та чекліст коміту |

---

## Журнал виконаних етапів

### 2026-12-27 — Сторінка налаштувань (`/settings`), анімації та редагування користувачів (`v0.3.1`)
- Створено сторінку `/settings` для всіх авторизованих ролей: перегляд профілю, інтерактивний вибір теми (Світла / Темна / Системна), форма зміни пароля з серверною перевіркою поточного пароля (`changePasswordAction`) та кнопка виходу з облікового запису.
- Очищено `Header` (прибрано перемикач теми) і `Sidebar` (прибрано «Вийти» та окремий пункт «Налаштування» — перехід у `/settings` відбувається по натисканню на блок профілю внизу сайдбару з іконкою налаштувань та підсвіткою активного стану); перемикач теми залишено на екранах авторизації `(auth)`.
- Встановлено `tw-animate-css` та додано стримані CSS-анімації в `globals.css` (`animate-page-enter`, `animate-card-enter`, `prefers-reduced-motion`) і компоненти `sheet`, `dropdown-menu`, `dialog`, `button`, `card`, `input`, `alert`.
- Замінено всі текстові фолбеки завантаження на центрований спінер (`AppShellSpinner`) та адаптивні skeleton-заглушки (`Skeleton`, `PageSkeleton`, `SettingsSkeleton`, `AdminUsersSkeleton`, `LoginFormSkeleton`, `(app)/loading.tsx`).
- Додано базовий компонент `Dialog` (`apps/web/src/components/ui/dialog.tsx`) та модальне редагування користувачів на `/admin/users` (`EditUserDialog`): адміністратор може змінювати ім'я/назву, електронну пошту (миттєво з `email_confirm: true` без примусового виходу), роль і прив'язку до магазину з перевіркою унікальності email, збереженням суміжних метаданих Auth і відкатом у разі помилки запису в БД; картки користувачів зроблено компактнішими.

### 2026-12-27 — Підключення Supabase, БД ролей та авторизація Web (`v0.2.0`)
- Створено проєкт Supabase **`ses-helper`** в організації `MDukhnych` (`eu-central-1`), підключено URL та publishable key у локальні `apps/web/.env.local` і `apps/mobile/.env`.
- Застосовано та збережено міграцію `supabase/migrations/20261226000001_init_profiles_and_auth_rls.sql`: таблиця `public.profiles` (ролі `admin` / `store` / `seller`, зв'язок `store_id`, `is_active`), індекси, тригери, приватна схема `private` та RLS-політики (0 попереджень Security Advisor).
- Оновлено `@ses-helper/shared` (`UserRole`, `USER_ROLE_LABELS`, автогенеровані типи `Database`).
- Реалізовано закриту авторизацію у `apps/web`:
  - захист маршрутів і авто-редірект у `src/proxy.ts` (`getClaims()`): неавторизовані бачать `/login`, авторизовані одразу потрапляють у додаток;
  - сторінки `/login` (без реєстрації), `/forgot-password`, `/reset-password`, Route Handlers `/auth/callback` та `/auth/deactivated`;
  - оновлено `AppShell` / `Sidebar` / `Header` (профіль, бейдж ролі, кнопка виходу, секція «Адміністрування» лише для `admin`);
  - створено сторінку `/admin/users` із Server Actions для створення користувачів, зміни ролей/магазину та деактивації (`is_active` + Auth ban).
- Виправлено помилку пререндеру Next.js 16 (`blocking-prerender-current-time`): додано `await io()` та `React.cache` у `getCurrentUserProfile()`.

### 2026-12-26 — Ініціалізація порожнього каркасу (`v0.1.0`)
- Створено монорепозиторій на `npm workspaces` (`apps/web`, `apps/mobile`, `packages/shared`).
- Налаштовано Web-каркас на Next.js 16.5.3, Tailwind CSS v4, `shadcn/ui` (`neutral`), `next-themes`, адаптивний shell українською мовою.
- Створено Android-каркас на Expo SDK 58 (`expo-dev-client`, CNG), NativeWind v4 і нейтральні токени, ізольований від Web Tailwind v4.
- Додано шар абстракції `StorageProvider` (Supabase Storage + заготовка Cloudflare R2) та повну документацію для агентів.

---

## Дорожня карта (наступні кроки — починати лише після узгодження плану)

1. **Завершення ручних налаштувань Auth у Supabase Dashboard:**
   - Вимкнути публічний Sign Up, додати Redirect URL `http://localhost:3000/auth/callback`, вставити `SUPABASE_SECRET_KEY` у `apps/web/.env.local` та створити першого адміна.
2. **Проєктування схеми інформаційної бази знань:**
   - Уточнити структуру сутностей (категорії, матеріали/статті, теги, рівні доступу для `admin`/`store`/`seller`, метадані файлів зі `storage_provider`) та створити міграції з RLS і PostgreSQL FTS.
3. **Основний функціонал інформаційної бази (Web):**
   - Навігація по розділах, створення/редагування матеріалів адміном, перегляд із урахуванням ролей, повнотекстовий пошук.
4. **Робота з файлами різних типів (Web):**
   - Завантаження та перегляд PDF, фото, відео та документів через `StorageProvider`.
5. **Адаптація Android-додатка (`apps/mobile`):**
   - Авторизація на пристрої, перегляд бази знань, нативний PDF (`react-native-pdf` + Development Build) та офлайн-кеш (`expo-sqlite` FTS5 + локальне кешування файлів).
