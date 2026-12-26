# Інструкції для агентів — `apps/mobile` (Android / Expo)

Перед будь-якою роботою обов'язково прочитайте кореневий [AGENTS.md](../../AGENTS.md) (включно з правилом «спочатку уточнення і план → затвердження → розробка» та оновленням документації перед комітом).

## Специфіка Expo SDK 58 (CNG / Development Build)

- **Навігація:** Expo Router, усі маршрути лежать у `src/app/`. Поза маршрутами (компоненти, lib, утиліти) тримайте код поза `src/app/`.
- **CNG (Continuous Native Generation):** папки `android/` та `ios/` не комітяться і не редагуються вручну — нативна конфігурація задається через `app.json` і Expo Config Plugins.
- **Нативні модулі (нативний PDF, офлайн SQLite):** додаток розрахований на **Expo Development Build** (`expo-dev-client`), а не Expo Go.
- **Встановлення Expo-пакетів:** при додаванні нових Expo-модулів перевіряйте сумісність із поточним SDK (`npx expo install <pkg>` або `npx @expo/agent-cli install <pkg>`).
- **Стилізація:** NativeWind v4 (Tailwind CSS v3) з нейтральними токенами, синхронізованими з `packages/shared/src/config/theme-tokens.ts` і Web `shadcn/ui`.
- **Перевірка:** перед завершенням змін запускайте `npm run typecheck --workspace=@ses-helper/mobile` та `npx expo config --type public`.
