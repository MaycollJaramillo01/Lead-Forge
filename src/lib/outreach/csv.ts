function safeSpreadsheetValue(value: unknown): string {
  const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
}

function csvCell(value: unknown): string {
  return `"${safeSpreadsheetValue(value).replace(/"/g, '""')}"`;
}

export function buildCsv(columns: string[], rows: unknown[][]): string {
  const header = columns.map(csvCell).join(",");
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return `\uFEFF${header}\r\n${body}${body ? "\r\n" : ""}`;
}
