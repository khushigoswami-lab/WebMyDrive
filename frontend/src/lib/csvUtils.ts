export interface FieldDefinition {
  key: string;
  label: string;
  aliases: string[];
  required?: boolean;
  highlight?: boolean;
  hint?: string;
}

export interface ParsedCsvDate {
  display: string;
  iso?: string;
  invalid?: boolean;
}

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * Normalize a CSV header string into an alphanumeric lowercase key for alias matching.
 */
export function normalizeHeaderKey(header: string): string {
  return header.replace(/[^a-zA-Z0-9]/g, "").trim().toLowerCase();
}

/**
 * Auto-detect the delimiter (comma, semicolon, or tab) from the first non-empty alphanumeric line.
 */
export function detectDelimiter(text: string): string {
  const lines = text.split("\n");
  for (const probeLine of lines) {
    if (probeLine.trim() !== "" && /[a-zA-Z0-9]/.test(probeLine)) {
      let commaCount = 0;
      let semiCount = 0;
      let tabCount = 0;
      let inQuotes = false;

      for (let i = 0; i < probeLine.length; i++) {
        const ch = probeLine[i];
        if (ch === '"') {
          if (inQuotes && probeLine[i + 1] === '"') {
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (!inQuotes) {
          if (ch === ",") commaCount++;
          else if (ch === ";") semiCount++;
          else if (ch === "\t") tabCount++;
        }
      }

      if (semiCount > commaCount && semiCount >= tabCount) return ";";
      if (tabCount > commaCount && tabCount > semiCount) return "\t";
      return ",";
    }
  }
  return ",";
}

/**
 * Parse raw CSV text into trimmed headers and data rows, handling BOM, CRLF/CR, quotes, and delimiters.
 */
export function parseCsvRows(rawText: string): { headers: string[]; rows: string[][] } {
  let content = rawText;
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }
  content = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const delimiter = detectDelimiter(content);
  const allRows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell);
      allRows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    allRows.push(currentRow);
  }

  const nonEmptyRows = allRows.filter((row) =>
    row.some((cell) => cell.trim() !== "")
  );

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmptyRows[0].map((h) => h.trim());
  const rows = nonEmptyRows.slice(1);
  return { headers, rows };
}

/**
 * Read a CSV File with UTF-8 / UTF-16 BOM detection and Windows-1252 fallback for non-UTF-8 files.
 */
export async function readCsvFileText(file: File): Promise<string> {
  if (typeof file.arrayBuffer !== "function") {
    return file.text();
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) return "";

  // UTF-16 LE BOM (FF FE)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    try {
      return new TextDecoder("utf-16le").decode(bytes.subarray(2));
    } catch {
      // Fall through to generic decoding
    }
  }

  // UTF-16 BE BOM (FE FF)
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      return new TextDecoder("utf-16be").decode(bytes.subarray(2));
    } catch {
      // Swap byte pairs to decode as UTF-16LE if utf-16be is unavailable
      const swapped = new Uint8Array(bytes.length - 2);
      for (let i = 2; i + 1 < bytes.length; i += 2) {
        swapped[i - 2] = bytes[i + 1];
        swapped[i - 1] = bytes[i];
      }
      return new TextDecoder("utf-16le").decode(swapped);
    }
  }

  // UTF-8 BOM (EF BB BF)
  const utf8Start =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  const payload = utf8Start > 0 ? bytes.subarray(utf8Start) : bytes;

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(payload);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(payload);
    } catch {
      return new TextDecoder("utf-8").decode(payload);
    }
  }
}

/**
 * Auto-map field keys to 0-based CSV column indices (-1 when unmapped) based on normalized aliases.
 */
export function autoMapFields(
  headers: string[],
  fieldDefs: FieldDefinition[]
): Record<string, number> {
  const headerMap: Record<string, number> = {};
  headers.forEach((col, idx) => {
    const key = normalizeHeaderKey(col);
    if (key !== "" && headerMap[key] === undefined) {
      headerMap[key] = idx;
    }
  });

  const autoMap: Record<string, number> = {};
  for (const field of fieldDefs) {
    let matchedIdx = -1;
    for (const alias of field.aliases) {
      if (headerMap[alias] !== undefined) {
        matchedIdx = headerMap[alias];
        break;
      }
    }
    autoMap[field.key] = matchedIdx;
  }
  return autoMap;
}

function formatParsedDate(
  year: number,
  monthIdx: number,
  day: number
): { iso: string; display: string } | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const d = new Date(Date.UTC(year, monthIdx, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIdx ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(monthIdx + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return {
    iso: `${year}-${mm}-${dd}`,
    display: `${dd} ${MONTH_LABELS[monthIdx]} ${year}`,
  };
}

function expandTwoDigitYear(yy: number): number {
  return yy < 70 ? 2000 + yy : 1900 + yy;
}

/**
 * Parse common CSV date strings (ISO, DD/MM/YY, DD/MM/YYYY, DD-MMM-YY) into display & ISO strings.
 */
export function parseCsvDatePreview(raw: string): ParsedCsvDate {
  const trimmed = raw.trim();
  if (!trimmed) return { display: "—" };

  // YYYY-MM-DD or YYYY/MM/DD (with optional time component)
  let m = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (m) {
    const parsed = formatParsedDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (parsed) return parsed;
  }

  // DD-MMM-YY / DD-MMM-YYYY / DD MMM YY / DD MMM YYYY
  m = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z]{3})[-\s](\d{2}|\d{4})$/);
  if (m) {
    const monthIdx = MONTHS[m[2].toLowerCase()];
    if (monthIdx !== undefined) {
      const yearNum = m[3].length === 2 ? expandTwoDigitYear(Number(m[3])) : Number(m[3]);
      const parsed = formatParsedDate(yearNum, monthIdx, Number(m[1]));
      if (parsed) return parsed;
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY or 2-digit year equivalents
  m = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) {
    let first = Number(m[1]);
    let second = Number(m[2]);
    const yearNum = m[3].length === 2 ? expandTwoDigitYear(Number(m[3])) : Number(m[3]);
    if (second > 12 && first <= 12) {
      [first, second] = [second, first];
    }
    const parsed = formatParsedDate(yearNum, second - 1, first);
    if (parsed) return parsed;
  }

  return { display: trimmed, invalid: true };
}

/**
 * Retrieve a trimmed cell value from a CSV row using the active field -> column index map.
 */
export function getMappedCell(
  row: string[],
  columnMap: Record<string, number>,
  fieldKey: string
): string {
  const idx = columnMap[fieldKey];
  if (idx === undefined || idx < 0 || idx >= row.length) return "";
  return (row[idx] ?? "").trim();
}
