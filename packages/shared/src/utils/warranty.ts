/**
 * Точні утиліти розрахунку й форматування вартості послуг «Гарантійний захист SES».
 * Спільні для Web (`apps/web`) та Android (`apps/mobile`).
 */

const MAX_DEVICE_PRICE = 100_000_000;

/**
 * Обчислює вартість послуги за формулою `вартість пристрою × (відсоток / 100)`,
 * завжди округлюючи вгору до цілої гривні без похибок floating-point
 * (напр. `100 × 7% = 7`, `27 999 × 12% = 3 360`).
 */
export function calculateWarrantyPriceUah(
  devicePrice: number,
  percent: number
): number | null {
  if (
    !Number.isFinite(devicePrice) ||
    !Number.isFinite(percent) ||
    devicePrice <= 0 ||
    devicePrice > MAX_DEVICE_PRICE ||
    percent <= 0 ||
    percent > 100
  ) {
    return null;
  }

  const priceKopiykas = Math.round(devicePrice * 100);
  const percentBps = Math.round(percent * 100);
  const numerator = priceKopiykas * percentBps;

  return Math.floor((numerator + 999_999) / 1_000_000);
}

/**
 * Парсить суму, введену користувачем (підтримує пробіли, кому й крапку).
 */
export function parseDevicePriceInput(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, "").replace(",", ".").trim();
  if (!cleaned) {
    return null;
  }
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_DEVICE_PRICE) {
    return null;
  }
  return value;
}

/**
 * Детерміновано форматує цілу суму в гривнях (`3 360 ₴`) без залежності від локалі (SSR-safe).
 */
export function formatUah(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${formatted} ₴`;
}

/**
 * Детерміновано форматує суму в гривнях із копійками та символом `₴` (`2 200,00 ₴`, `0,00 ₴`), SSR-safe.
 */
export function formatUahDecimal(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const fixed = safe.toFixed(2);
  const [integerPart, fractionalPart] = fixed.split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped},${fractionalPart} ₴`;
}

/**
 * Детерміновано форматує суму в гривнях із копійками (`2 200,00 грн.`, `0,00 грн.`), SSR-safe.
 */
export function formatUahWithKopiykas(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const fixed = safe.toFixed(2);
  const [integerPart, fractionalPart] = fixed.split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped},${fractionalPart} грн.`;
}

/**
 * Детерміновано форматує суму в гривнях (`2 299,00 грн`, `0,00 грн`), SSR-safe.
 */
export function formatUahGrn(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const fixed = safe.toFixed(2);
  const [integerPart, fractionalPart] = fixed.split(".");
  const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${grouped},${fractionalPart} грн`;
}

/**
 * Форматує відсоток для інтерфейсу (`12%`, `12,5%`).
 */
export function formatPercent(percent: number): string {
  const normalized = Number(percent.toFixed(2));
  return `${String(normalized).replace(".", ",")}%`;
}
