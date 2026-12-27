# Прогрес та дорожня карта — SES-helper

> **Останнє оновлення:** 2026-12-27
> **Поточний етап:** `v0.5.1` — Розширена модель профілів (`admin` / `store` / `employee`), довідник посад, базова таблиця `orders` і кабінет «Мої працівники» (`/store/employees`)

---

## Поточний стан модулів

| Модуль | Статус | Короткий опис |
| :--- | :--- | :--- |
| Корінь монорепозиторію | Готово | `npm workspaces`, `.gitignore`, `.editorconfig`, `git` (`main`) |
| `supabase/migrations/` | Готово (Users + Positions + Orders) | Проєкт `ses-helper` (`eu-central-1`), таблиці `public.profiles`, `public.store_profiles`, `public.employee_profiles`, `public.positions`, `public.orders`, `private` RLS-хелпери, Security Advisors: 0 попереджень по таблицях/RLS |
| `packages/shared` | Готово | Доменні типи `StoreDetails`, `EmployeeDetails`, `OrderSummary`, хелпери форматування, автогенеровані типи `Database`, `StorageProvider` (`SupabaseStorageProvider` + заготовка `R2StorageProvider`), токени Light/Dark |
| `apps/web` | Готово (Auth + Users + Store) | Next.js 16 App Router, `(auth)` і `(app)`, `/login`, `/forgot-password`, `/reset-password`, `/settings` (повний профіль + замовлення), `/admin/users` (повний CRUD магазинів/працівників і посад, фільтри, деталі), `/store/employees`, сайдбар `inset`+`icon`, пошук `Ctrl+K` |
| `apps/mobile` | Каркас + `.env` | Expo SDK 58 (CNG / `expo-dev-client`), NativeWind v4, підключено локальний `.env` до проєкту Supabase (екран входу адаптуємо на етапі Android) |
| Документація (`AGENTS.md`, `docs/`) | Актуально | Повна документація, ADR-001..ADR-007, конвенції безпеки та чекліст коміту |

---

## Журнал виконаних етапів

