import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  PROMO_TABLE_COLORS,
  normalizePromoTableColor,
  normalizePromoTableColumnStyles,
  type ParsedPromoTableDraft,
  type PromoTableColor,
  type PromoTableColumnStyle,
} from "@ses-helper/shared";
import { getCurrentUserProfile } from "@/lib/supabase/auth";

const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 МБ (безпечно в межах ліміту inline 20 МБ)
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);
const MAX_COLUMNS = 30;
const MAX_ROWS = 1000;

const DEFAULT_TABLE_PARSER_MODEL = "gemini-helium";

const RESPONSE_JSON_SCHEMA = {
  type: "object",
  properties: {
    suggestedTitle: {
      type: "string",
      description:
        "Коротка назва таблиці/аркуша українською (якщо видно заголовок або категорію товарів; інакше порожній рядок).",
    },
    columns: {
      type: "array",
      items: { type: "string" },
      description:
        "Назви колонок таблиці зліва направо. Якщо на скріншоті немає рядка заголовків, придумай короткі точні назви українською.",
    },
    columnStyles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          headerColor: {
            type: "string",
            enum: [...PROMO_TABLE_COLORS],
            description:
              "Колір фону комірки заголовка цієї колонки: none (білий/нейтральний), lime (салатовий), blue (синій), red (червоний/кораловий), green (яскраво-зелений), sky (світло-блакитний), slate (сірий/темно-сірий), emerald (темно-зелений), pink (рожевий/ліловий), amber (жовтий/оранжевий), violet (фіолетовий).",
          },
          bodyColor: {
            type: "string",
            enum: [...PROMO_TABLE_COLORS],
            description:
              "Колір фону ВСІХ комірок тіла цієї колонки (якщо вся колонка пофарбована в один колір, наприклад банки ПУМБ=red, ОТП=green, Sense=sky, Монобанк=slate, Приват=emerald, А Банк=pink, Ідея Банк=amber). Якщо тіло колонки біле/нейтральне (навіть коли шапка кольорова, як у Дата/Модель/Visa) — вкажи none.",
          },
        },
        required: ["headerColor", "bodyColor"],
      },
      description:
        "Стилі кольору для кожної колонки з `columns` у тому ж порядку (довжина дорівнює `columns.length`).",
    },
    rows: {
      type: "array",
      items: {
        type: "array",
        items: { type: "string" },
      },
      description:
        "Усі рядки даних таблиці зверху вниз. Кожен рядок має точно таку ж кількість елементів, як і масив columns. Порожні комірки передавай як порожній рядок.",
    },
    rowColors: {
      type: "array",
      items: {
        type: "string",
        enum: [...PROMO_TABLE_COLORS],
      },
      description:
        "Колір фону кожного рядка з `rows` у тому ж порядку (довжина дорівнює `rows.length`). Став колір (напр. sky або amber), ЛИШЕ якщо сам рядок має кольорову заливку в білих колонках (напр. світло-блакитні рядки іншої серії моделей); для звичайних білих рядків став none.",
    },
    notes: {
      type: "string",
      description:
        "Коротка примітка українською, якщо частина тексту була нечіткою або були об'єднані комірки, які розгорнуто по рядках (інакше порожній рядок).",
    },
  },
  required: ["columns", "columnStyles", "rows", "rowColors"],
};

