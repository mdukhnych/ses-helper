# Прогрес та дорожня карта — SES-helper

> **Останнє оновлення:** 2026-12-31
> **Поточний етап:** `v0.12.0` — Підпункт «Інформація» → «Рейтинги магазину» (`/info/ratings`): спільні зрізи, NPS + ПЛ, мережевий автоімпорт 2 Excel-файлів, права магазинів та вкладка «Історія»

---

## Поточний стан модулів

| Модуль | Статус | Короткий опис |
| :--- | :--- | :--- |
| Корінь монорепозиторію | Готово | `npm workspaces`, `.gitignore`, `.editorconfig`, `git` (`main`) |
| `supabase/migrations/` | Готово (Users + Services + Setup + EKTA + Promos + Promo Tables + Instructions + Documents + Store Ratings + Files) | Проєкт `ses-helper` (`eu-central-1`), таблиці `profiles`, `store_profiles`, `employee_profiles`, `positions`, `orders`, `warranty_protections`, `warranty_price_lists`, `warranty_price_list_rows`, `setup_packages`, `setup_tasks`, `setup_package_tasks`, `ekta_service_groups`, `ekta_services`, `promo_categories`, `promos`, `promo_files`, `promo_table_sheets`, `promo_table_rows`, `instruction_categories`, `instructions`, `document_categories`, `documents`, `rating_metrics`, `rating_snapshots`, `rating_values`, `rating_motivations`, `rating_nps_entries`, `rating_network_nps_entries`, `app_page_settings`, `stored_files`, приватний бакет `knowledge-files`, `private` RLS-хелпери, Security & Performance Advisors: 0 попереджень по таблицях/RLS/Storage |
| `packages/shared` | Готово | Типи користувачів, сервісів, акцій, бібліотеки файлів та рейтингів (`RatingMetric`, `RatingSnapshot`, `RatingValue`, `RatingMotivation`, `RatingNpsEntry`, `RatingNetworkNpsEntry`, `StoreRatingsSettings`, `NpsThresholds`, `computeNpsMetrics`, `normalizeNetworkNpsRowIdentity`, `pickCanonicalNetworkSliceDate`), `canGeneratePdf`, `NavigationCustomization`, `GlobalSearchResultItem`, `StoredFileMeta`, формули, валідатори файлів, автогенеровані типи `Database`, `StorageProvider`, токени Light/Dark |
| `apps/web` | Готово (Auth + Users + Services + Info/Promos + Promo Table AI + Instructions + Documents + Store Ratings + Global Search + Mobile Web) | Next.js 16 App Router, `(auth)` і `(app)` з комплексною мобільною адаптацією, керування розділами «Бази знань» (`ManageNavigationDialog`), глобальний пошук `GET /api/search` + `Ctrl+K` (включно з акціями, таблицею акцій, інструкціями, документами та рейтингами), єдиний `AppSelect`, `/services/warranty` (+ `/[id]/price-list`), `/services/setup`, `/services/ekta`, `/info/promos` (+ `/info/promos/table` з AI-парсером), `/info/instructions`, `/info/documents`, `/info/ratings` (мережеві зрізи, NPS + ПЛ до сотих, автоімпорт 2 Excel-файлів, права `store` на своїх працівників, вкладка «Історія» з SVG-графіком та «Закрити місяць»), `/api/files/[id]` (+ `FilePreviewModal` і ліва панель налаштувань PDF для `admin`/`store`), `/settings`, `/admin/users`, `/store/employees`, сайдбар `inset`+`icon` |
| `apps/mobile` | Каркас + `.env` | Expo SDK 58 (CNG / `expo-dev-client`), NativeWind v4 (синхронізовано світлі токени), підключено локальний `.env` до проєкту Supabase (екран входу адаптуємо на етапі Android) |
| Документація (`AGENTS.md`, `docs/`) | Актуально | Повна документація, ADR-001..ADR-010, конвенції безпеки та чекліст коміту |

---

## Журнал виконаних етапів

### 2026-12-31 — Підпункт «Інформація» → «Рейтинги магазину» (`/info/ratings`, `v0.12.0`)
- **БД та RLS (`20261230000004_add_store_ratings.sql`, `20261230000005_add_rating_nps.sql`, `20261230000006_add_network_nps_benchmarks.sql`, `20261230000007_allow_store_edit_own_ratings.sql`):**
  - створено таблиці `public.rating_metrics` (гнучкий довідник KPI), `public.rating_snapshots` (тижневі/довільні зрізи + позначка `is_monthly_summary`), `public.rating_values` (KPI магазинів і працівників із планом і фактом), `public.rating_motivations` (приватні результати мотивацій), `public.rating_nps_entries` (усі чеки, чеки з ПЛ, оцінки `9–10 / 7–8 / 0–6`, опціональні ручні `%`-перевизначення) та `public.rating_network_nps_entries` (повна мережева таблиця всіх 29 магазинів + 3 регіони + `Protoria`, унікальний ключ `(period_month, snapshot_date, canonical_key)`);
  - додано приватні хелпери `private.get_store_ratings_visibility()`, `private.get_rating_snapshot_store_id(uuid)` та `private.get_employee_store_id(uuid)`;
  - реалізовано 3-режимну RLS-видимість (`none` за замовчуванням / `store` / `network`) із повною приватністю особистих мотивацій і без витоку PII (у `page.tsx` для колег/мережі завантажуються лише не-PII імена/посади для дозволених RLS ID);
  - налаштовано розподіл прав запису: `admin` керує спільними зрізами, довідником KPI, порогами NPS, видимістю, мережевим імпортом і офіційним NPS магазинів; `store` може редагувати KPI, мотивації та **особистий NPS лише своїх працівників** (`employee_id IS NOT NULL`, без доступу до офіційного NPS самого магазину); `employee` — лише перегляд. Security & Performance Advisors: 0 попереджень.
