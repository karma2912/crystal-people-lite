import { describe, expect, it } from "vitest";

import { DEFAULT_GEMINI_MODEL, parseServerEnv } from "@/lib/env";

const valid = {
  SUPABASE_URL: "https://abcdefgh.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test-value-123",
  SESSION_SECRET: "x".repeat(32),
  GEMINI_API_KEY: "gemini-test-key-456",
};

describe("parseServerEnv", () => {
  it("accepts a valid env and defaults GEMINI_MODEL", () => {
    const env = parseServerEnv(valid);
    expect(env.SUPABASE_URL).toBe(valid.SUPABASE_URL);
    expect(env.GEMINI_MODEL).toBe(DEFAULT_GEMINI_MODEL);
  });

  it("uses GEMINI_MODEL when set", () => {
    expect(parseServerEnv({ ...valid, GEMINI_MODEL: "custom-model" }).GEMINI_MODEL).toBe("custom-model");
  });

  it("names every missing variable", () => {
    expect(() => parseServerEnv({ SUPABASE_URL: valid.SUPABASE_URL, SESSION_SECRET: "" })).toThrow(
      /SUPABASE_SECRET_KEY is missing[\s\S]*SESSION_SECRET is missing[\s\S]*GEMINI_API_KEY is missing/,
    );
  });

  it("never includes values in the error message", () => {
    const bad = {
      ...valid,
      SUPABASE_URL: "https://abcdefgh.supabase.co/rest/v1",
      SUPABASE_SECRET_KEY: "sb_publishable_leak-me",
      SESSION_SECRET: "short-secret-leak",
    };
    let message = "";
    try {
      parseServerEnv(bad);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/SUPABASE_URL/);
    expect(message).toMatch(/SUPABASE_SECRET_KEY/);
    expect(message).toMatch(/SESSION_SECRET/);
    for (const value of Object.values(bad)) {
      expect(message).not.toContain(value);
    }
  });
});
