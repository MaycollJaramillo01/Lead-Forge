import { describe, expect, it } from "vitest";
import {
  mapCsvRowsToLeads,
  parseCsvLine,
  parseCsvRows,
  splitCityState,
  splitCityStateZip,
  type BulkCsvSource,
} from "@/lib/providers/bulkCsv";

// A real row from Florida DBPR's cosmetology.csv extract
// (www2.myfloridalicense.com/sto/file_download/extracts/cosmetology.csv),
// fetched during research. No header row; note the embedded comma inside
// the quoted city/state/zip field.
const REAL_FL_ROW =
  '"FV","0507","Nail Specialist","FV9596211","A AVALOS FERNANDEZ, PERLA","10134 SUNSHINE DR","","BONITE SPRINGS, FL  34135","10/31/2025","0501043","16-HR CE FOR FL SALON PROFESSIONALS W/","16","10/31/2019"';

describe("parseCsvLine", () => {
  it("parses the real Florida DBPR row, keeping the embedded comma inside quotes as one field", () => {
    const fields = parseCsvLine(REAL_FL_ROW);
    expect(fields).toHaveLength(13);
    expect(fields[2]).toBe("Nail Specialist");
    expect(fields[3]).toBe("FV9596211");
    expect(fields[4]).toBe("A AVALOS FERNANDEZ, PERLA");
    expect(fields[7]).toBe("BONITE SPRINGS, FL  34135");
  });

  it("unescapes doubled quotes inside a quoted field", () => {
    expect(parseCsvLine('"O""Brien Roofing",555-1000')).toEqual(['O"Brien Roofing', "555-1000"]);
  });

  it("handles a plain unquoted line", () => {
    expect(parseCsvLine("a,b,c")).toEqual(["a", "b", "c"]);
  });
});

describe("splitCityStateZip", () => {
  it("splits the real .gov double-space format", () => {
    expect(splitCityStateZip("BONITE SPRINGS, FL  34135")).toEqual({
      city: "BONITE SPRINGS",
      state: "FL",
      zip: "34135",
    });
  });

  it("handles a ZIP+4 suffix", () => {
    expect(splitCityStateZip("Miami, FL 33101-1234")).toEqual({ city: "Miami", state: "FL", zip: "33101" });
  });

  it("falls back to treating the whole string as city when the format doesn't match", () => {
    expect(splitCityStateZip("not a real address")).toEqual({ city: "not a real address", state: "", zip: "" });
  });
});

// Fila real del padrón de licencias de Toronto (open.toronto.ca), con
// encabezado, comas dentro de comillas y "TORONTO, ON" en una sola columna.
const REAL_TORONTO_ROW =
  '1,PUBLIC GARAGE,B02-4741962,ALPINE ROOFING,2018-01-18,ALPINE ROOFING INC,416-684-9751,,"35 OAK ST, #304","TORONTO, ON",M4M 2R6,5,,,,,,';

describe("splitCityState", () => {
  it("separa el formato 'CIUDAD, PROVINCIA' que usa Toronto", () => {
    expect(splitCityState("TORONTO, ON")).toEqual({ city: "TORONTO", state: "ON" });
    expect(splitCityState("Montréal, QC")).toEqual({ city: "Montréal", state: "QC" });
  });

  it("deja la cadena entera como ciudad si no matchea", () => {
    expect(splitCityState("SCARBOROUGH")).toEqual({ city: "SCARBOROUGH", state: "" });
  });
});

describe("parseCsvLine con separador configurable", () => {
  it("soporta punto y coma, como exporta el portal de Vancouver", () => {
    expect(parseCsvLine("24;4527028;1410251 BC LTD;Vancouver;BC", ";"))
      .toEqual(["24", "4527028", "1410251 BC LTD", "Vancouver", "BC"]);
  });

  it("respeta comas dentro de comillas cuando el separador es punto y coma", () => {
    expect(parseCsvLine('a;"Smith, John";c', ";")).toEqual(["a", "Smith, John", "c"]);
  });
});

describe("parseCsvRows", () => {
  it("skips blank lines and an optional header row", () => {
    const body = "name,phone\nAcme,555-1\n\nBeta,555-2\n";
    expect(parseCsvRows(body, true)).toEqual([
      ["Acme", "555-1"],
      ["Beta", "555-2"],
    ]);
  });

  it("keeps every row when hasHeader is false", () => {
    expect(parseCsvRows("Acme,555-1\nBeta,555-2")).toHaveLength(2);
  });
});

