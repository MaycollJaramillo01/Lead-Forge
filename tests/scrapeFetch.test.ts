import { afterEach, describe, expect, it, vi } from "vitest";
import { parseJsonArrayEnv } from "@/lib/providers/scrapeFetch";

describe("parseJsonArrayEnv", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("parses a valid JSON array", () => {
    vi.stubEnv("TEST_SOURCES", '[{"id":"a"},{"id":"b"}]');
    expect(parseJsonArrayEnv<{ id: string }>("TEST_SOURCES")).toEqual([{ id: "a" }, { id: "b" }]);
  });

  it("returns [] when the env var is unset", () => {
    vi.stubEnv("TEST_SOURCES", "");
    expect(parseJsonArrayEnv("TEST_SOURCES")).toEqual([]);
  });

  it("returns [] instead of throwing on malformed JSON", () => {
    vi.stubEnv("TEST_SOURCES", "{not json");
    expect(parseJsonArrayEnv("TEST_SOURCES")).toEqual([]);
  });

  it("returns [] when the JSON parses but isn't an array", () => {
    vi.stubEnv("TEST_SOURCES", '{"id":"a"}');
    expect(parseJsonArrayEnv("TEST_SOURCES")).toEqual([]);
  });
});
