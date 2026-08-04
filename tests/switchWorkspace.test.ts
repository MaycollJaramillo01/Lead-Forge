import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, unstableUpdate, listAccessibleWorkspaces, recordSecurityEvent } = vi.hoisted(() => ({
  auth: vi.fn(),
  unstableUpdate: vi.fn(),
  listAccessibleWorkspaces: vi.fn(),
  recordSecurityEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/auth", () => ({ auth, unstable_update: unstableUpdate }));
vi.mock("@/lib/workspaces", () => ({ listAccessibleWorkspaces }));
vi.mock("@/lib/security/audit-log", () => ({ recordSecurityEvent }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { switchWorkspace } from "@/app/actions/switch-workspace";

const MINE = "11111111-1111-4111-8111-111111111111";
const AJENA = "22222222-2222-4222-8222-222222222222";

describe("switchWorkspace", () => {
  beforeEach(() => {
    auth.mockReset();
    unstableUpdate.mockReset();
    listAccessibleWorkspaces.mockReset();
    auth.mockResolvedValue({ user: { id: "user-1", approved: true } });
    listAccessibleWorkspaces.mockResolvedValue([{ id: MINE, name: "Cluster" }]);
  });

  it("cambia a una subcuenta accesible", async () => {
    await expect(switchWorkspace(MINE)).resolves.toEqual({});
    expect(unstableUpdate).toHaveBeenCalledWith({ workspaceId: MINE });
  });

  it("rechaza una subcuenta a la que el usuario no pertenece", async () => {
    // El id llega del cliente. Sin esta validación bastaba con postear el id
    // de otra subcuenta para leerle el inventario entero.
    await expect(switchWorkspace(AJENA)).resolves.toEqual({
      error: "No tienes acceso a esa subcuenta",
    });
    expect(unstableUpdate).not.toHaveBeenCalled();
  });

  it("rechaza a un usuario sin sesión aprobada", async () => {
    auth.mockResolvedValue({ user: { id: "user-1", approved: false } });

    await expect(switchWorkspace(MINE)).resolves.toEqual({ error: "No autorizado" });
    expect(unstableUpdate).not.toHaveBeenCalled();
    expect(listAccessibleWorkspaces).not.toHaveBeenCalled();
  });
});
