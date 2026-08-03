import { industryMatchesText } from "@/lib/industry/map";
import { requestHash } from "@/lib/usage/log";
import type { NormalizedLead, SupportedCountry } from "./types";

/**
 * Column-mapped bulk license/registry file -> NormalizedLead[]. For state and
 * county open-data extracts published as a downloadable CSV instead of a
 * search form — e.g. Florida DBPR's per-board extracts
 * (myfloridalicense.com/{board}/public-records/ links to
 * www2.myfloridalicense.com/sto/file_download/extracts/{board}.csv). One
 * download replaces thousands of paginated HTML requests.
 *
 * Verified against a real extract (Florida cosmetology.csv): no header row,
 * quoted fields, commas inside quoted fields (a "City, ST  ZIP" column), and
 * — important caveat — that particular file lists individual practitioner
 * licenses (a person's name + likely home address), not salon/establishment
 * licenses. Point this at an establishment-level extract for real business
 * leads; verify what a new source's rows actually represent before importing.
 */
export interface BulkCsvSource {
  id: string;
  url: string;
  country: SupportedCountry;
  /** Most .gov extracts are positional-only; set true if row 0 is a header. */
  hasHeader?: boolean;
  /** Field separator. Vancouver's portal exports with ";" instead of ",". */
  delimiter?: string;
  /**
   * Índice de columna que marca una baja (fecha de cancelación, estado
   * "Fermé", etc.): si trae valor, la fila se descarta. Sin esto, Toronto
   * importaría 121.937 licencias canceladas junto a las 37.522 vigentes.
   */
  skipWhenFilled?: number;
  columns: {
    name: number;
    licenseNumber?: number;
    phone?: number;
    website?: number;
    address?: number;
    /** A single "City, ST  ZIP" column, common in .gov exports. */
    cityStateZip?: number;
    /**
     * Una sola columna "Ciudad, Provincia" sin código postal (Toronto usa
     * "TORONTO, ON"). Sin separarla, `state` queda vacío y la zona horaria
     * no se resuelve — y sin zona horaria el lead nunca entra al export de
     * llamadas.
     */
    cityState?: number;
    city?: number;
    state?: number;
    zip?: number;
    category?: number;
  };
}

/** Pure: one CSV line -> fields, handling quoted separators and "" escapes. Does not span multi-line quoted fields. Unit-tested. */
export function parseCsvLine(line: string, delimiter = ","): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(field);
      field = "";
    } else {
      field += ch;
    }
  }
  fields.push(field);
  return fields;
}

/** Pure: "Ciudad, PROV" -> partes. Unit-tested. */
export function splitCityState(raw: string): { city: string; state: string } {
  const match = raw.match(/^\s*(.+?),\s*([A-Za-z]{2})\s*$/);
  if (!match) return { city: raw.trim(), state: "" };
  return { city: match[1].trim(), state: match[2].toUpperCase() };
}

/** Pure: "City, ST  ZIP" (tolerant of the double-space .gov formatting) -> parts. Unit-tested. */
export function splitCityStateZip(raw: string): { city: string; state: string; zip: string } {
  const match = raw.match(/^\s*(.+?),\s*([A-Za-z]{2})\s+(\d{5})(?:-\d{4})?\s*$/);
  if (!match) return { city: raw.trim(), state: "", zip: "" };
  return { city: match[1].trim(), state: match[2].toUpperCase(), zip: match[3] };
}

/** Pure: raw CSV body -> rows of fields, skipping blank lines and an optional header. Unit-tested. */
export function parseCsvRows(body: string, hasHeader = false, delimiter = ","): string[][] {
  const lines = body.split(/\r?\n/).filter((line) => line.trim().length > 0);
  const dataLines = hasHeader ? lines.slice(1) : lines;
  return dataLines.map((line) => parseCsvLine(line, delimiter));
}

/** Pure: column-mapped rows -> NormalizedLeads matching the requested industry. Unit-tested. */
export function mapCsvRowsToLeads(
  rows: string[][],
  source: BulkCsvSource,
  industrySlug: string,
): NormalizedLead[] {
  const now = new Date().toISOString();
  const out: NormalizedLead[] = [];
  const col = source.columns;

  for (const row of rows) {
    if (source.skipWhenFilled != null && (row[source.skipWhenFilled] ?? "").trim()) continue;
    const name = row[col.name]?.trim() ?? "";
    if (!name) continue;
    const category = col.category != null ? (row[col.category]?.trim() ?? "") : "";
    if (!industryMatchesText(industrySlug, category, name)) continue;

    let city = col.city != null ? (row[col.city]?.trim() ?? "") : "";
    let state = col.state != null ? (row[col.state]?.trim() ?? "") : "";
    let zip = col.zip != null ? (row[col.zip]?.trim() ?? "") : "";
    if (col.cityStateZip != null) {
      const split = splitCityStateZip(row[col.cityStateZip] ?? "");
      city ||= split.city;
      state ||= split.state;
      zip ||= split.zip;
    }
    if (col.cityState != null) {
      const split = splitCityState(row[col.cityState] ?? "");
      city ||= split.city;
      state ||= split.state;
    }

    const licenseNumber = col.licenseNumber != null ? row[col.licenseNumber]?.trim() : undefined;
    out.push({
      source: `bulk_csv:${source.id}`,
      source_id: licenseNumber || requestHash({ source: source.id, name, zip }),
      business_name: name,
      category,
      industry: industrySlug,
      address: col.address != null ? (row[col.address]?.trim() ?? "") : "",
      city,
      state,
      zip,
      country: source.country,
      phone: col.phone != null ? (row[col.phone]?.trim() ?? "") : "",
      website: col.website != null ? (row[col.website]?.trim() ?? "") : "",
      email: "",
      latitude: "",
      longitude: "",
      raw_tags: { sourceId: source.id, licenseNumber: licenseNumber ?? null },
      captured_at: now,
    });
  }
  return out;
}
