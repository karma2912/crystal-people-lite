import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Person, Review } from "@/lib/types";

const MANAGER_ID = "11111111-1111-4111-8111-111111111111";
let role: "manager" | "employee" | null;
const queries: Array<[string, unknown]> = [];

class Redirect extends Error {}
vi.mock("@/lib/session", () => ({
  requireRole: async (wanted: string) => {
    if (role !== wanted) throw new Redirect(role ? `/${role}` : "/login");
    return { userId: MANAGER_ID, role, name: "Ananya Sen" };
  },
}));
vi.mock("@/lib/data", () => ({
  getTeam: async (managerId: string): Promise<Person[]> => {
    queries.push(["team", managerId]);
    return [{ id: "e1", name: "Sanjay Yadav", designation: "Forklift Operator" } as Person];
  },
  getReviewsForEmployees: async (ids: string[], range: unknown): Promise<Review[]> => {
    queries.push(["reviews", { ids, range }]);
    return [];
  },
}));

const { GET } = await import("@/app/api/manager/export/route");
const get = (query: string) => GET(new Request(`http://localhost/api/manager/export${query}`));

beforeEach(() => {
  role = "manager";
  queries.length = 0;
});

describe("GET /api/manager/export", () => {
  it("redirects anyone who isn't a manager, before any query", async () => {
    role = "employee";
    await expect(get("?month=2026-12")).rejects.toThrow("/employee");
    role = null;
    await expect(get("?month=2026-12")).rejects.toThrow("/login");
    expect(queries).toHaveLength(0);
  });

  it("rejects a missing or malformed month", async () => {
    for (const query of ["", "?month=2026-13", "?month=december"]) {
      expect((await get(query)).status).toBe(400);
    }
    expect(queries).toHaveLength(0);
  });

  it("exports only the session manager's team as a CSV download", async () => {
    const response = await get("?month=2026-12&managerId=99999999-9999-4999-8999-999999999999");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="crystal-people-2026-12.csv"');
    expect(queries).toEqual([
      ["team", MANAGER_ID],
      ["reviews", { ids: ["e1"], range: { from: "2026-12-01", to: "2026-12-01" } }],
    ]);
    // Bytes start with the UTF-8 BOM (EF BB BF).
    expect([...new Uint8Array(await response.arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  });
});
