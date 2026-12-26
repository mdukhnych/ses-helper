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

### Маршрутизація та Layout
- **Next.js 16 App Router** у `apps/web/src/app/`.
- `src/app/layout.tsx` встановлює `lang="uk"`, підключає `ThemeProvider` (`next-themes`, `attribute="class"`, підтримка `light` / `dark` / `system`) і обгортає сторінки в адаптивний `AppShell`.
- `AppShell` (`src/components/layout/app-shell.tsx`):
  - На екранах `md+` відображається фіксований `Sidebar` (256px) ліворуч.
  - На мобільних екранах `Sidebar` ховається у висувне меню (`Sheet` / Radix Dialog), яке відкривається з `Header`.
  - У `Header` розміщено перемикач теми (`ThemeToggle`: Світла / Темна / Системна).

### Дизайн-система
- Базується на `shadcn/ui` (стиль `new-york`, палітра `neutral`, `components.json` налаштовано під Tailwind v4).
- У `src/app/globals.css` оголошено `@custom-variant dark (&:is(.dark *));` для коректної роботи класового перемикання тем `next-themes` у Tailwind v4.
- Кольорові змінні `:root` та `.dark` синхронізовані з `packages/shared/src/config/theme-tokens.ts`.

### Інтеграція Supabase (SSR)
- `src/lib/supabase/env.ts` — безпечна перевірка публічних змінних середовища (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Повертає `null`, якщо `.env.local` ще порожній, тому каркас збирається й працює без падінь.
- `src/lib/supabase/client.ts` — браузерний клієнт (`createBrowserClient`).
- `src/lib/supabase/server.ts` — серверний клієнт (`createServerClient` із `await cookies()`).
- `src/lib/supabase/proxy.ts` + `src/proxy.ts` — Next.js 16 Proxy (замінює застарілий `middleware.ts`): оновлює сесію через `supabase.auth.getClaims()` та прокидає cache-headers (`Cache-Control`, `Expires`, `Pragma`) у відповідь, щоб запобігти кешуванню приватних сесій на CDN.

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

- **Автентифікація:** Supabase Auth (cookies + SSR на Web, `AsyncStorage` на Android).
- **Ролі (RBAC):** `admin`, `editor`, `reader` (типізовані в `packages/shared/src/types/auth.ts`). Авторизація будуватиметься на таблиці профілів/ролей та `app_metadata` із жорсткими RLS-політиками на кожній таблиці в `public`.
- **Повнотекстовий пошук:** вбудований PostgreSQL Full-Text Search (`tsvector` + GIN-індекс + `pg_trgm` для неточного пошуку по українському/технічному тексту).
- **Типізація БД:** після створення таблиць файл `packages/shared/src/types/database.ts` буде автогенеруватись зі схеми Supabase.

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