function buildParserPrompt(existingColumns: string[]): string {
  const baseRules = [
    "Ти точний екстрактор таблиць зі скріншотів прайс-листів і промо-акцій (Samsung Experience Store, українська та англійська мови).",
    "Розпізнай таблицю на зображенні (дані, структуру та кольорове кодування колонок/рядків) і поверни виключно у заданому JSON-форматі.",
    "Правила:",
    "1. Перенеси ВСІ рядки таблиці зверху вниз без пропусків, узагальнень і скорочень.",
    "2. Зберігай усі символи, моделі, коди/артикули (наприклад S948B/512, F976B/1TB, Galaxy Fold 8 Ultra 5G 1TB), дати (01.12-31.12), ціни (117 999), відсотки (5%, 3%) та формулювання ТОЧНО як на зображенні. Ніколи не вигадуй і не округляй числа.",
    "3. ОБ'ЄДНАНІ КОМІРКИ (merged cells): якщо комірка об'єднує кілька рядків по вертикалі (наприклад, спільна умова промо або знижка на аксесуари для групи моделей), обов'язково РОЗГОРНИ (повтори) її ТОЧНО однаковий текст у КОЖНОМУ відповідному рядку цієї колонки (потім інтерфейс візуально об'єднає сусідні ідентичні комірки назад у rowSpan, а пошук працюватиме по кожній моделі!).",
    "4. Якщо на скріншоті є абсолютно порожні колонки-роздільники (без жодного значення в рядках) — пропусти їх, щоб таблиця не містила порожніх стовпців.",
    "5. Не включай рядок заголовків у масив `rows` — заголовки йдуть лише в `columns`.",
    "6. КОЛЬОРИ КОЛОНОК (`columnStyles`): для кожної колонки точно визнач `headerColor` (колір фону заголовка) і `bodyColor` (колір заливки всієї колонки в тілі таблиці; якщо тіло біле — `none`). Приклади: салатова шапка + біле тіло => headerColor='lime', bodyColor='none'; синя шапка Visa + біле тіло => headerColor='blue', bodyColor='none'; червона колонка ПУМБ => headerColor='red', bodyColor='red'; зелена ОТП => 'green'/'green'; блакитна Sense => 'sky'/'sky'; темно-сіра Монобанк => 'slate'/'slate'; темно-зелена Приват => 'emerald'/'emerald'; рожево-лілова А Банк => 'pink'/'pink'; жовто-золота Ідея Банк => 'amber'/'amber'.",
    "7. КОЛЬОРИ РЯДКІВ (`rowColors`): якщо окремі рядки виділені кольоровою заливкою (наприклад, світло-блакитні рядки Fold 7), вкажи для них відповідний колір (`sky` тощо); для звичайних білих рядків вкажи `none`.",
    "8. Якщо на зображенні взагалі немає таблиці — поверни порожні `columns: []`, `columnStyles: []`, `rows: []`, `rowColors: []` та коротко поясни це в `notes`.",
  ];

  if (existingColumns.length > 0) {
    baseRules.push(
      `9. РЕЖИМ ПРОДОВЖЕННЯ ТАБЛИЦІ ВНИЗ: цей скріншот — продовження існуючої таблиці з колонками: ${JSON.stringify(existingColumns)}. Поверни ТОЧНО ці самі назви колонок у \`columns\` і вирівняй кожен рядок у \`rows\` строго під відповідні колонки. Якщо зверху скріншота повторюється рядок заголовків таблиці — НЕ додавай його в \`rows\`.`
    );
  }

  return baseRules.join("\n");
}

function normalizeParsedDraft(
  raw: unknown,
  existingColumns: string[]
): ParsedPromoTableDraft {
  if (!raw || typeof raw !== "object") {
    return { columns: [], columnStyles: [], rows: [], rowColors: [] };
  }

  const record = raw as Record<string, unknown>;
  const suggestedTitle =
    typeof record.suggestedTitle === "string"
      ? record.suggestedTitle.trim()
      : "";
  const notes = typeof record.notes === "string" ? record.notes.trim() : "";

  const rawCols = Array.isArray(record.columns)
    ? record.columns
        .slice(0, MAX_COLUMNS)
        .map((col, idx) => String(col ?? "").trim() || `Колонка ${idx + 1}`)
    : [];

  const targetCols =
    existingColumns.length > 0 ? existingColumns.slice(0, MAX_COLUMNS) : rawCols;

  const rawRows = Array.isArray(record.rows)
    ? record.rows.slice(0, MAX_ROWS)
    : [];
  const rawRowColors = Array.isArray(record.rowColors)
    ? record.rowColors.slice(0, MAX_ROWS)
    : [];

  const inferredColCount =
    targetCols.length > 0
      ? targetCols.length
      : rawRows.reduce((max, row) => {
          return Array.isArray(row)
            ? Math.max(max, Math.min(row.length, MAX_COLUMNS))
            : max;
        }, 0);

  if (inferredColCount === 0) {
    return {
      suggestedTitle: suggestedTitle || undefined,
      columns: [],
      columnStyles: [],
      rows: [],
      rowColors: [],
      notes: notes || undefined,
    };
  }

  const columns: string[] = [];
  for (let c = 0; c < inferredColCount; c += 1) {
    columns.push(targetCols[c] || `Колонка ${c + 1}`);
  }

  const columnStyles: PromoTableColumnStyle[] = normalizePromoTableColumnStyles(
    record.columnStyles,
    inferredColCount
  );

  const normalizedRows: string[][] = [];
  const normalizedRowColors: PromoTableColor[] = [];

  for (let r = 0; r < rawRows.length; r += 1) {
    const rawRow = rawRows[r];
    if (!Array.isArray(rawRow)) continue;
    const cells: string[] = [];
    let hasValue = false;
    for (let c = 0; c < inferredColCount; c += 1) {
      const value = String(rawRow[c] ?? "").trim();
      if (value) hasValue = true;
      cells.push(value);
    }
    if (hasValue) {
      normalizedRows.push(cells);
      normalizedRowColors.push(normalizePromoTableColor(rawRowColors[r]));
    }
  }

  // Якщо не прив'язані до фіксованих existingColumns — прибираємо повністю порожні колонки-роздільники
  if (existingColumns.length === 0 && normalizedRows.length > 0) {
    const keepIndices: number[] = [];
    for (let c = 0; c < columns.length; c += 1) {
      const hasAnyCell = normalizedRows.some((row) => row[c].length > 0);
      if (hasAnyCell) {
        keepIndices.push(c);
      }
    }

    if (keepIndices.length > 0 && keepIndices.length < columns.length) {
      return {
        suggestedTitle: suggestedTitle || undefined,
        columns: keepIndices.map((idx) => columns[idx]),
        columnStyles: keepIndices.map((idx) => columnStyles[idx]),
        rows: normalizedRows.map((row) => keepIndices.map((idx) => row[idx])),
        rowColors: normalizedRowColors,
        notes: notes || undefined,
      };
    }
  }

  return {
    suggestedTitle: suggestedTitle || undefined,
    columns,
    columnStyles,
    rows: normalizedRows,
    rowColors: normalizedRowColors,
    notes: notes || undefined,
  };
}

