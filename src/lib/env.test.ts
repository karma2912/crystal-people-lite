import { describe, expect, it, vi } from "vitest";

import { DEFAULT_GEMINI_FALLBACK_MODEL, DEFAULT_GEMINI_MODEL, parseServerEnv } from "@/lib/env";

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

  it("defaults to Flash-Lite as primary and Flash as fallback", () => {
    expect(DEFAULT_GEMINI_MODEL).toBe("gemini-3.5-flash-lite");
    expect(DEFAULT_GEMINI_FALLBACK_MODEL).toBe("gemini-3.6-flash");
  });

  it("defaults GEMINI_FALLBACK_MODEL and accepts an override", () => {
    expect(parseServerEnv(valid).GEMINI_FALLBACK_MODEL).toBe(DEFAULT_GEMINI_FALLBACK_MODEL);
    expect(parseServerEnv({ ...valid, GEMINI_FALLBACK_MODEL: "gemini-3.1-flash-lite" }).GEMINI_FALLBACK_MODEL).toBe(
      "gemini-3.1-flash-lite",
    );
  });

  it("uses GEMINI_MODEL when set", () => {
    expect(parseServerEnv({ ...valid, GEMINI_MODEL: "custom-model" }).GEMINI_MODEL).toBe("custom-model");
  });

  it("treats GEMINI_API_KEY as optional (AI features then report themselves unavailable)", () => {
    const withoutKey = { ...valid, GEMINI_API_KEY: undefined };
    expect(parseServerEnv(withoutKey).GEMINI_API_KEY).toBeUndefined();
    expect(parseServerEnv({ ...withoutKey, GEMINI_API_KEY: "" }).GEMINI_API_KEY).toBeUndefined();
  });

  it("falls back to the default model (with a warning, no value) for a GEMINI_MODEL that isn't a model id", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(parseServerEnv({ ...valid, GEMINI_MODEL: "<placeholder text>" }).GEMINI_MODEL).toBe(DEFAULT_GEMINI_MODEL);
    expect(warn).toHaveBeenCalledWith(`GEMINI_MODEL is not a valid model id; using ${DEFAULT_GEMINI_MODEL} instead.`);
    expect(parseServerEnv({ ...valid, GEMINI_MODEL: "models/gemini-3.5-flash-lite" }).GEMINI_MODEL).toBe("models/gemini-3.5-flash-lite");
    warn.mockRestore();
  });

  it("names every missing variable", () => {
    expect(() => parseServerEnv({ SUPABASE_URL: valid.SUPABASE_URL, SESSION_SECRET: "" })).toThrow(
      /SUPABASE_SECRET_KEY is missing[\s\S]*SESSION_SECRET is missing/,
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
