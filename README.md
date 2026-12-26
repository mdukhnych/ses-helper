# SES-helper

Інформаційна база знань **SES-helper** з веб-версією (Next.js) та мобільним додатком для Android (React Native / Expo).

## Стек технологій

- **Монорепозиторій:** `npm workspaces` (`apps/web`, `apps/mobile`, `packages/shared`)
- **Web (`apps/web`):** Next.js 16 (App Router), TypeScript, Tailwind CSS v4, `shadcn/ui` (палітра `neutral`), `next-themes` (Light / Dark / System), адаптивна верстка під мобільні пристрої
- **Android (`apps/mobile`):** Expo SDK 58 (CNG / Development Build), Expo Router, TypeScript, NativeWind v4 + компоненти у стилі React Native Reusables (нейтральна палітра синхронізована з Web)
- **БД та Auth:** Supabase (PostgreSQL, Auth, RLS, Full-Text Search)
- **Файлове сховище:** Supabase Storage на старті через абстракцію `StorageProvider` (`packages/shared`) із закладеною можливістю швидкого переїзду на Cloudflare R2

## Швидкий старт

### 1. Встановлення залежностей

```bash
npm install
```

### 2. Налаштування змінних середовища (коли підключите Supabase)

Скопіюйте приклади змінних і заповніть ключі вашого проєкту Supabase:

- Web: `apps/web/.env.example` → `apps/web/.env.local`
- Mobile: `apps/mobile/.env.example` → `apps/mobile/.env`

> Порожній каркас запускається й збирається навіть без заповнених `.env` файлів.

### 3. Запуск

```bash
# Web (Next.js)
npm run dev:web

# Android (Expo Development Build)
npm run dev:mobile
```

### 4. Перевірки

```bash
npm run typecheck
npm run lint
npm run build:web
```

## Документація проєкту

- [AGENTS.md](./AGENTS.md) — правила роботи для AI-агентів
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — архітектура системи, план нативного PDF, офлайн-режиму та міграції на Cloudflare R2
- [docs/DECISIONS.md](./docs/DECISIONS.md) — журнал архітектурних рішень (ADR)
- [docs/CONVENTIONS.md](./docs/CONVENTIONS.md) — стандарти коду, дизайн-токени та чекліст безпеки Supabase
- [docs/PROGRESS.md](./docs/PROGRESS.md) — поточний статус і дорожня карта
- [docs/COMMIT_CHECKLIST.md](./docs/COMMIT_CHECKLIST.md) — чекліст оновлення документації перед комітом
