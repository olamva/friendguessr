import { expect, test } from "vitest";
import { langOf } from "./i18n";

test("uses Norwegian only when the preferred browser language is Norwegian", () => {
  expect(langOf("nb-NO,nb;q=0.9,en;q=0.8")).toBe("nb");
  expect(langOf("nn")).toBe("nb");
  expect(langOf("no,en;q=0.5")).toBe("nb");
  expect(langOf("en;q=0.5,nb")).toBe("nb");
  expect(langOf("en-US,nb;q=0.9")).toBe("en");
  expect(langOf("sv-SE,nb;q=0.8")).toBe("en");
  expect(langOf("*")).toBe("en");
  expect(langOf(null)).toBe("en");
});
