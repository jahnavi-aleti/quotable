export type FeedbackDraft = {
  row: number;
  id: string;
  text: string;
  date: string;
  rating: number | null;
  source: string;
  userType: string | null;
};

export type RejectedFeedback = {
  row: number;
  id: string;
  reason: string;
};

export type ParsedFeedbackCsv = {
  fileError: string | null;
  accepted: FeedbackDraft[];
  rejected: RejectedFeedback[];
  skippedEmpty: number;
};

const REQUIRED_COLUMNS = ["id", "text", "date", "source"] as const;

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/^\uFEFF/, "").replace(/\s+/g, "_");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || (char === "\r" && next === "\n")) {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (char === "\r") i += 1;
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function isRealDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function cell(row: string[], index: number) {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

export function parseFeedbackCsv(text: string): ParsedFeedbackCsv {
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  if (table.length === 0) {
    return {
      fileError: "The file is empty.",
      accepted: [],
      rejected: [],
      skippedEmpty: 0,
    };
  }

  const header = table[0].map(normalizeHeader);
  const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    return {
      fileError: `Missing required column${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}.`,
      accepted: [],
      rejected: [],
      skippedEmpty: 0,
    };
  }

  const index = {
    id: header.indexOf("id"),
    text: header.indexOf("text"),
    date: header.indexOf("date"),
    rating: header.indexOf("rating"),
    source: header.indexOf("source"),
    userType: header.indexOf("user_type"),
  };

  const accepted: FeedbackDraft[] = [];
  const rejected: RejectedFeedback[] = [];
  const seen = new Set<string>();
  let skippedEmpty = 0;

  table.slice(1).forEach((dataRow, offset) => {
    const rowNumber = offset + 2;
    const id = cell(dataRow, index.id);
    const message = cell(dataRow, index.text);
    const date = cell(dataRow, index.date);
    const ratingRaw = cell(dataRow, index.rating);
    const source = cell(dataRow, index.source);
    const userType = cell(dataRow, index.userType);

    if (dataRow.every((value) => value.trim() === "")) {
      skippedEmpty += 1;
      return;
    }

    const reasons: string[] = [];
    if (!id) reasons.push("id is required");
    if (!message) reasons.push("text is required");
    if (!date) reasons.push("date is required");
    else if (!isRealDate(date)) reasons.push("date must be YYYY-MM-DD");
    if (!source) reasons.push("source is required");

    let rating: number | null = null;
    if (ratingRaw) {
      if (!/^[1-5]$/.test(ratingRaw)) {
        reasons.push("rating must be a whole number from 1 to 5");
      } else {
        rating = Number(ratingRaw);
      }
    }

    if (id && seen.has(id)) reasons.push("duplicate id in this file");
    if (id) seen.add(id);

    if (reasons.length > 0) {
      rejected.push({ row: rowNumber, id, reason: reasons.join("; ") });
      return;
    }

    accepted.push({
      row: rowNumber,
      id,
      text: message,
      date,
      rating,
      source,
      userType: userType || null,
    });
  });

  return { fileError: null, accepted, rejected, skippedEmpty };
}