function extractGeminiErrorMessage(err: unknown): {
  status: number;
  message: string;
} {
  const rawMessage =
    err instanceof Error ? err.message : String(err ?? "Невідома помилка");
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes("api key") ||
    lower.includes("api_key") ||
    lower.includes("unauthenticated") ||
    lower.includes("401") ||
    lower.includes("403")
  ) {
    return {
      status: 502,
      message:
        "Недійсний або відхилений GEMINI_API_KEY. Перевірте ключ у Google AI Studio та apps/web/.env.local.",
    };
  }

  if (
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted")
  ) {
    return {
      status: 429,
      message:
        "Перевищено ліміт запитів Gemini API (Free tier). Зачекайте хвилину й спробуйте ще раз.",
    };
  }

  return {
    status: 502,
    message: `Не вдалося розпізнати скріншот через Gemini API: ${rawMessage.slice(0, 220)}`,
  };
}

export async function POST(request: Request) {
  const user = await getCurrentUserProfile();
  if (!user || !user.isActive || user.role !== "admin") {
    return NextResponse.json(
      { error: "Розпізнавання скріншотів доступне лише адміністраторам." },
      { status: 403 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "Не налаштовано GEMINI_API_KEY у apps/web/.env.local. Додайте ключ із Google AI Studio та перезапустіть сервер.",
      },
      { status: 503 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Некоректний формат запиту. Передайте зображення через FormData." },
      { status: 400 }
    );
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
    return NextResponse.json(
      { error: "Оберіть або вставте скріншот таблиці." },
      { status: 400 }
    );
  }

  if (fileEntry.size > MAX_IMAGE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Розмір зображення перевищує 15 МБ." },
      { status: 400 }
    );
  }

  const mimeType = fileEntry.type.trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      { error: "Підтримуються лише зображення PNG, JPG або WebP." },
      { status: 400 }
    );
  }

  let existingColumns: string[] = [];
  const rawExistingCols = formData.get("existingColumns");
  if (typeof rawExistingCols === "string" && rawExistingCols.trim()) {
    try {
      const parsed = JSON.parse(rawExistingCols);
      if (Array.isArray(parsed)) {
        existingColumns = parsed
          .map((item) => String(item ?? "").trim())
          .filter((item) => item.length > 0)
          .slice(0, MAX_COLUMNS);
      }
    } catch {
      existingColumns = [];
    }
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const base64Image = Buffer.from(arrayBuffer).toString("base64");
  const model =
    process.env.GEMINI_TABLE_PARSER_MODEL?.trim() || DEFAULT_TABLE_PARSER_MODEL;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const interaction = await ai.interactions.create({
      model,
      store: false,
      input: [
        {
          type: "text",
          text: buildParserPrompt(existingColumns),
        },
        {
          type: "image",
          data: base64Image,
          mime_type: mimeType as "image/png" | "image/jpeg" | "image/webp",
          resolution: "high",
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: RESPONSE_JSON_SCHEMA,
      },
    });

    const outputText = interaction.output_text?.trim();
    if (!outputText) {
      return NextResponse.json(
        {
          error:
            "Модель повернула порожню відповідь. Спробуйте обрізати скріншот ближче до таблиці або використати вищу якість.",
        },
        { status: 422 }
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(outputText);
    } catch {
      const stripped = outputText
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
      parsedJson = JSON.parse(stripped);
    }

    const draft = normalizeParsedDraft(parsedJson, existingColumns);
    if (draft.columns.length === 0 || draft.rows.length === 0) {
      return NextResponse.json(
        {
          error:
            draft.notes ||
            "На зображенні не вдалося знайти рядки таблиці. Перевірте, що текст чіткий і таблиця добре видна.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      { draft },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    const mapped = extractGeminiErrorMessage(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