describe("mapCsvRowsToLeads", () => {
  const roofingSource: BulkCsvSource = {
    id: "test-state",
    url: "https://example.gov/extract.csv",
    country: "US",
    columns: { name: 0, category: 1, phone: 2, cityStateZip: 3, licenseNumber: 4 },
  };

  it("maps a matching row to a NormalizedLead", () => {
    const rows = [["Acme Roofing LLC", "Roofing Contractor", "555-1000", "Dallas, TX 75201", "RC12345"]];
    const [lead] = mapCsvRowsToLeads(rows, roofingSource, "roofing");
    expect(lead).toMatchObject({
      source: "bulk_csv:test-state",
      source_id: "RC12345",
      business_name: "Acme Roofing LLC",
      industry: "roofing",
      city: "Dallas",
      state: "TX",
      zip: "75201",
      phone: "555-1000",
      country: "US",
    });
  });

  it("drops a row whose category/name don't match the requested industry", () => {
    const rows = [["Downtown Dental Care", "Dentist", "555-2000", "Austin, TX 78701", "D999"]];
    expect(mapCsvRowsToLeads(rows, roofingSource, "roofing")).toEqual([]);
  });

  it("drops a row with no name", () => {
    const rows = [["", "Roofing Contractor", "555-1000", "Dallas, TX 75201", "RC1"]];
    expect(mapCsvRowsToLeads(rows, roofingSource, "roofing")).toEqual([]);
  });

  it("falls back to a stable hash source_id when no license number column is configured", () => {
    const noLicenseSource: BulkCsvSource = { ...roofingSource, columns: { name: 0, category: 1 } };
    const rows = [["Acme Roofing LLC", "Roofing Contractor"]];
    const [lead] = mapCsvRowsToLeads(rows, noLicenseSource, "roofing");
    expect(lead.source_id).toMatch(/^[a-f0-9]{32}$/);
  });

  it("mapea la fila real de Toronto separando ciudad/provincia para la zona horaria", () => {
    const toronto: BulkCsvSource = {
      id: "toronto-business-licences", url: "x", country: "CA", hasHeader: true, skipWhenFilled: 17,
      columns: { name: 3, category: 1, licenseNumber: 2, phone: 6, address: 8, cityState: 9, zip: 10 },
    };
    const [lead] = mapCsvRowsToLeads([parseCsvLine(REAL_TORONTO_ROW)], toronto, "roofing");
    expect(lead).toMatchObject({
      business_name: "ALPINE ROOFING",
      phone: "416-684-9751",
      city: "TORONTO",
      state: "ON", // sin esto no hay zona horaria y el lead nunca sale a llamadas
      zip: "M4M 2R6",
      country: "CA",
      source_id: "B02-4741962",
    });
  });

  it("descarta la fila cuando la columna skipWhenFilled trae valor (licencia cancelada)", () => {
    const withCancel: BulkCsvSource = {
      id: "t", url: "x", country: "CA", skipWhenFilled: 2,
      columns: { name: 0, category: 1 },
    };
    const rows = [["Acme Roofing", "ROOFING", "2018-12-07"], ["Live Roofing", "ROOFING", ""]];
    const leads = mapCsvRowsToLeads(rows, withCancel, "roofing");
    expect(leads).toHaveLength(1);
    expect(leads[0].business_name).toBe("Live Roofing");
  });

  it("maps the real Florida cosmetology row once beauty's nameHints cover the specialty text", () => {
    const flSource: BulkCsvSource = {
      id: "fl-dbpr-cosmetology",
      url: "https://www2.myfloridalicense.com/sto/file_download/extracts/cosmetology.csv",
      country: "US",
      columns: { name: 4, category: 2, address: 5, cityStateZip: 7, licenseNumber: 3 },
    };
    const [lead] = mapCsvRowsToLeads([parseCsvLine(REAL_FL_ROW)], flSource, "beauty");
    expect(lead).toMatchObject({
      business_name: "A AVALOS FERNANDEZ, PERLA",
      city: "BONITE SPRINGS",
      state: "FL",
      zip: "34135",
      source_id: "FV9596211",
    });
  });
});