- **Спільні типи та формули (`@ses-helper/shared`):**
  - перегенеровано `database.ts`, створено `packages/shared/src/types/ratings.ts` (`computeNpsMetrics` з точністю до сотих, 2-колірною перевіркою порогів за замовчуванням `NPS ≥ 90%`, `Доля ПЛ ≥ 90%`, `Проникнення ≥ 20%` із базою `loyalty_checks` (`Всі оцінки ÷ Чеки з КЛ`), `parseStoreRatingsSettings` із `storeReportAliases`, `normalizeNetworkNpsRowIdentity` для склеювання назв магазинів за `(місто, номер)`, `pickDefaultSnapshotForMonth`, `pickCanonicalNetworkSliceDate`), додано `"ratings"` у `search.ts`.
- **Автоімпорт 2 Excel-файлів мережі (`apps/web/src/lib/ratings/network-nps-parser.ts` + `network-nps-import-dialog.tsx`):**
  - парсер автоматично розпізнає файли НПС (`Рейтинг`, ігнорує `Відгуки`) і КЛ (`Лист1`, ігнорує `Sheet1` і порожні рядки), вираховує нейтральні `7–8`, визначає регіон кожного магазину за формулами `=SUM(...)`, склеює всі 29 магазинів + 3 регіони + `Protoria` і прив'язує підключені `store_profiles`;
  - підтримується завантаження обох файлів разом або по черзі (м'яке злиття в поточний активний зріз без затирання іншого звіту), інтерактивне прев'ю з фільтрами (`Усі / Підключені / Нижче порогу`) і ручним редагуванням прив'язок (`storeReportAliases`).
- **Сторінка `/info/ratings` (`page.tsx`, `actions.ts`, `ratings-view.tsx`, `ratings-history-view.tsx`, `nps-summary-cards.tsx`, діалоги):**
  - **для `admin`:** спільні мережеві зрізи (`createNetworkSliceAction`, `updateNetworkSliceAction`, `deleteNetworkSliceAction`), чиста шапка (`Показники` + `+ Новий зріз`), огляд мережі (`Protoria` + інтерактивні картки 3 регіонів + рейтинг усіх 29 магазинів із NPS-кнопками `Пороги NPS` / `Автоімпорт NPS + ПЛ`), drill-down у будь-який підключений магазин (`← До огляду мережі` + перемикач магазинів) і кнопка **`Закрити місяць`** (`closeRatingMonthAction` фіксує підсумок місяця й очищає проміжні тижневі зрізи);
  - **для `store` і `employee`:** перегляд свого магазину (для `employee` — виділений особистий блок NPS/KPI/мотивацій; для `store` — редагування KPI, мотивацій, імпорту таблиці та NPS своїх працівників), автоматичний показ лише підсумків за минулі місяці, вкладка «Рейтинг мережі» при режимі `network`;
  - **вкладка «Історія» (`ratings-history-view.tsx`):** помісячна історія всіх показників (NPS, ПЛ, Проникнення, усі активні KPI та підсумок мотивацій) з адаптивним SVG-графіком тренду, лінією порогу, дельтами `↑/↓` і перемикачем об'єкта за роллю.
- **Глобальний пошук (`Ctrl+K`):** додано провайдер `searchStoreRatings` (`category: "ratings"`) у `global-search.ts` і `search-command.tsx` із deep-link `/info/ratings?store=...&month=...&snapshot=...`.

### 2026-12-30 — Підпункт «Інформація» → «Документи та бланки» (`/info/documents`) і спільна файлова бібліотека (`v0.11.0`)
- **БД та RLS (`supabase/migrations/20261230000003_add_documents.sql`):**
  - створено окремі таблиці `public.document_categories` (6 стартових категорій: *Заяви та бланки*, *Трейд-ін / Викуп*, *Гарантія та повернення*, *Каса та чеки*, *Кредит / Оплата частинами*, *Загальні*) та `public.documents` (`title`, `category_id`, `notes`, `file_id` → `stored_files`, `is_active`, аудит), індекси на всіх FK і `lower(title)`, тригери `set_updated_at`, RLS-політики (`TO authenticated`, `anon` відкликано);
  - оновлено `private.can_read_stored_file()` для захисту файлів прихованих документів (`is_active = false`) від не-адмінів; Security & Performance Advisors: 0 попереджень.
- **Спільні типи (`@ses-helper/shared`):**
  - перегенеровано `database.ts`, винесено узагальнені типи `FileLibraryCategory`, `FileLibraryItem`, `FileLibrarySortField`, `FileLibrarySortDirection`, `FileLibraryFileKind` у `packages/shared/src/types/file-library.ts` (з аліасами для інструкцій і документів у `instructions.ts`), додано `"documents"` у `search.ts` і `buildDocumentFileStorageKey()` у `storage.ts`.
- **Спільна файлова бібліотека та сторінка `/info/documents`:**
  - винесено перевикористовувані компоненти `apps/web/src/components/knowledge/` (`file-library-types.ts`, `file-library-view.tsx`, `file-library-form-dialog.tsx`, `file-library-categories-dialog.tsx`) і переведено `/info/instructions` на них без дублювання UI-коду;
  - додано підпункт **«Документи та бланки»** (`id: "info-documents"`) у розділі **«Інформація»** (`navigation.ts`) та створено `/info/documents` (`page.tsx`, `documents-view.tsx`, `actions.ts`) із повним функціоналом (таблиця з розділеними колонками, сортування за алфавітом і кліком по заголовках, пошук із `<mark>`, фільтр категорій, `FilePreviewModal`, пакетне завантаження до 15 файлів + `Ctrl+V`, редагування/заміна файлу, масове очищення «Очистити (N)»).
- **Глобальний пошук (`Ctrl+K`):** додано провайдер `searchDocuments` (`category: "documents"`) у `global-search.ts` і `search-command.tsx` із deep-link `/info/documents?item=<id>`.

### 2026-12-30 — Підпункт «Інформація» → «Інструкції» (`/info/instructions`, `v0.10.0`)
- **БД та RLS (`supabase/migrations/20261230000002_add_instructions.sql`):**
  - створено таблиці `public.instruction_categories` (довідник із 6 стартовими категоріями) та `public.instructions` (`title`, `category_id`, `notes`, `file_id` → `stored_files`, `is_active`, аудит), індекси на всіх FK і `lower(title)`, тригери `set_updated_at`, RLS-політики (`TO authenticated`, `anon` відкликано);
  - оновлено `private.can_read_stored_file()`, щоб файли прихованих (`is_active = false`) інструкцій не читалися не-адмінами; Security & Performance Advisors: 0 попереджень.
- **Спільні типи (`@ses-helper/shared`):**
  - перегенеровано `database.ts`, створено `packages/shared/src/types/instructions.ts` (`InstructionCategory`, `InstructionItem`, `InstructionSortField`, `InstructionSortDirection`, `InstructionFileKind`, `getInstructionFileCategory`, `getInstructionFileFormatLabel`), додано `"instructions"` у `search.ts` і `buildInstructionFileStorageKey()` у `storage.ts`.
- **Сторінка `/info/instructions` (`page.tsx`, `actions.ts`, `instructions-view.tsx`, `instruction-form-dialog.tsx`, `manage-instruction-categories-dialog.tsx`):**
  - додано підпункт **«Інструкції»** (`id: "info-instructions"`) у розділі **«Інформація»** (`navigation.ts`, підтримує перейменування й приховування адміном);
  - реалізовано сортовану таблицю з вертикальними розділювачами колонок (**Назва (+ коротка примітка) | Категорія | Файл | Оновлено | Дії**) для десктопа та адаптивні картки для мобільних; сортування за замовчуванням за алфавітом (`А → Я`), перемикання кліком по заголовках колонок;
  - пошук із підсвіткою `<mark>` та фільтр за категорією (`AppSelect`), вбудований перегляд файлів у `FilePreviewModal` (PDF, зображення, Excel/CSV) і завантаження;
  - адмін-функціонал: керування категоріями, додавання 1 файлу або **пакетне завантаження до 15 файлів** за раз (із редагуванням назв і вставкою скріншота `Ctrl+V`), редагування та заміна файлу (зі стиранням старого зі Storage), приховування/показ, видалення й масове очищення відфільтрованих інструкцій «Очистити (N)».
- **Глобальний пошук (`Ctrl+K`):** додано провайдер `searchInstructions` (`category: "instructions"`) у `global-search.ts` і `search-command.tsx` із deep-link `/info/instructions?item=<id>`.

### 2026-12-30 — Загальна «Таблиця акцій» (`/info/promos/table`) з AI-парсером скріншотів та Excel-сіткою (`v0.9.0`)
- **БД та RLS (`20261229000002_add_promo_tables.sql`, `20261230000001_add_promo_table_styles.sql`):**
  - створено таблиці `public.promo_table_sheets` (аркуші, `columns`, `column_styles jsonb`, `row_count`, опціональний `source_file_id` → `stored_files`, `sort_order`) та `public.promo_table_rows` (`sheet_id` `ON DELETE CASCADE`, `row_index`, `cells`, `row_color`, `search_text`), індекси, тригери `set_updated_at` і RLS-політики (`TO authenticated`, запис лише для `admin`); Security & Performance Advisors: 0 попереджень.
- **Серверний AI-парсер скріншотів (`POST /api/promos/parse-table-image`):**
  - встановлено офіційний SDK `@google/genai@3.12.0` у `@ses-helper/web`, задокументовано серверну змінну `GEMINI_API_KEY` у `apps/web/.env.example`;
  - ендпоінт доступний виключно `admin` і викликається лише при розпізнаванні скріншота (`gemini-helium`, Interactions API, `store: false`, `resolution: "high"`, сувора JSON-схема): витягує колонки, рядки, кольори шапки/стовпців (`columnStyles`) і підсвітку рядків (`rowColors`), пропускає порожні колонки-роздільники та розгортає об'єднані комірки у всі відповідні рядки.
- **Сторінка `/info/promos/table` (`page.tsx`, `actions.ts`, `promo-table-view.tsx`, `promo-table-import-dialog.tsx`):**
  - додано кнопку **«Таблиця акцій»** на `/info/promos` (показується адміну завжди, а `store`/`employee` — лише коли є заповнені аркуші; прямий перехід на порожню сторінку для не-адмінів перенаправляє на `/info/promos`) і кнопку **«← Назад»** + хлібні крихти (`Інформація / Акції та промо / Таблиця акцій`);
  - підтримка **кількох аркушів** (вкладки, створення/перейменування/видалення/очистка, ручне редагування колонок із вибором кольорів і окремих рядків, перегляд збереженого «Оригіналу» у `FilePreviewModal`);
  - **діалог імпорту з чергою до 10 скріншотів** (`Ctrl+V`, мульти-вибір, Drag & Drop, порядок `←` `→`), перемикачем склейки **`↓ Вниз (рядки)` / `→ Вправо (колонки)`**, авто-дедуплікацією дубльованих рядків на вертикальних стиках, вирівнюванням колонок по якорю (`Модель`/`Short`) із FIFO-чергою для повторюваних моделей, режимами збереження (`Новий аркуш`, `Замінити`, `Додати рядки`, `Додати колонки`), склеюванням скріншотів у єдиний «Оригінал» на `<canvas>`, інтерактивним редагованим прев'ю та вкладкою імпорту **Excel / CSV**;
  - **Excel-відображення таблиці:** автоматичне вертикальне об'єднання (`rowSpan`) сусідніх ідентичних промо-комірок із роздільниками груп (зі збереженням повних даних у кожному рядку для пошуку), закріплення колонки **`Модель`** при горизонтальному скролі, адаптивна Light/Dark палітра кольорів колонок і рядків, виразне наскрізне підсвічування рядка при наведенні мишкою та пошук по поточному аркушу або по **усіх аркушах** одразу з `<mark>`.
- **Глобальний пошук (`Ctrl+K`):** додано провайдер `searchPromoTable` (`category: "promo_table"`) у `global-search.ts` і `search-command.tsx` із deep-link `/info/promos/table?sheet=<id>&q=<query>`.

### 2026-12-29 — Обмеження генерації PDF за ролями (`v0.8.1`)
- Додано спільний хелпер `canGeneratePdf(role)` у `packages/shared/src/types/auth.ts` (`true` лише для `admin` і `store`; обліковий запис `employee` призначений для швидкого перегляду інформації на смартфоні).
- Передано `allowPdfExport={canGeneratePdf(user.role)}` із серверних сторінок і приховано кнопки/модалки генерації PDF для ролі `employee` на всіх 4 сторінках (`/services/warranty`, `/services/setup`, `/services/ekta` включно з кнопками PDF на окремих групах, `/info/promos`), залишивши для `employee` повний доступ до перегляду та завантаження прикріплених файлів.

### 2026-12-29 — Розділ «Інформація» → «Акції та промо» (`/info/promos`), Excel-переглядач, `AppSelect` та ліва панель налаштувань PDF (`v0.8.0`)
- **БД та сховище (`supabase/migrations/20261229000001_add_promos.sql`):**
  - створено таблиці `public.promo_categories` (довідник категорій із 6 стартовими категоріями), `public.promos` (`title`, `category_id`, `description`, необов'язкові дати `starts_at`/`ends_at`, `is_active`, аудит) та `public.promo_files` (зв'язок із `stored_files`, `ON DELETE CASCADE`), індекси на всіх FK, тригери `set_updated_at`, RLS-політики (`TO authenticated`, `anon` відкликано);
  - оновлено `private.can_read_stored_file()` (заборона читання файлів прихованих акцій звичайними ролями) і розширено `allowed_mime_types` приватного бакета `knowledge-files` для Excel/CSV (`.xls`, `.xlsx`, `.csv`); Security & Performance Advisors: 0 попереджень.
- **Спільні типи (`@ses-helper/shared`):**
  - перегенеровано `database.ts`, створено `packages/shared/src/types/promos.ts` (`PromoCategory`, `PromoItem`, `PromoStatus`, `PromoSortMode`, `PromoPdfOptions`, визначення статусу за датою `Europe/Kyiv` та форматування періоду), розширено `storage.ts` (`isSpreadsheetFile`, `resolvePromoFileMimeType`, `buildPromoFileStorageKey`) і `search.ts` (`"promos"`).
- **Сторінка «Інформація» → «Акції та промо» (`/info/promos`):**
  - додано новий розділ **«Інформація»** (`id: "info"`) та підпункт **«Акції та промо»** (`id: "info-promos"`) у `navigation.ts` і глобальний пошук (`global-search.ts` + `search-command.tsx`, deep-link `/info/promos?item=<id>`);
  - реалізовано акордеон-список акцій (`page.tsx`, `actions.ts`, `promos-view.tsx`, `promo-form-dialog.tsx`, `manage-promo-categories-dialog.tsx`): автоматичні статуси (`Активна`, `Запланована`, `Завершена`), вкладки-фільтри статусу, випадаючий фільтр категорій, сортування за алфавітом за замовчуванням, пошук із підсвіткою `<mark>`, багаторазові вкладення (PDF, фото, Word, Excel/CSV) із підтримкою вставки скріншотів із буфера обміну (`Ctrl+V` і кнопка «Вставити скріншот»), адмін-довідник категорій та очищення відфільтрованого списку «Очистити (N)» разом із файлами в Storage;
  - реалізовано клієнтський генератор PDF (`apps/web/src/lib/pdf/promos-pdf.ts`, `pdfmake` + `pdf-lib` + `xlsx`): щільна masonry-розкладка карток у `1 | 2 | 3` колонки (за замовчуванням `1`), світлий стиль для друку, формат `A4` / `A5` (2-up) і орієнтація `Книжкова` / `Альбомна`, вбудовування зображень у картки, наскрізно пронумеровані додатки (`Див. Додаток N`: щільно скомпоновані Excel-таблиці з анти-розривом коротких таблиць + посторінково вшиті PDF-документи з кириличними колонтитулами) і перемикач наскрізної нумерації сторінок (`Сторінка X з Y`, увімкнений за замовчуванням).
- **Вбудований переглядач файлів (`file-viewer-dialog.tsx`) та уніфікація інтерфейсу:**
  - додано вбудований переглядач Excel/CSV-таблиць (`SpreadsheetDocumentViewer`: вкладки аркушів, пошук із `<mark>`, фіксована шапка та ліва колонка) і виправлено накладання `z-index` у sticky-таблицях (`file-viewer-dialog.tsx` та `price-list-view.tsx`);
  - створено єдиний стилізований компонент випадаючого списку `AppSelect` (`apps/web/src/components/ui/select.tsx` на базі наявного `@radix-ui/react-dropdown-menu`) і замінено ним усі 12 нативних `<select>` по всьому Web-додатку;
  - додано єдину **згортану ліву панель налаштувань PDF** (`sidePanel`, `PdfSettingsSection`, `PdfSettingsCheckbox`, кнопка `PanelLeft` у стилі сайдбара — відкрита за замовчуванням на десктопі й висувна на мобільних) та переведено туди налаштування всіх 4 генераторів PDF (`/info/promos`, `/services/setup`, `/services/ekta`, `/services/warranty`).

### 2026-12-29 — Комплексна мобільна адаптація Web-інтерфейсу (`v0.7.1`)
- **«Налаштування смартфонів» (`/services/setup`, `setup-view.tsx` + `smartphone-setup-pdf.ts`) — масштабування під 3, 5 і 8+ пакетів:**
  - на смартфонах (`< 768 px`) додано горизонтальну прокручувану стрічку вкладок-карток пакетів із цінами, перемикач `Картки / Таблиця` та картковий режим робіт (100% ширини, чіпи пакетів під назвою з 1-тап перемиканням галочок для адміна, чистий список робіт обраного пакета, розкриття «Опису дій» без горизонтального скролу);
  - у порівняльній матриці (`>= 768 px` і мобільний режим `Таблиця`) закріплено ліву колонку («Перелік робіт», `sticky left-0`) і шапку пакетів (`sticky top-0`), а розкритий блок «Опис дій» динамічно прив'язано до видимої ширини контейнера через `ResizeObserver`;
  - у PDF-генераторі (`smartphone-setup-pdf.ts`) додано адаптивне зменшення ширини колонок і шрифту заголовків при 5–7+ активних пакетах.
- **«ЕКТА сервіс» (`/services/ekta`) і «Гарантійний захист SES» (`/services/warranty`):**
  - у `ekta-view.tsx` на `< sm` замість широкої таблиці реалізовано компактний 2-рядковий вигляд позицій без горизонтального скролу та збільшені зони натискання адмін-кнопок (`32×32 px`);
  - у `warranty-view.tsx` приховано перемикач `Список / Плитки` на `< sm`, додано `whitespace-nowrap` для ціни `₴` і компактніші відступи опису;
  - додано `touch-none` на всі drag-ручки `GripVertical` та виправлено перенесення верхніх панелей кнопок (`max-w-full flex-wrap` замість `shrink-0`) на `/services/setup`, `/services/ekta` та `/services/warranty`.
- **Вбудований PDF-переглядач (`file-viewer-dialog.tsx`):**
  - реалізовано автоматичний **Fit-to-width** при відкритті PDF на мобільних (`< 768 px`) зі збереженням 100% на десктопі (клік по відсотку перемикає `По ширині ↔ 100%`), повноекранний режим на смартфонах (`100dvh`) та компактну 2-рядкову шапку з горизонтально прокручуваною панеллю контролів.
- **Прайс-лист Excel і глобальний каркас:**
  - у `price-list-view.tsx` приховано `#` на `< sm`, закріплено першу колонку даних ліворуч (`sticky left-0`) і прибрано подвійний вертикальний скрол на смартфонах;
  - у `header.tsx` приховано бейдж ролі на `< sm`, у `search-command.tsx` вікно пошуку зафіксовано зверху екрана (`top-3`, `max-h-[55dvh]`) для зручної роботи з екранною клавіатурою, а в базовому `dialog.tsx` замінено `90vh` на `90dvh` та адаптовано відступи (`p-4 sm:p-6`).

### 2026-12-29 — Модульний глобальний пошук (`GET /api/search` + `Ctrl+K`, `v0.7.0`)
- Додано спільні типи глобального пошуку (`GlobalSearchCategory`, `GlobalSearchResultItem`, `GlobalSearchResponse`) у `packages/shared/src/types/search.ts`.
- Реалізовано розширюваний серверний пошуковий рушій (`apps/web/src/lib/search/global-search.ts`) і захищений ендпоінт `GET /api/search?q=...` (`apps/web/src/app/api/search/route.ts`):
  - авторизація через `getCurrentUserProfile()` (`getClaims()`), автоматичне дотримання RLS Supabase та прихованих розділів меню (`getNavigationCustomization()`);
  - паралельний мультислівний пошук із ранжуванням і сніпетами по провайдерах `SEARCH_PROVIDERS` (ЕКТА сервіс, Гарантійний захист SES, Excel-прайс-листи по моделях, Налаштування смартфонів — пакети/роботи/описи дій, Користувачі/Працівники за ролями), готовий до підключення майбутніх розділів бази знань.
- Оновлено `SearchCommand` (`apps/web/src/components/layout/search-command.tsx`): миттєвий пошук по меню + живий серверний пошук (debounce 220 мс, `AbortController`), підсвітка збігів `<mark>`, групування за актуальними назвами розділів, ціна/відсоток/роль праворуч, індикатор завантаження та клавіатурна навігація.
- Додано підхоплення deep-link параметрів (`?q=`, `?package=`, `?item=`) на сторінках `/services/ekta`, `/services/setup`, `/services/warranty/[id]/price-list`, `/services/warranty` (автоматичне розкриття й прокрутка до знайденої картки) та `/admin/users`.

### 2026-12-29 — Підпункт «ЕКТА сервіс» (`/services/ekta`) та уніфікація Drag & Drop (`v0.6.4`)
- Застосовано та збережено міграцію `20261228000007_add_ekta_services.sql`: створено таблиці `public.ekta_service_groups` і `public.ekta_services` (`product_code`, `name`, `price numeric(12,2)`, необов'язковий `regulation_file_id` → `stored_files`, `ON DELETE CASCADE`), індекси, тригери `set_updated_at`, RLS-політики (`TO authenticated`, `anon` відкликано), оновлено `private.can_read_stored_file()` (захист файлів прихованих послуг/груп; Security Advisor: 0 попереджень) та перенесено стартові дані (4 групи, 24 позиції).
- Оновлено `@ses-helper/shared`: перегенеровано `database.ts`, додано `EktaService`, `EktaServiceGroup`, `EktaPdfOptions` (`services.ts`), `buildEktaRegulationStorageKey()` (`storage.ts`) та `formatUahGrn()` (`utils/warranty.ts`).
- Додано підпункт **«ЕКТА сервіс»** (`/services/ekta`) у розділі **«Сервіси SES»** (`navigation.ts`) та реалізовано сторінку (`page.tsx`, `actions.ts`, `ekta-group-dialog.tsx`, `ekta-service-dialog.tsx`, `ekta-view.tsx`):
  - акордеони-групи на всю ширину екрана (згорнуті за замовчуванням, автоматично розкриваються під час пошуку по коду товару / найменуванню / групі з підсвіткою збігів);
  - таблиці з колонками **«Код товару» | «Найменування» | «Ціна»** та необов'язковим файлом **«РЕГЛАМЕНТ ВИКОНАННЯ ПІДРЯДНИКОМ РОБІТ»**, що відкривається у вбудованому `FilePreviewModal` по кліку на бейдж «Регламент»;
  - адмін-керування: CRUD груп і послуг, завантаження/заміна/видалення файлу регламенту через `StorageProvider` (із прибиранням старих файлів), Drag & Drop сортування груп і рядків, масова очистка з підтвердженням;
  - генератор PDF-прайс-листа (`apps/web/src/lib/pdf/ekta-pricelist-pdf.ts`, `pdfmake` + `pdf-lib`) по одній групі або всіх активних сервісах із живими перемикачами обсягу, формату (`A4`/`A5` 2-up) та орієнтації (`Книжкова`/`Альбомна`).
- На сторінці `/services/warranty` перенесено Drag & Drop зі всієї шапки акордеона на окрему кнопку-ручку `⋮⋮` (`GripVertical`) у єдиному стилі з `/services/setup` та `/services/ekta`.

### 2026-12-28 — Перейменування та приховування розділів «Бази знань» (`v0.6.3`)
- Додано типи `NavigationCustomization` / `NavigationItemOverride` і парсер `parseNavigationCustomization()` у `packages/shared/src/types/navigation.ts`; налаштування зберігаються в існуючій таблиці `app_page_settings` (`page_key = 'navigation_customization'`).
- Оновлено `apps/web/src/config/navigation.ts` (`getVisibleNavGroups`, `getBreadcrumbs`, `getResolvedNavTitle`, `isNavEntryHidden`), додано кешований серверний хелпер `getNavigationCustomization()` та серверний гард `requireKnowledgeItemAccess()` (`src/lib/navigation/server.ts`, перенаправляє не-адмінів на `/` при прямому переході за URL на приховану сторінку), а також Server Action `saveNavigationCustomizationAction` (`src/app/(app)/navigation-actions.ts`).
- Додано діалог `ManageNavigationDialog` (іконка олівця біля заголовка «База знань» у сайдбарі для адміна) із редагуванням назв, перемикачами «Видимий / Приховано» та скиданням на стандартні значення.
- Синхронізовано оновлені назви й видимість по всьому інтерфейсу: `AppSidebar` (розгорнутий та згорнутий режими, іконка `EyeOff` для адміна), `Header` (`Breadcrumb`), `SearchCommand` (`Ctrl+K`), а також заголовки `<h1>` (і бейдж «Приховано» для адміна) на `/services/warranty` (+ захист `/services/warranty/[id]/price-list`) та `/services/setup`.

### 2026-12-28 — Підпункт «Налаштування смартфонів» (`/services/setup`, `v0.6.2`)
- Застосовано та збережено міграцію `20261228000006_add_smartphone_setup.sql`: створено таблиці `public.setup_packages` (пакети/колонки матриці), `public.setup_tasks` (пункти робіт і покроковий опис дій) та `public.setup_package_tasks` (зв'язки `ON DELETE CASCADE`), додано індекси, тригери `set_updated_at`, RLS-політики (`TO authenticated`, `anon` відкликано; Security Advisor: 0 попереджень), запис `smartphone_setup` (`SMART SERVICE ANDROID`) у `app_page_settings` та початкові тестові дані (3 пакети `Free` / `Mix` / `Mix +`, 21 пункт робіт, 45 позначок `✓`).
- Оновлено `@ses-helper/shared`: перегенеровано `database.ts`, додано `SetupPackage`, `SetupTask`, `SmartphoneSetupSettings`, `SetupPdfFormat`, `SetupPdfOrientation` і `SetupPdfOptions` у `services.ts`.
- Додано підпункт **«Налаштування смартфонів»** (`/services/setup`) у розділі **«Сервіси SES»** (`navigation.ts`) та реалізовано сторінку (`page.tsx`, `actions.ts`, `setup-view.tsx`, `manage-packages-dialog.tsx`, `setup-task-dialog.tsx`):
  - інтерактивна порівняльна матриця в єдиному стилі Light/Dark із пошуком по назвах і текстах інструкцій (із підсвіткою збігів) та фільтром за пакетом;
  - плавне розкриття **«Опису дій»** під кожним рядком (акордеон із форматуванням `**жирний**`, списки `-`, заголовки `###`);
  - адмін-керування: редагування заголовка таблиці в шапці, діалог «Пакети» (додавання/редагування/перестановка/приховування/видалення й очистка всіх пакетів), CRUD пунктів робіт і масова очистка робіт із підтвердженням, перемикання галочок `✓` в 1 клік прямо в комірках матриці та Drag & Drop сортування рядків (`@dnd-kit` + `React.useOptimistic`).
- Реалізовано клієнтський генератор PDF (`apps/web/src/lib/pdf/smartphone-setup-pdf.ts`, `pdfmake` + `pdf-lib`) та інтеграцію з `FilePreviewModal` (адаптивна шапка з `flex-wrap`):
  - мінімалістичний світлий прайс для друку (активні пакети й роботи, векторні галочки `✓`, «зебра»-підсвітка);
  - живі перемикачі прямо у вбудованому переглядачі: формат **`A4` / `A5`** (2-up із пунктирною лінією різу під альбомну та книжкову орієнтації), орієнтація **`Альбомна` / `Книжкова`**, галочка **«Інструкція»** (окремий розділ із двосекційними картками та нумерованими кроками) і галочка **«І без опису»** (увімкнена за замовчуванням).

### 2026-12-28 — Послуги «Прайс-лист по моделях» з імпортом Excel (`/services/warranty/[id]/price-list`, `v0.6.1`)
- Застосовано та збережено міграцію `20261228000005_add_warranty_price_lists.sql`: у `public.warranty_protections` додано `pricing_type ('percent' | 'price_list')` і `CHECK`-узгодженість `percent`; створено таблиці `public.warranty_price_lists` і `public.warranty_price_list_rows` (`ON DELETE CASCADE`) із приватною RLS-функцією `private.can_read_warranty()` (приховані послуги та їхні прайс-листи недоступні звичайним користувачам; Security Advisor: 0 попереджень).
- Встановлено SheetJS `xlsx@0.20.3` (офіційний патчений реліз, 0 вразливостей) для підтримки `.xlsx`, старих `.xls`, `.xlsb`, `.ods` і `.csv`; збільшено `experimental.serverActions.bodySizeLimit` до `10mb` у `apps/web/next.config.ts`.
- Оновлено форму послуги (`WarrantyFormDialog`), акордеони (`WarrantyView`: «За прайсом», кутовий бейдж «Прайс», кнопка «Прайс-лист» у футері замість «Пам'ятки»), навігаційні хлібні крихти та PDF-буклет (`warranty-booklet.ts`: плашка «Прайс» для активних послуг цього типу без таблиці).
- Створено сторінку `/services/warranty/[id]/price-list`: динамічна побудова колонок і рядків із завантаженого Excel (із попередженням про 1-й рядок заголовків, вибором аркуша й прев'ю), мультислівний пошук по всіх колонках із підсвіткою збігів, пагінація по 200 рядків і контекстний CRUD/очищення для адміністратора.

### 2026-12-28 — Перший розділ бази знань: «Сервіси SES» → «Гарантійний захист SES» (`v0.6.0`)
- Застосовано та збережено міграції `20261228000001_add_warranty_protections.sql`, `20261228000002_add_app_page_settings.sql`, `20261228000003_add_warranty_term_and_claims.sql` і `20261228000004_add_stored_files_and_warranty_memo.sql`:
  - створено `public.warranty_protections` (`name`, `percent numeric(5,2)`, `description`, `term`, `claims_limit`, `memo_file_id`, `sort_order`, `is_active`, `created_by`/`updated_by`), універсальну `public.app_page_settings` та універсальну таблицю метаданих файлів `public.stored_files` (`storage_provider`, `storage_bucket`, `storage_key`);
  - створено приватний бакет Supabase Storage `knowledge-files` (до 20 МБ: PDF, PNG, JPG, WebP, DOC, DOCX), функцію `private.can_read_stored_file()` та RLS-політики на `stored_files` і `storage.objects` (Security Advisor: 0 попереджень).
- Додано `WarrantyProtection`, `WarrantyViewSettings`, `WarrantyBookletSettings` (із дефолтами), цілочисельний калькулятор `calculateWarrantyPriceUah()` (округлення вгору до цілої гривні), `formatUahDecimal()` (`0,00 ₴`) і хелпери валідації/ключів файлів у `@ses-helper/shared`; оновлено контраст світлої теми в `theme-tokens.ts`, `apps/web/src/app/globals.css` і `apps/mobile/src/global.css`.
- Прибрано демо-пункти сайдбару в `navigation.ts`, розтягнуто робочу область `AppShell` на всю ширину та додано розділ **«Сервіси SES» → «Гарантійний захист SES»** (`/services/warranty`):
  - компактна 2-рядкова верхня панель (заголовок із лічильником, адмін-кнопки «Очистити» з підтвердженням і «+ Додати захист»; панель калькулятора з полем вартості пристрою, кнопкою «Згенерувати PDF» + налаштуваннями буклета для адміна, перемикачем «Список / Плитки 2|3|4» у `localStorage` та кнопкою «За замовчуванням» у `app_page_settings`);
  - об'ємні акордеони з тінями, вартістю `0,00 ₴` у шапці, кутовим бейджем `%` у правому верхньому куті опису, білим висококонтрастним текстом опису, Drag & Drop сортуванням за всю шапку (лише для адміна на базі `@dnd-kit/core` + `@dnd-kit/sortable` з `React.useOptimistic`), контекстним CRUD і завантаженням/заміною/видаленням файлу-пам'ятки через `StorageProvider`.
- Реалізовано захищений same-origin маршрут `GET /api/files/[id]` (потокова віддача через `createServerStorageProvider`, `Range`, `Content-Disposition` UTF-8) та універсальний вбудований переглядач `FileViewerDialog` / `FilePreviewModal` (`pdfjs-dist` із воркером у `public/pdf.worker.min.mjs`, майже повноекранне вікно, тонка шапка, 100% масштаб для PDF, адаптивна стартова ширина для зображень, зум `25%–250%` + `Ctrl + колесо`, миттєвий друк без завантаження).
- Реалізовано генератор інформаційного PDF-буклета `apps/web/src/lib/pdf/warranty-booklet.ts` (`pdfmake` v0.3 + кириличний Roboto + векторна розкладка A5 через `pdf-lib`):
  - режим **`A4`** — альбомний A4, двопрохідний векторний рендер, безшовна чорна шапка з автоматичним QR-кодом із посилання в налаштуваннях, 3 заокруглені блоки переваг (`#e6e8ec`), сітка активних послуг по 3 заокруглені картки в ряд (`#eef6f8`, `#1e3a8a` кутова плашка `%`, рівна висота в рядку);
  - режим **`A5`** — вертикальний аркуш A4 із 2 копіями кожної логічної сторінки (верх + низ, масштаб `×0,707` із пунктирною лінією різу посередині) для двостороннього друку (переворот по довгому краю);
  - живий перемикач **`A4 | A5`** у шапці переглядача для всіх користувачів, а також налаштування формату за замовчуванням (`defaultFormat`) та **«Автозаповнення»** (`autoPack`) у адміна (`app_page_settings` → `warranty_booklet`).
- Додано спільний компонент `PasswordInput` (іконка ока для перегляду пароля) та підключено його на `/login` і `/reset-password`.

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
