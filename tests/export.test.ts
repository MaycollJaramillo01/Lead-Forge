import { describe, expect, it } from "vitest";
import { buildCsv } from "@/lib/outreach/csv";

describe("campaign CSV generation", () => {
  it("escapes spreadsheet formulas and emits import-friendly CRLF rows", () => {
    const csv = buildCsv(
      ["email", "company_name"],
      [["owner@example.com", "=IMPORTXML(\"https://evil\")"]],
    );
    expect(csv).toContain(`"'=IMPORTXML(""https://evil"")"`);
    expect(csv).toContain("\r\n");
  });

  it("builds several thousand rows without truncation", () => {
    const rows = Array.from({ length: 10_000 }, (_, index) => [
      `owner${index}@example.com`,
      `Company ${index}`,
      String(index + 1),
    ]);
    const csv = buildCsv(["email", "company_name", "lead_id"], rows);
    expect(csv.split("\r\n")).toHaveLength(10_002);
    expect(csv).toContain("owner9999@example.com");
    expect(Buffer.byteLength(csv)).toBeGreaterThan(400_000);
  });
});
