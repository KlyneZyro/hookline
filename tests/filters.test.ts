import { describe, expect, it } from "vitest";
import { parseFilters, sanitizeSearch } from "@/lib/filters";

describe("queue filters", () => {
  it("accepts known values", () => {
    expect(parseFilters({ status: "new", level: "high", q: "invoice" })).toEqual({ status: "new", level: "high", q: "invoice" });
  });

  it("drops unknown enum values instead of passing them to the database", () => {
    expect(parseFilters({ status: "deleted", level: "critical" })).toEqual({ status: undefined, level: undefined, q: undefined });
  });

  it("uses the first value when a param is repeated", () => {
    expect(parseFilters({ status: ["triaging", "new"] }).status).toBe("triaging");
  });

  it("strips PostgREST filter syntax from search terms", () => {
    expect(sanitizeSearch("x,org_id.eq.123)")).toBe("x org_id eq 123");
    expect(sanitizeSearch("%%%")).toBe("");
  });
});