### 2026-12-27 — Розширені профілі користувачів, замовлення та кабінет магазину (`v0.5.0`)
- Застосовано та збережено міграцію `supabase/migrations/20261227000001_extend_user_profiles_and_orders.sql`:
  - створено `public.store_profiles` (назва магазину, робочий/корпоративний телефони, адреса, дата відкриття), `public.employee_profiles` для ролей `seller` і `admin` (прізвище, ім'я, телефон, дата народження, дата прийняття, `store_id` → `store_profiles`, адреса проживання) та базову таблицю `public.orders` (номер, назва, статус, `seller_id`, `store_id`) з індексами на FK;
  - перенесено наявні профілі, оновлено `private.handle_new_user()`, видалено дублюючу колонку `profiles.store_id`, додано приватні RLS-хелпери (`is_employee_of_current_store`, `current_user_store_id`) та RLS-політики (Security Advisor: 0 попереджень по таблицях/RLS).
- Перегенеровано типи `packages/shared/src/types/database.ts`, додано `StoreDetails`, `EmployeeDetails`, `OrderSummary`, `ORDER_STATUS_LABELS`, `formatEmployeeFullName`, `formatDateUk` та утиліти маски українського номера телефону `packages/shared/src/utils/phone.ts` (`+380 (XX) XXX-XX-XX`).
- Оновлено `/admin/users`: динамічна форма створення залежно від ролі (`store` vs `seller`/`admin`), повне редагування всіх полів у `EditUserDialog`, компонент `PhoneInput` із маскою `+380 (XX) XXX-XX-XX` і серверною валідацією, модальна картка деталей `UserDetailsDialog` (включно зі списком працівників магазину або замовлень працівника) та фільтрація по ролях і пошук (включно з пошуком по цифрах телефону) у `UsersList`.
- Застосовано та збережено міграцію `supabase/migrations/20261227000002_add_positions.sql`: створено довідник посад `public.positions` (унікальна назва без урахування регістру, RLS для читання активними користувачами та CRUD для `admin`) і зв'язок `employee_profiles.position_id`. Додано модальне вікно керування посадами `ManagePositionsDialog` на `/admin/users`, селект посади у формах створення/редагування та відображення посади в `/admin/users`, `/settings` і `/store/sellers`.
- Застосовано та збережено міграцію `supabase/migrations/20261227000003_rename_seller_role_to_employee.sql`: перейменовано роль `seller` → `employee` («Працівник») у `profiles`, `auth.users.raw_app_meta_data` і тригері `private.handle_new_user()`, колонку `orders.seller_id` → `employee_id`, а кабінет магазину перенесено на `/store/employees` («Мої працівники»), щоб чітко розмежувати **роль доступу** («Працівник») і **посаду** («Продавець», «Старший продавець», «Менеджер» тощо).
- Оновлено `/settings` (розширені поля профілю для магазину й працівника + блок «Мої замовлення») та створено сторінку `/store/employees` («Мої працівники») для ролі `store` із пунктом у `Sidebar` і `Breadcrumb`.

### 2026-12-27 — Новий сайдбар (`shadcn sidebar-07` + `sidebar-08`) та хлібні крихти (`v0.4.0`)
- Встановлено `@radix-ui/react-collapsible` і `@radix-ui/react-tooltip` у `@ses-helper/web`, додано повний набір CSS-змінних `--sidebar-*` і плавні keyframe-анімації розкриття в `globals.css`.
- Створено базові UI-примітиви `shadcn/ui`: `use-mobile.ts` (на `useSyncExternalStore`), `collapsible.tsx`, `tooltip.tsx`, `breadcrumb.tsx`, `ui/sidebar.tsx` (із підтримкою `variant="inset"`, `collapsible="icon"`, `SidebarRail`, хоткею `Ctrl+B` / `Cmd+B`, мобільного `Sheet` та збереження стану в cookie `sidebar_state` на сервері).
- Створено конфігурацію дерева навігації `apps/web/src/config/navigation.ts` і компонент `AppSidebar`: пункти з підпунктами відкриваються акордеоном у розгорнутому режимі (підсвічується лише обраний підпункт, а не батьківський пункт) та спливаючим `DropdownMenu` у згорнутому режимі іконок; пункти без підпунктів і блок профілю (`NavUser` з ініціалами) працюють як прямі переходи на сторінки з підсвіткою активного стану (профіль веде в `/settings`); багатослівні назви пунктів і підпунктів адаптивно переносяться без обрізання. Додано тимчасову демонстраційну структуру розділу «База знань» із підпунктами й прямим пунктом.
- Перероблено `Header` усередині `SidebarInset`: кнопка `SidebarTrigger`, роздільник, динамічні хлібні крихти `Breadcrumb`, швидкий пошук `SearchCommand` (кнопка-поле `Ctrl K` на десктопі / іконка лупи на мобільних + модальний пошук по розділах і сторінках із клавіатурною навігацією; захищено хоткеї `Ctrl+K` та `Ctrl+B` від синтетичних подій автозаповнення і додано підтримку української розкладки) і бейдж ролі праворуч.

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
   - Уточнити структуру сутностей (категорії, матеріали/статті, теги, рівні доступу для `admin`/`store`/`employee`, метадані файлів зі `storage_provider`) та створити міграції з RLS і PostgreSQL FTS.
3. **Основний функціонал інформаційної бази (Web):**
   - Навігація по розділах, швидкий пошук у хедері (`Ctrl+K` / кнопка лупи), створення/редагування матеріалів адміном, перегляд із урахуванням ролей, повнотекстовий пошук.
4. **Робота з файлами різних типів (Web):**
   - Завантаження та перегляд PDF, фото, відео та документів через `StorageProvider`.
5. **Адаптація Android-додатка (`apps/mobile`):**
   - Авторизація на пристрої, перегляд бази знань, нативний PDF (`react-native-pdf` + Development Build) та офлайн-кеш (`expo-sqlite` FTS5 + локальне кешування файлів).
