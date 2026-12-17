import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PERSON_ID = "33333333-3333-4333-8333-333333333333";
const PIN_HASH = bcrypt.hashSync("1234", 4);

let row: Record<string, unknown> | null;
let queried = 0;
let selected = "";

const builder: Record<string, unknown> = {};
for (const method of ["from", "eq", "limit", "maybeSingle", "overrideTypes"]) builder[method] = () => builder;
builder.select = (columns: string) => {
  selected = columns;
  return builder;
};
builder.then = (resolve: (value: unknown) => unknown) => {
  queried += 1;
  return resolve({ data: row, error: null });
};
vi.mock("@/lib/supabase", () => ({ getSupabaseAdmin: () => builder }));

const { verifyLogin } = await import("@/lib/auth");

beforeEach(() => {
  queried = 0;
  row = {
    id: PERSON_ID,
    name: "Ananya Sen",
    role: "manager",
    designation: "Operations Manager",
    department: "Warehouse Operations",
    manager_id: null,
    preferred_language: "en",
    created_at: null,
    pin_hash: PIN_HASH,
  };
});

describe("verifyLogin", () => {
  it("returns the person without pin_hash for the right PIN", async () => {
    const person = await verifyLogin(PERSON_ID, "1234");
    expect(person?.name).toBe("Ananya Sen");
    expect(person).not.toHaveProperty("pin_hash");
    expect(selected).toContain("pin_hash");
  });

  it("returns null for a wrong PIN or unknown person", async () => {
    expect(await verifyLogin(PERSON_ID, "9999")).toBeNull();
    row = null;
    expect(await verifyLogin(PERSON_ID, "1234")).toBeNull();
  });

  it.each([
    ["not-a-uuid", "1234"],
    [PERSON_ID, "123"],
    [PERSON_ID, "12345"],
    [PERSON_ID, "abcd"],
    [PERSON_ID, ""],
  ])("rejects invalid input (%s, %j) without querying", async (id, pin) => {
    expect(await verifyLogin(id, pin)).toBeNull();
    expect(queried).toBe(0);
  });
});
