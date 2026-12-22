import { describe, expect, it } from "vitest";
import {
  countSystemElements,
  systemForKind,
  validateSystemElement,
  type PlanSystemElement,
} from "../lib/systems";

const element = (overrides: Partial<Omit<PlanSystemElement, "id" | "createdAt">> = {}) => ({
  system: "electrical" as const,
  kind: "light" as const,
  x: 2.5,
  y: 1.25,
  rotationDegrees: 90,
  label: "",
  ...overrides,
});

describe("building system plan elements", () => {
  it("maps electrical and plumbing symbols to their correct systems", () => {
    expect(systemForKind("light")).toBe("electrical");
    expect(systemForKind("distribution-board")).toBe("electrical");
    expect(systemForKind("sink")).toBe("plumbing");
    expect(systemForKind("floor-drain")).toBe("plumbing");
  });

  it("accepts valid metric coordinates and rotation", () => {
    expect(validateSystemElement(element())).toBeNull();
    expect(validateSystemElement(element({ x: -12.75, y: 30.2, rotationDegrees: 359 }))).toBeNull();
  });

  it("rejects mismatched system categories and invalid coordinates", () => {
    expect(validateSystemElement(element({ kind: "sink" }))).toContain("لا يتوافق");
    expect(validateSystemElement(element({ x: Number.NaN }))).toContain("إحداثيات");
    expect(validateSystemElement(element({ y: 1001 }))).toContain("إحداثيات");
    expect(validateSystemElement(element({ rotationDegrees: 360 }))).toContain("زاوية");
    expect(validateSystemElement(element({ label: "x".repeat(41) }))).toContain("40");
  });

  it("counts only elements belonging to the requested system", () => {
    const elements: PlanSystemElement[] = [
      { ...element(), id: "e1", createdAt: "2026-01-01" },
      { ...element({ kind: "outlet" }), id: "e2", createdAt: "2026-01-01" },
      { ...element({ system: "plumbing", kind: "toilet" }), id: "p1", createdAt: "2026-01-01" },
    ];
    expect(countSystemElements(elements, "electrical")).toBe(2);
    expect(countSystemElements(elements, "plumbing")).toBe(1);
  });
});
