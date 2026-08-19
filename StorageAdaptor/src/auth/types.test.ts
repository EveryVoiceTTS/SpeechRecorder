import { describe, expect, it } from "vitest";
import { isUserRole } from "./types";

describe("isUserRole", () => {
  it.each(["speaker", "reviewer", "coordinator", "operator"])(
    "accepts %s",
    (role) => {
      expect(isUserRole(role)).toBe(true);
    },
  );

  it.each([
    ["an unsupported string", "administrator"],
    ["an empty string", ""],
    ["a number", 1],
    ["null", null],
    ["an array", ["speaker"]],
  ])("rejects %s", (_description, value) => {
    expect(isUserRole(value)).toBe(false);
  });
});
