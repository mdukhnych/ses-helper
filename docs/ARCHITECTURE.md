# Архітектура проєкту SES-helper

## 1. Загальна структура монорепозиторію

Проєкт організовано як **npm workspaces** монорепозиторій із трьома пакетами:

| Пакет | Шлях | Призначення |
| :--- | :--- | :--- |
| `@ses-helper/shared` | `packages/shared` | Спільні TypeScript-типи (ролі, файли, схема БД), шар абстракції `StorageProvider`, спільні нейтральні кольорові токени |
| `@ses-helper/web` | `apps/web` | Основний Web-додаток на Next.js 16 (App Router) з адаптивним інтерфейсом під десктоп і мобільні браузери |
| `@ses-helper/mobile` | `apps/mobile` | Android-додаток на Expo SDK 58 (Development Build / CNG) із єдиною нейтральною дизайн-системою |

### Ізоляція залежностей Web і Mobile

- `apps/web` використовує **Tailwind CSS v4** (`@tailwindcss/turbopack`) та **React 19.3.1**.
- `apps/mobile` використовує **NativeWind v4 + Tailwind CSS v3** (`tailwindcss@3.4.x`) та **React 19.3.0** (сумісну з React Native `0.88.x`).
- Конфігурація `apps/mobile/metro.config.js` задає `watchFolders = [monorepoRoot]` для резолву `@ses-helper/shared` і ставить `apps/mobile/node_modules` першим у `resolver.nodeModulesPaths`, щоб Metro завжди підхоплював локальні версії Tailwind v3 і React Native без конфлікту з Web.

---

## 2. Web-додаток (`apps/web`)

