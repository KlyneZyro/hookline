import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-redirect";

describe("safeNext", () => {
  it("allows internal paths", () => {
    expect(safeNext("/app/reports/123")).toBe("/app/reports/123");
    expect(safeNext("/app?status=new")).toBe("/app?status=new");
  });

  it.each([
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["javascript:alert(1)"],
    ["/app\n/x"],
    [""],
    [undefined],
    [42],
    ["/" + "a".repeat(600)],
  ])("rejects %s", (input) => {
    expect(safeNext(input)).toBe("/app");
  });
});
