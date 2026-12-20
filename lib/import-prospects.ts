import type { Business } from "./types";
export const previewOutcomes = [
  "file",
  "size",
  "quotes",
  "website",
  "empty",
  "limit",
  "duplicates",
] as const;
export type PreviewOutcome = (typeof previewOutcomes)[number];
export class ImportError extends Error {
  constructor(
    public reason: PreviewOutcome,
    message: string,
  ) {
    super(message);
  }
}
// RFC-style quoted CSV cells, including commas and newlines in quoted names.
export function csvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === "," && !quoted) {
      row.push(cell.trim());
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted)
    throw new ImportError("quotes", "The CSV contains an unclosed quote.");
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
export function importProspects(text: string, limit: 5 | 500 = 5): Business[] {
  return inspectImport(text, limit).items;
}
export function inspectImport(text: string, limit: 5 | 500 = 500) {
  if (text.length > 50000)
    throw new ImportError("size", "Use a CSV smaller than 50 KB.");
  const rows = csvRows(text.replace(/^\uFEFF/, ""));
  const header = rows[0]?.map((x) => x.toLowerCase()) || [];
  const urlIndex = header.findIndex((x) =>
    ["website", "url", "website url"].includes(x),
  );
  const nameIndex = header.findIndex((x) =>
    ["name", "business", "business name"].includes(x),
  );
  if (urlIndex >= 0) rows.shift();
  const seen = new Set<string>(),
    result: Business[] = [];
  for (const [i, row] of rows.entries()) {
    const rowNumber = i + (urlIndex >= 0 ? 2 : 1);
    const raw = (
      urlIndex >= 0 ? row[urlIndex] : row.length > 1 ? row[1] : row[0]
    )?.trim();
    if (!raw)
      throw new ImportError(
        "website",
        `Row ${rowNumber}: a website is required.`,
      );
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      throw new ImportError(
        "website",
        `Row ${rowNumber}: enter a valid website.`,
      );
    }
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      !url.hostname.includes(".")
    )
      throw new ImportError(
        "website",
        `Row ${rowNumber}: enter a public HTTP or HTTPS website.`,
      );
    url.hash = "";
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    const name =
      (nameIndex >= 0
        ? row[nameIndex]
        : urlIndex < 0 && row.length > 1
          ? row[0]
          : "") || url.hostname.replace(/^www\./, "");
    if (url.href.length > 2048 || name.length < 2)
      throw new ImportError(
        "website",
        `Row ${rowNumber}: check the business name and website length.`,
      );
    result.push({ name: name.slice(0, 180), website: url.href });
  }
  if (!result.length)
    throw new ImportError("empty", "Add at least one website.");
  if (result.length > limit)
    throw new ImportError(
      "limit",
      `Import up to ${limit} unique websites per batch.`,
    );
  return { items: result, duplicates: rows.length - result.length };
}
