/**
 * Утиліти форматування та валідації українських номерів телефону у форматі
 * `+380 (XX) XXX-XX-XX`. Спільні для Web (`apps/web`) та Android (`apps/mobile`).
 */

const UA_LOCAL_DIGITS_LENGTH = 9;

export const UA_PHONE_PLACEHOLDER = "+380 (__) ___-__-__";
export const UA_PHONE_MAX_LENGTH = 19;

/** Повертає лише цифри з рядка (зручно для пошуку без дужок і дефісів). */
export function extractPhoneDigits(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return value.replace(/\D/g, "");
}

/**
 * Витягує до 9 локальних цифр українського номера (після коду `+380`).
 * Підтримує ввід/вставку у форматах `+380...`, `380...`, `80...`, `0...` або одразу код оператора.
 */
export function extractUaLocalDigits(raw: string): string {
  let digits = extractPhoneDigits(raw);
  if (!digits) {
    return "";
  }

  if (digits.startsWith("380")) {
    digits = digits.slice(3);
  } else if (digits.startsWith("80") && digits.length >= 11) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return digits.slice(0, UA_LOCAL_DIGITS_LENGTH);
}

/**
 * Форматує поточний ввід користувача у маску `+380 (XX) XXX-XX-XX`.
 * Роздільники додаються лише перед наступною групою цифр, щоб Backspace
 * ніколи не «застрягав» на дужках чи дефісах.
 */
export function formatUaPhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }

  const local = extractUaLocalDigits(trimmed);
  if (local.length === 0) {
    // Якщо користувач почав набирати з «0» або «+», одразу показуємо префікс
    if (trimmed === "0" || trimmed === "+") {
      return "+380 (";
    }
    return "";
  }

  if (local.length <= 2) {
    return `+380 (${local}`;
  }
  if (local.length <= 5) {
    return `+380 (${local.slice(0, 2)}) ${local.slice(2)}`;
  }
  if (local.length <= 7) {
    return `+380 (${local.slice(0, 2)}) ${local.slice(2, 5)}-${local.slice(5)}`;
  }
  return `+380 (${local.slice(0, 2)}) ${local.slice(2, 5)}-${local.slice(5, 7)}-${local.slice(7, 9)}`;
}

/**
 * Нормалізує та перевіряє опціональний український номер телефону на сервері.
 * Порожнє поле або незаповнений префікс повертає `{ value: null, isValid: true }`.
 */
export function normalizeUaPhone(
  raw: string | null | undefined
): { value: string | null; isValid: boolean } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return { value: null, isValid: true };
  }

  const local = extractUaLocalDigits(trimmed);
  if (local.length === 0) {
    return { value: null, isValid: true };
  }

  if (local.length !== UA_LOCAL_DIGITS_LENGTH) {
    return { value: null, isValid: false };
  }

  return {
    value: formatUaPhoneInput(`380${local}`),
    isValid: true,
  };
}
