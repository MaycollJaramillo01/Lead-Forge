import { beforeEach, describe, expect, it, vi } from "vitest";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ getSql: () => sql }));

import { ingestDiscoveredLeads } from "@/lib/tasks/runner";
import type { NormalizedLead } from "@/lib/providers/types";

const WS_A = "11111111-1111-4111-8111-111111111111";

/** Sin website para que el pipeline no intente auditar nada por red. */
function lead(overrides: Partial<NormalizedLead> = {}): NormalizedLead {
  return {
    source: "openstreetmap",
    source_id: "node/1",
    business_name: "Acme Roofing LLC",
    category: "Roofing",
    industry: "roofing",
    address: "1 Main St",
    city: "Dallas",
    state: "TX",
    zip: "75201",
    country: "US",
    phone: "(214) 555-0100",
    website: "",
    email: "",
    latitude: "32.7",
    longitude: "-96.8",
    raw_tags: {},
    captured_at: new Date(0).toISOString(),
    ...overrides,
  };
}

function queries(): string[] {
  return sql.mock.calls.map(([parts]) =>
    Array.isArray(parts) ? parts.join("?") : String(parts),
  );
}

describe("lead persistence is scoped to a single subaccount", () => {
  beforeEach(() => sql.mockReset());

  /**
   * `leads_dedupe_key_unique` era UNIQUE sobre dedupe_key a secas, creado antes
   * del multi-tenant. Con esa clave, el segundo cliente que captaba el mismo
   * negocio disparaba el ON CONFLICT contra la fila del PRIMERO: le pisaba los
   * scores, no creaba fila propia (workspace_id no estaba en el SET) y el lead
   * nunca aparecía en su inventario, aunque la tarea cerrara con leads_count>0.
   */
  it("upserts on (workspace_id, entity_key), never on a global entity key", async () => {
    sql
      .mockResolvedValueOnce([{ workspace_id: WS_A }])  // workspace de la tarea
      .mockResolvedValueOnce([])                        // excludeRecentlySeen
      .mockResolvedValueOnce([{ id: "500" }])           // INSERT INTO leads
      .mockResolvedValueOnce([]);                       // INSERT INTO task_leads

    const persisted = await ingestDiscoveredLeads("task-1", [lead()]);

    expect(persisted).toBe(1);
    const insert = queries().find((query) => query.includes("INSERT INTO leads"))!;
    expect(insert).toContain("ON CONFLICT (workspace_id, entity_key)");
    expect(insert).not.toMatch(/ON CONFLICT \(entity_key\)/);
  });

  it("scopes the dedup window to the subaccount, not the whole agency", async () => {
    sql
      .mockResolvedValueOnce([{ workspace_id: WS_A }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: "500" }])
      .mockResolvedValueOnce([]);

    await ingestDiscoveredLeads("task-1", [lead()]);

    const dedupe = queries().find((query) => query.includes("last_seen_at"))!;
    expect(dedupe).toContain("workspace_id =");
    const [, params] = sql.mock.calls.find(([parts]) =>
      Array.isArray(parts) && parts.join("?").includes("last_seen_at"),
    )!;
    expect(params).toBeDefined();
  });

  // Fail-closed: seguir sin subcuenta mezclaría inventario entre clientes.
  it("refuses to persist anything for a task with no subaccount", async () => {
    sql.mockResolvedValueOnce([{ workspace_id: null }]);

    await expect(ingestDiscoveredLeads("task-1", [lead()])).rejects.toThrow(
      /no tiene subcuenta asignada/,
    );
    expect(queries().some((query) => query.includes("INSERT INTO leads"))).toBe(false);
  });
});
