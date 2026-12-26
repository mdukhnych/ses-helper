# Прогрес та дорожня карта — SES-helper

> **Останнє оновлення:** 2026-12-26
> **Поточний етап:** `v0.1.0` — Порожній каркас монорепозиторію та документація

---

## Поточний стан модулів

| Модуль | Статус | Короткий опис |
| :--- | :--- | :--- |
| Корінь монорепозиторію | Готово | `npm workspaces`, `.gitignore`, `.editorconfig`, `git` (`main`) |
| `packages/shared` | Готово | Типи ролей/файлів/БД, `StorageProvider` (`SupabaseStorageProvider` + заготовка `R2StorageProvider`), нейтральні токени Light/Dark |
| `apps/web` | Готово (каркас) | Next.js 16 App Router, Tailwind v4, `shadcn/ui` (`neutral`), адаптивний shell, Light/Dark/System тема, Supabase SSR (`src/proxy.ts` + `getClaims()`) |
| `apps/mobile` | Готово (каркас) | Expo SDK 58 (CNG / `expo-dev-client`), Expo Router, NativeWind v4 + Tailwind v3, нейтральні токени, базові примітиви UI, Supabase клієнт |
| Документація (`AGENTS.md`, `docs/`) | Готово | Повна база для агентів і розробників, ADR, конвенції та чекліст коміту |

---

## Журнал виконаних етапів

### 2026-12-26 — Ініціалізація порожнього каркасу (`v0.1.0`)
- Створено монорепозиторій на `npm workspaces` (`apps/web`, `apps/mobile`, `packages/shared`).
- Налаштовано Web-каркас на Next.js 16.5.3, Tailwind CSS v4, `shadcn/ui` (`neutral`), `next-themes`, адаптивний shell (desktop sidebar + mobile drawer) українською мовою.
- Підготовлено Supabase SSR-інтеграцію (`@supabase/supabase-js@2.121.0`, `@supabase/ssr@0.12.7`, `src/proxy.ts`) із безпечною роботою до заповнення `.env.local`.
- Створено Android-каркас на Expo SDK 58 (`expo-dev-client`, CNG), NativeWind v4 і нейтральні токени, ізольований від Web Tailwind v4 через `metro.config.js`.
- Додано шар абстракції `StorageProvider` із реалізацією для Supabase Storage та заготовкою для міграції на Cloudflare R2.
- Підготовлено документацію для агентів і проєкту (`AGENTS.md`, `README.md`, `docs/*`).

---

## Дорожня карта (наступні кроки — починати лише після узгодження плану)

1. **Підключення Supabase-проєкту та базова схема БД:**
   - Налаштування `.env.local`, проєктування таблиць (профілі/ролі, категорії, статті/записи, теги, метадані файлів із `storage_provider`), RLS-політики та індекси FTS.
2. **Автентифікація та ролі (Web):**
   - Сторінки входу, керування сесіями, розмежування прав (`admin` / `editor` / `reader`).
3. **Основний функціонал інформаційної бази (Web):**
   - Навігація по категоріях, перегляд і редагування статей, повнотекстовий пошук.
4. **Робота з файлами різних типів (Web):**
   - Завантаження та перегляд PDF, зображень і документів через `StorageProvider` (Supabase Storage з готовністю переключитись на Cloudflare R2).
5. **Адаптація Android-додатка (`apps/mobile`):**
   - Перенесення навігації, авторизації та перегляду бази знань, підключення нативного PDF (`react-native-pdf` + Development Build) та офлайн-кешу (`expo-sqlite` FTS5 + локальне кешування файлів).
