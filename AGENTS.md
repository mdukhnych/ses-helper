# AGENTS.md — Інструкція для AI-агентів у проєкті SES-helper

Цей файл — обов'язкова точка входу для будь-якого AI-агента, який працює з репозиторієм **SES-helper**.

## 1. Обов'язкові правила роботи (НЕ ПОРУШУВАТИ)

1. **Спочатку уточнення і план — потім код.**
   - Ніколи не починай самостійно створювати файли, змінювати код, встановлювати пакети або виконувати міграції без погодження.
   - Порядок роботи для кожної задачі:
     1. Прочитати релевантні документи (`docs/PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`) і код.
     2. Уточнити всі неясні вимоги та технічні нюанси у користувача.
     3. Скласти зрозумілий покроковий **План роботи** (зі списком файлів і перевірок).
     4. Починати реалізацію **лише після явного затвердження** плану користувачем.
2. **Оновлення документації при кожному коміті.**
   - Перед кожним `git commit` обов'язково пройди [docs/COMMIT_CHECKLIST.md](./docs/COMMIT_CHECKLIST.md).
   - Онови `docs/PROGRESS.md` (що зроблено, поточний стан, наступні кроки).
   - Якщо змінилися структура, залежності, БД, інтеграції або архітектурні рішення — онови `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/CONVENTIONS.md` та цей `AGENTS.md`.
3. **Пріоритет розробки:** спочатку реалізуємо й відпрацьовуємо функціонал у Web (`apps/web`), після чого поступово адаптуємо його під Android (`apps/mobile`), перевикористовуючи спільні типи й логіку в `packages/shared`.

---

## 2. Швидка карта проєкту

```text
ses-helper/
├── AGENTS.md                 # Цей файл — правила роботи агентів
├── README.md                 # Огляд і швидкий старт
├── docs/
│   ├── ARCHITECTURE.md       # Архітектура Web, Android (CNG/PDF/Offline), Supabase та R2
│   ├── DECISIONS.md          # Журнал архітектурних рішень (ADR)
│   ├── CONVENTIONS.md        # Стандарти коду, UI-токени, чекліст безпеки Supabase
│   ├── PROGRESS.md           # Живий статус проєкту та дорожня карта
│   └── COMMIT_CHECKLIST.md   # Чекліст перед кожним комітом
├── packages/
│   └── shared/               # @ses-helper/shared: типи, StorageProvider (Supabase/R2), токени теми
├── supabase/
│   └── migrations/           # SQL-міграції схеми БД, тригерів і RLS-політик Supabase
└── apps/
    ├── web/                  # @ses-helper/web: Next.js 16 (App Router), TS, Tailwind v4, shadcn/ui
    └── mobile/               # @ses-helper/mobile: Expo SDK 58 (CNG), Expo Router, NativeWind v4
```

---

## 3. Стек і ключові обмеження

- **Пакетний менеджер:** `npm` (npm workspaces, єдиний `package-lock.json` у корені).
- **Web (`apps/web`):** Next.js 16 (App Router, `src/proxy.ts`), TypeScript, Tailwind CSS v4, `shadcn/ui` (`neutral`), `next-themes` (Light / Dark / System), українська мова інтерфейсу (`lang="uk"`).
- **Android (`apps/mobile`):** Expo SDK 58 (CNG / Development Build з `expo-dev-client`), Expo Router (`src/app/`), TypeScript, NativeWind v4 (Tailwind CSS v3) + примітиви у стилі React Native Reusables. Додаткові мобільні інструкції — в [apps/mobile/AGENTS.md](./apps/mobile/AGENTS.md).
- **БД та Auth:** Supabase (PostgreSQL, Auth, RLS, Full-Text Search).
- **Файли (Storage):** старт на Supabase Storage **виключно** через абстракцію `StorageProvider` у `packages/shared` із готовністю швидко переїхати на **Cloudflare R2**.

### Критичні технічні запобіжники

- **Не змішувати версії Tailwind:** `apps/web` використовує Tailwind v4, `apps/mobile` — Tailwind v3 (для NativeWind v4). Ізоляція забезпечується локальним `node_modules` і `apps/mobile/metro.config.js`.
- **Не хардкодити URL Supabase Storage:** у БД зберігаємо `storage_provider ('supabase' | 'r2')`, `storage_bucket`, `storage_key`; у коді працюємо через `StorageProvider`.
- **Безпека Supabase:**
  - Ніколи не передавати `service_role` / secret keys у клієнтські змінні (`NEXT_PUBLIC_*`, `EXPO_PUBLIC_*`). Використовувати лише publishable-ключі.
  - На сервері перевіряти сесію через `supabase.auth.getClaims()`, ніколи не довіряти `getSession()`.
  - Усі таблиці в `public` повинні мати ввімкнений RLS; ролі зберігати в таблицях/app_metadata (ніколи не в `user_metadata`).
  - Фіксувати точні версії `@supabase/supabase-js` та `@supabase/ssr` і комітити `package-lock.json`.
  - Повний чекліст — у [docs/CONVENTIONS.md](./docs/CONVENTIONS.md).
- **Не редагувати вручну `apps/mobile/android/` або `ios/`:** проєкт використовує Expo CNG; нативні зміни (включно з майбутнім `react-native-pdf`) налаштовуються через `app.json` і config plugins.
- **Не комітити секрети:** `.env`, `.env.local` завжди ігноруються; оновлювати потрібно лише `.env.example`.

---

## 4. Основні команди (з кореня репозиторію)

```bash
npm install               # Встановити залежності для всіх воркспейсів
npm run dev:web           # Запустити Web dev-сервер (Next.js)
npm run dev:mobile        # Запустити Expo dev server (--dev-client)
npm run build:web         # Production-збірка Web
npm run lint              # ESLint для Web
npm run typecheck         # Перевірка TypeScript для shared -> web -> mobile
```