### Маршрутизація та Layout (Route Groups)
- **Next.js 16 App Router** у `apps/web/src/app/` розділено на дві Route Groups:
  - `src/app/layout.tsx` — мінімальний кореневий layout (`lang="uk"`, `ThemeProvider` із підтримкою `light` / `dark` / `system`, `viewport`, PWA `manifest.ts` і фірмові іконки `SES`: `icon.svg`, `favicon.ico`, `apple-icon.png`, `/icons/icon-*.png`; у сайдбарі та `(auth)/layout.tsx` використовується векторний `BrandLogo`).
  - `src/app/(auth)/` — відкриті сторінки без `Sidebar` (центрований layout із перемикачем теми):
    - `/login` — вхід за Email + Пароль (самостійна реєстрація вимкнена);
    - `/forgot-password` — запит відновлення пароля на пошту;
    - `/reset-password` — встановлення нового пароля після переходу за посиланням.
  - `src/app/auth/callback/route.ts` — обробник PKCE `code` / `token_hash` відновлення пароля; `src/app/auth/deactivated/route.ts` — очищення сесії деактивованого користувача.
  - `src/app/api/files/[id]/route.ts` — захищений same-origin ендпоінт потокової віддачі файлів (`StorageProvider.getSignedUrl` на сервері + підтримка `Range` і UTF-8 `Content-Disposition`, `X-Frame-Options: SAMEORIGIN`) для вбудованого переглядача `FileViewerDialog` / `FilePreviewModal` (`src/components/files/file-viewer-dialog.tsx`: `pdfjs-dist` + `public/pdf.worker.min.mjs` з автопідгонкою Fit-to-width на мобільних, перегляд зображень, вбудований Excel/CSV-переглядач `SpreadsheetDocumentViewer` із пошуком і вкладками аркушів, а також згортана ліва панель налаштувань PDF `sidePanel` із кнопкою `PanelLeft`, відкрита за замовчуванням на десктопі та висувна на мобільних, для всіх 5 генераторів PDF включно з блоками `/info/ratings` — сама генерація PDF і експорт Excel доступні лише ролям `admin` і `store` через `canGeneratePdf()`, тоді як перегляд прикріплених файлів доступний усім активним ролям).
  - `src/app/api/promos/parse-table-image/route.ts` — серверний ендпоінт (доступний виключно `admin`) для розпізнавання скріншотів таблиць через `@google/genai` (`gemini-helium`, Interactions API, `store: false`, `resolution: "high"`, сувора JSON-схема з кольорами колонок/рядків і розгортанням об'єднаних комірок; використовує лише серверну змінну `GEMINI_API_KEY`).
  - `src/app/api/search/route.ts` + `src/lib/search/global-search.ts` — захищений серверний ендпоінт глобального пошуку (`GET /api/search?q=...`) на базі реєстру провайдерів `SEARCH_PROVIDERS` (ЕКТА сервіс, Гарантійний захист SES, Excel-прайси по моделях, Налаштування смартфонів, Акції та промо, Таблиця акцій, Інструкції, Документи та бланки, Мотивації, Рейтинги магазину, Користувачі/Працівники) із дотриманням RLS, ролей, прихованих розділів меню та deep-link переходами (`?q=`, `?package=`, `?item=`, `?sheet=`, `?store=`).
  - `src/app/(app)/` — захищена зона основного додатку (робоча область `AppShell` на повну ширину):
    - `src/app/(app)/layout.tsx` викликає `requireActiveUser()` і зчитує cookie `sidebar_state` (обгорнуто в `<Suspense>` для сумісності з `cacheComponents: true`) та рендерить адаптивний `AppShell`.
    - Головна сторінка (`/`, `src/lib/dashboard/load-dashboard.ts`, `src/app/(app)/dashboard-actions.ts`, `src/components/dashboard/*`) — щоденний рольовий дашборд: окреме подання для `employee` (особистий план, денні цілі 100%/110%, прихована ЗП `•••••• грн` із кнопкою-оком, особистий NPS/ПЛ, активні мотивації, акції на сьогодні, дні народження колег без року народження, швидкий доступ), для `store` (KPI магазину, прихована ЗП ДМ, таблиця «Команда сьогодні», мотивації, акції, дні народження) та для `admin` із перемикачем **`Огляд мережі` | `Мій магазин`** (план мережі, NPS `Protoria` й регіонів, «ТОП-5 магазинів» і «Потребують уваги»), а також віджет «Фокус дня / Оголошення» (`dashboard_announcements`).
    - Єдиний рольовий інтерфейс на базі `shadcn/ui` Sidebar (`variant="inset"` + `collapsible="icon"` — гібрид `sidebar-08` і `sidebar-07`):
      - `src/config/navigation.ts` описує групи та дерево пунктів (`NavGroup` / `NavItem` / `NavSubItem`); пункти з підпунктами рендеряться як випадаючий список (`Collapsible` у розгорнутому стані / `DropdownMenu` у згорнутому режимі іконок), а пункти без підпунктів — як прямі переходи; для групи «База знань» адміністратор може через `ManageNavigationDialog` у сайдбарі перейменовувати розділи/підпункти (назви синхронізуються в сайдбарі, `Breadcrumb`, `SearchCommand` і заголовках `<h1>` сторінок) та тимчасово приховувати їх від звичайних ролей із серверною перевіркою `requireKnowledgeItemAccess()` (`src/lib/navigation/server.ts`);
      - у `SidebarFooter` блок профілю (аватар з ініціалами, ім'я, пошта, іконка налаштувань) веде напряму в `/settings`;
      - у секції **«База знань»** реалізуються типізовані сторінки-каркаси розділу **«Сервіси SES»**:
        - **«Гарантійний захист SES»** (`/services/warranty`): калькулятор вартості пристрою, послуги з відсотком або фіксованим прайс-листом по моделях (`/services/warranty/[id]/price-list` із динамічним імпортом `.xlsx`/`.xls`/`.csv` через SheetJS і миттєвим пошуком), перемикач «Список / Плитки 2|3|4», Drag & Drop сортування за кнопку-ручку для адміна на `@dnd-kit`, файли-пам'ятки з переглядачем `FileViewerDialog` та генератор PDF-буклета з QR-кодом, автозаповненням і живим перемикачем `A4` / `A5` 2-up під двосторонній друк (`src/lib/pdf/warranty-booklet.ts` на базі `pdfmake` + `pdf-lib`);
        - **«Налаштування смартфонів»** (`/services/setup`): динамічна порівняльна матриця пакетів (`setup_packages`) і робіт (`setup_tasks`) зі sticky-колонкою робіт та адаптивною шириною «Опису дій» під 3–8+ пакетів (а на смартфонах `< md` — картковий режим із горизонтальною стрічкою пакетів, 1-тап чіпами та перемикачем `Картки / Таблиця`), 1-клік перемиканням галочок, Drag & Drop сортуванням, масовою очисткою робіт/пакетів та клієнтським генератором PDF (`src/lib/pdf/smartphone-setup-pdf.ts`) у світлому стилі для друку з живими перемикачами `A4`/`A5` (2-up), `Альбомна`/`Книжкова`, «Інструкція» та «І без опису» прямо у вбудованому `FilePreviewModal`;
        - **«ЕКТА сервіс»** (`/services/ekta`): акордеони-групи сервісів (`ekta_service_groups`) на всю ширину екрана з таблицями позицій (`ekta_services`: код товару, найменування, ціна; на `< sm` — компактний 2-рядковий список без горизонтального скролу), необов'язковими файлами регламенту робіт через `StorageProvider` (відкриття по кліку на бейдж «Регламент» у `FilePreviewModal`), пошуком, Drag & Drop груп і рядків, масовою очисткою та генератором PDF-прайс-листа (`src/lib/pdf/ekta-pricelist-pdf.ts`) по одній групі або всіх активних сервісах (`A4`/`A5`, `Книжкова`/`Альбомна`);
      - у секції **«База знань»** також реалізується розділ **«Інформація»**:
        - **«Акції та промо»** (`/info/promos`): акордеон-картки акцій (`promos`) із адмін-довідником категорій (`promo_categories`), автоматичними статусами (`Активна` / `Запланована` / `Завершена` за датою `Europe/Kyiv`), фільтрами статусу й категорій (`AppSelect`), алфавітним сортуванням за замовчуванням, пошуком із `<mark>`, масовим очищенням відфільтрованих акцій, багаторазовими вкладеннями (`promo_files`: PDF, фото/скріншоти включно зі вставкою `Ctrl+V`, Word, Excel/CSV із вбудованим переглядом) та щільним masonry PDF-генератором (`src/lib/pdf/promos-pdf.ts`: `1–3` колонки, `A4`/`A5`, орієнтація, фото в картках, пронумеровані Excel- і PDF-додатки, наскрізна нумерація сторінок);
        - **«Таблиця акцій»** (`/info/promos/table`, перехід кнопкою з `/info/promos` — прихованою від не-адмінів, коли немає заповнених аркушів): багатоаркушева Excel-подібна таблиця (`promo_table_sheets`, `promo_table_rows`) з імпортом із 1–10 скріншотів через AI Vision (`↓ Вниз` / `→ Вправо`, `Додати рядки` / `Додати колонки`, авто-дедуплікація стиків, склеювання «Оригіналу») або з Excel/CSV, інтерактивним прев'ю-редактором, автоматичним об'єднанням `rowSpan`, закріпленням колонки `Модель`, адаптивними кольорами колонок/рядків, наскрізним `hover` рядка та пошуком по аркушу або по всіх аркушах;
        - **«Інструкції»** (`/info/instructions`), **«Документи та бланки»** (`/info/documents`) та **«Мотивації»** (`/info/motivations`): табличні бібліотеки файлів (`1 запис = 1 файл`, побудовані на спільних компонентах `src/components/knowledge/file-library-*` із окремими таблицями БД `instruction_categories`/`instructions`, `document_categories`/`documents` та `motivations` у режимі без категорій `enableCategories = false`) із вертикальними розділювачами колонок, сортуванням за кліком по заголовках (за замовчуванням `А → Я`), адаптивними картками для мобільних, пошуком із `<mark>`, опціональним фільтром за категорією (`AppSelect`), вбудованим переглядом у `FilePreviewModal`, пакетним завантаженням до 15 файлів (і вставкою `Ctrl+V`), заміною файлів і масовим очищенням відфільтрованого списку;
        - **«Рейтинги магазину»** (`/info/ratings`): спільні мережеві зрізи (тижневі + «Підсумок місяця» + кнопка «Закрити місяць» з перенесенням у незмінний архів `closedMonths` і серверним захистом від редагування `assertPeriodMonthOpen`), автоматичний підрахунок календарних і повних відпрацьованих днів (`computeAutoMonthDays`: `сьогодні - 1` на ранок за Києвом), старт нового робочого місяця безпосередньо з внесення/імпорту плану, згортані блоки огляду мережі (`collapsible-section.tsx` із `localStorage` через `useSyncExternalStore`) та зведений блок KPI мережі, налаштовуваний зважений **«Загальний рейтинг магазину»** (`OverallRatingConfig`, `OverallRatingSettingsDialog`), мережеві таблиці зі sticky-шапкою й закріпленими лівими колонками `#` та `Магазин`/`Працівник`, фільтром `Усі / Підключені` та винесеними наперед колонками виконання плану (`Оборот` + планові категорії у `%` і `грн`), деталізований блок NPS та програми лояльності з точністю до сотих і 2-колірними редагованими порогами (`90% / 90% / 20%`, база проникнення — чеки з ПЛ), автоімпорт 1–2 мережевих Excel-файлів (`src/lib/ratings/network-nps-parser.ts`: усі 29 магазинів + 3 регіони + `Protoria`, склеювання за `(місто, номер)`, прив'язка `store_profiles` із `storeReportAliases`), модуль **«Виконання плану продажів та ЗП»** (`StorePlanBoard`, `src/lib/ratings/sales-plan-excel-parser.ts`, стилізований експорт 2-аркушевого `.xlsx` із живими формулами `src/lib/ratings/sales-plan-excel-export.ts` на базі `exceljs`, єдине вікно «План і частки» `EditStorePlanDialog`, довідник категорій і підкатегорій оплати `ManagePlanCategoriesDialog`, `SalarySettingsDialog`, `AllocateEmployeePlanDialog`: помісячні частки планових категорій, підкатегорії оплати через `parent_category_id` на кшталт «Смартфони преміум» у складі «Основного товару» з окремим % ДЗП і спільним коефіцієнтом `K`, облік зайнятості при оформленні `100%/75%/50%/25%` і статусу «Парт-таймер» із фіксованим `K = 1,0` для ДЗП, Excel-імпорт планів, денні цілі до `100%` і `110%`, канали УТ + Бопіс із авто-сумуванням на магазин, `Факт частка, %` лише для Аксесуарів і Послуг, прогноз виконання, розрахунок чистої ЗП для продавців і ДМ із гнучкими ставками/ДЗП/Бопіс/податком/шкалою `K`, кольорові пороги `<90% / 90–100% / ≥100%`), **окремі PDF-генератори для всіх 12 блоків сторінки** (`src/lib/pdf/ratings-pdf.ts`, `RatingsPdfPreviewDialog`: `A4`/`A5 2-up`, `Книжкова`/`Альбомна`, перемикач колонок ЗП у плані, доступ для `admin`/`store`), 3-режимна RLS-видимість (`none` / `store` / `network`) із серверними знеособленими агрегатами для точності плану працівника у режимі `none` та повним переглядом таблиці магазину для `employee` при увімкненій видимості колег (`Лише я / Уся таблиця магазину`), підтримка суміщеної ролі «адмін + працівник магазину», делегування ролі `store` редагувати розподіл плану, факт УТ/Бопіс, KPI, мотивації та особистий NPS своїх працівників, модуль **«Додаткові мотивації»** (`src/lib/ratings/network-motivations-parser.ts`, `ImportMotivationsDialog`, `ManageMotivationBoardDialog`, `network-motivations-section.tsx`, `MotivationConstructorDialog`, `MotivationSalesEntryDialog`, `motivation-programs-section.tsx`: універсальний Excel-імпорт довільних таблиць і паралельних блоків, вставка `Ctrl+V`, 3 аудиторії `Продавці / Директори ДМ / Магазини`, сувора RLS-приватність і знеособлений орієнтир `ТОП-N`, а також покроковий Конструктор мережевих і внутрішніх магазинних мотивацій із помодельними преміями, автоконкурсами за частками/KPI, цілями, режимом податків до/після та самовнесенням продажів працівниками), а також вкладка **«Історія»** (`ratings-history-view.tsx`) із повним read-only звітом закритого архівного місяця, окремим експортом PDF/Excel, помісячним SVG-графіком тренду, таблицею всіх показників, плану й мотивацій та адмін-інструментом очищення історії (по місяцю, за період або повністю);
      - для ролі `store` доступна секція **«Мій магазин»** (`/store/employees` — перегляд своїх працівників і їхніх замовлень);
      - для ролі `admin` доступна секція **«Адміністрування»** (`/admin/users`).
    - `/settings` — сторінка налаштувань для всіх ролей: розширений перегляд профілю (поля магазину або працівника), список власних замовлень для працівників, вибір теми (Світла / Темна / Системна), зміна пароля та вихід.
    - На екранах `md+` контент відображається в закругленій панелі `SidebarInset` із хедером (`SidebarTrigger`, `Breadcrumb`, глобальний пошук `SearchCommand` за `Ctrl+K` із живими результатами `/api/search` та deep-link переходами, бейдж ролі), а сайдбар згортається в компактну колонку іконок (`Ctrl+B` / `Cmd+B` або `SidebarRail`); на мобільних — відкривається анімований `Sheet`, а пошук доступний у 1 тап через іконку лупи в хедері.

### Дизайн-система та анімації
- Базується на `shadcn/ui` (стиль `new-york`, палітра `neutral`, `components.json` налаштовано під Tailwind v4) + `tw-animate-css`. Для випадаючих списків по всьому Web-додатку використовується єдиний стилізований компонент `AppSelect` (`src/components/ui/select.tsx` на базі `@radix-ui/react-dropdown-menu`).
- У `src/app/globals.css` оголошено `@custom-variant dark (&:is(.dark *));`, класи плавної появи (`animate-page-enter`, `animate-card-enter`) та глобальну підтримку `@media (prefers-reduced-motion: reduce)`.
- Кольорові змінні `:root` та `.dark` синхронізовані з `packages/shared/src/config/theme-tokens.ts`.

### Інтеграція Supabase (SSR + Admin Server Actions)
- `src/lib/supabase/env.ts` — перевірка публічних (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) і серверного (`SUPABASE_SECRET_KEY`) ключів.
- `src/lib/supabase/client.ts` — браузерний клієнт (`createBrowserClient`).
- `src/lib/supabase/server.ts` — серверний клієнт (`createServerClient` із `await cookies()`).
- `src/lib/supabase/admin.ts` — серверний клієнт із `SUPABASE_SECRET_KEY` (`persistSession: false`) виключно для захищених адмін-операцій (`createUser`, `getUserById`, `updateUserById`: зміна email із `email_confirm: true`, `user_metadata`, `app_metadata`, `ban_duration`).
- `src/lib/supabase/auth.ts` — серверні гарди `getCurrentUserProfile()`, `requireActiveUser()`, `requireAdmin()` на базі `supabase.auth.getClaims()`.
- `src/lib/supabase/proxy.ts` + `src/proxy.ts` — Next.js 16 Proxy: оновлює сесію через `getClaims()`, прокидає cache-headers проти кешування сесії CDN, перенаправляє неавторизованих на `/login`, а авторизованих із `/login` одразу в `/`.

---

## 3. Android-додаток (`apps/mobile`)

### Чому Expo CNG (Development Build)
- Проєкт налаштовано з `expo-dev-client` і `app.json` (`android.package: "com.seshelper.app"`).
- Папки `android/` та `ios/` генеруються командою `npx expo prebuild` (Continuous Native Generation) і **не комітяться** в репозиторій.
- Це дозволяє підключати будь-які нативні Android-модулі (нативний перегляд PDF, SQLite FTS5, фонове кешування файлів) без ручного супроводу Gradle.

### UI та синхронізація дизайну з Web
- `NativeWind v4` + `tailwind.config.js` + `src/global.css` використовують ті самі семантичні змінні (`background`, `foreground`, `card`, `muted`, `primary`, `border`, `destructive`) і ті самі значення Light/Dark, що й `shadcn/ui` у Web.
- Стартові компоненти у `src/components/ui/` побудовані за патерном **React Native Reusables** (`cn()` + `class-variance-authority`).

### Запланована архітектура нативного PDF та офлайн-режиму
Коли перейдемо до активної розробки Android-версії:
1. **Нативний перегляд PDF:**
   - Встановлення `react-native-pdf`, `react-native-blob-util` (або `expo-file-system`) та їхніх config plugins (`@config-plugins/react-native-pdf`, `@config-plugins/react-native-blob-util`) у `app.json`.
   - Збірка локального Development Build (`npx expo prebuild --clean` → `npx expo run:android`) або хмарного через EAS Build.
   - Підтримка відкриття локально закешованих PDF без інтернету.
2. **Офлайн-доступ і локальний пошук:**
   - Локальна база `expo-sqlite` для кешування статей, категорій, тегів та метаданих файлів.
   - Повнотекстовий офлайн-пошук через **SQLite FTS5** (дзеркало серверного PostgreSQL FTS).
   - Локальний файловий кеш (`expo-file-system`) для збереження PDF, зображень і документів на пристрої з відстеженням версій (`updated_at` / хеш).

---

## 4. База даних, ролі та пошук (Supabase PostgreSQL)

- **Проєкт Supabase:** `ses-helper` (`eu-central-1`, організація `MDukhnych`). Міграції зберігаються в `supabase/migrations/`.
- **Автентифікація:** Supabase Auth (вхід лише Email + Пароль, публічна реєстрація вимкнена, відновлення пароля через `/forgot-password` → `/auth/callback` → `/reset-password`). Сесія зберігається в cookies (Web) і `AsyncStorage` (Android).
- **Модель користувачів і ролей (RBAC, нормалізована 1:1 схема):**
  - `public.profiles` — спільна базова таблиця облікових записів (`id`, `email`, кешоване `full_name`, `role`: `admin | store | employee`, `is_active`).
  - `public.store_profiles` — дані магазинів (`profile_id`, `store_name`, `work_phone`, `corporate_phone`, `address`, `opened_at`).
  - `public.positions` — довідник посад працівників (`id`, унікальна `name`), яким керує `admin` на `/admin/users`.
  - `public.employee_profiles` — дані працівників (`employee` та `admin`: `profile_id`, `last_name`, `first_name`, `phone`, `birth_date`, `hired_at`, `store_id` → `store_profiles`, `position_id` → `positions`, `residential_address`, `employment_rate`, `is_part_time`).
  - `public.orders` — базова таблиця замовлень працівників (`id`, `order_number`, `title`, `status`, `employee_id` → `employee_profiles`, `store_id` → `store_profiles`).
  - `public.warranty_protections` — послуги розділу «Гарантійний захист SES» (`id`, `name`, `pricing_type`: `'percent' | 'price_list'`, `percent numeric(5,2)` nullable, `description`, `term`, `claims_limit`, `memo_file_id` → `stored_files`, `sort_order`, `is_active`).
  - `public.warranty_price_lists` та `public.warranty_price_list_rows` — динамічна структура колонок і рядки прайс-листа по моделях, імпортовані з Excel (`ON DELETE CASCADE` на `warranty_protections`, пошуковий текст `search_text`).
  - `public.setup_packages`, `public.setup_tasks` та `public.setup_package_tasks` — динамічні пакети (колонки матриці), пункти робіт з покроковим описом дій та зв'язки «пакет ↔ робота» (`ON DELETE CASCADE`) для сторінки «Налаштування смартфонів».
  - `public.ekta_service_groups` та `public.ekta_services` — групи-акордеони та позиції послуг (`product_code`, `name`, `price`, `regulation_file_id` → `stored_files`, `ON DELETE CASCADE`) для сторінки «ЕКТА сервіс».
  - `public.promo_categories`, `public.promos` та `public.promo_files` — довідник категорій, акції з періодом дії (`starts_at`, `ends_at`) і описом та множинні прикріплені файли (`file_id` → `stored_files`, `ON DELETE CASCADE`) для сторінки «Акції та промо».
  - `public.promo_table_sheets` та `public.promo_table_rows` — аркуші загальної таблиці акцій (`columns`, `column_styles`, `source_file_id` → `stored_files`, `sort_order`) та їхні рядки (`cells`, `row_color`, `search_text`, `ON DELETE CASCADE`) для `/info/promos/table`.
  - `public.instruction_categories` та `public.instructions` — довідник категорій і таблиця файлів інструкцій (`title`, `category_id`, `notes`, `file_id` → `stored_files`, `is_active`) для `/info/instructions`.
  - `public.document_categories` та `public.documents` — довідник категорій і таблиця файлів документів і бланків (`title`, `category_id`, `notes`, `file_id` → `stored_files`, `is_active`) для `/info/documents`.
  - `public.motivations` — таблиця файлів діючих мотивацій без категорій (`title`, `notes`, `file_id` → `stored_files`, `is_active`) для `/info/motivations`.
  - `public.dashboard_announcements` — оголошення й акценти «Фокус дня» для головної сторінки (`scope: 'network' | 'store'`, `store_id`, `title`, `body`, `priority`, `starts_at`, `ends_at`, `is_pinned`, `is_active`).
  - `public.rating_metrics`, `public.rating_snapshots`, `public.rating_values`, `public.rating_motivations`, `public.rating_motivation_boards`, `public.rating_motivation_entries`, `public.rating_motivation_programs`, `public.rating_motivation_program_logs`, `public.rating_nps_entries`, `public.rating_network_nps_entries`, `public.rating_plan_categories` (із `parent_category_id` для підкатегорій оплати), `public.rating_monthly_plan_shares`, `public.rating_store_plans`, `public.rating_employee_plan_allocations` та `public.rating_plan_actuals` — довідник KPI, зрізи по датах і місяцях (`worked_days`), показники, локальні та динамічні мережеві мотивації (`columns`/`cells jsonb`, 3 аудиторії `employee | dm | store`, знеособлений поріг `ТОП-N`), деталізований NPS + ПЛ (магазини та працівники), зведена мережева таблиця всіх магазинів, регіонів і `Protoria`, а також категорії та підкатегорії плану, помісячні частки, місячні плани магазинів (`days_in_month`), розподіл плану за днями/ставкою/посадою (`salary_tier`) і фактичні продажі по каналах УТ (`actual_amount`) + Бопіс (`bopis_amount`) для `/info/ratings`.
  - `public.stored_files` — універсальна таблиця метаданих збережених файлів (`storage_provider`, `storage_bucket`, `storage_key`, `original_name`, `mime_type`, `size_bytes`, `uploaded_by`) із приватним бакетом Supabase Storage `knowledge-files` (до 20 МБ; PDF, PNG, JPG, WebP, DOC, DOCX, XLS, XLSX, CSV).
  - `public.app_page_settings` — універсальна таблиця налаштувань сторінок (`page_key`, `settings jsonb`: `warranty_protections`, `warranty_booklet`, `smartphone_setup`, `navigation_customization` та `store_ratings`).
- **Деактивація користувачів:** поле `is_active` у `public.profiles` + бан у Supabase Auth (`ban_duration: '876000h'`) + серверна перевірка в `requireActiveUser()`.
- **RLS і приватні функції:** усі таблиці `public` та бакет `knowledge-files` захищені RLS (`TO authenticated`, доступ для `anon` відкликано). Тригер `private.handle_new_user()` (бере роль лише з `raw_app_meta_data`) та helper-функції `private.is_active_user()`, `private.is_active_admin()`, `private.is_active_store()`, `private.is_employee_of_current_store()`, `private.current_user_store_id()`, `private.can_read_stored_file()`, `private.can_read_warranty()`, `private.get_store_ratings_visibility()`, `private.get_rating_snapshot_store_id()`, `private.get_employee_store_id()` винесено в неекспоновану схему `private`.
- **Повнотекстовий пошук (наступний етап):** вбудований PostgreSQL Full-Text Search (`tsvector` + GIN-індекс + `pg_trgm`).
- **Типізація БД:** автогенерований файл `packages/shared/src/types/database.ts`.

---

## 5. Файлове сховище та план міграції на Cloudflare R2

### Поточна схема (старт)
- Використовується **Supabase Storage** через `SupabaseStorageProvider` (`packages/shared/src/storage/supabase-provider.ts`).
- Компоненти Web та Android працюють лише через інтерфейс `StorageProvider` (`upload`, `getSignedUrl`, `getPublicUrl`, `delete`).
- Кожен файл у БД матиме запис формату `StoredFileMeta`:
  - `storage_provider`: `'supabase' | 'r2'`
  - `storage_bucket`: назва бакета
  - `storage_key`: відносний шлях об'єкта

### План швидкого переїзду на Cloudflare R2 (без простою)
Оскільки на Free-плані Supabase ліміт Storage (1 ГБ) та Egress (10 ГБ/міс) є спільними на всю організацію, при зростанні обсягу PDF/фото/відео виконується перехід на Cloudflare R2 (10 ГБ безкоштовно, \$0 за egress):

1. Створити бакет у Cloudflare R2 і додати серверні змінні `R2_*` у `apps/web/.env.local` (див. `.env.example`).
2. Додати `@aws-sdk/client-s3` та `@aws-sdk/s3-request-presigner` (на сервері) і завершити реалізацію `R2StorageProvider` у `packages/shared/src/storage/r2-provider.ts` (або через Next.js Route Handlers для presigned URLs, щоб R2-секрети ніколи не потрапляли у браузер чи Android).
3. Перемкнути `NEXT_PUBLIC_STORAGE_PROVIDER=r2` для всіх нових завантажень.
4. Старі файли зі значенням `storage_provider = 'supabase'` продовжують коректно відкриватись паралельно; за потреби вони переносяться одноразовим S3-скриптом у R2 з оновленням `storage_provider = 'r2'` у БД.
