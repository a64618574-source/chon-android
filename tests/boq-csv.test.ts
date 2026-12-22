import { describe, expect, it } from "vitest";
import { buildBoqCsv } from "../lib/boq-csv";

describe("buildBoqCsv", () => {
  it("includes an Excel-friendly UTF-8 BOM and Arabic headings", () => {
    const csv = buildBoqCsv([{ code: "W", title: "لياسة الجدران", unit: "m²", quantity: 12.5 }], "مشروع تجريبي", "الأرضي");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("المشروع,مشروع تجريبي");
    expect(csv).toContain("البند,الكمية,الوحدة,ملاحظات");
    expect(csv).toContain("لياسة الجدران,12.5,m²,");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("escapes commas, quotes, and line breaks in user-provided text", () => {
    const csv = buildBoqCsv([{ code: "X", title: 'بند, "خاص"', unit: "قطعة", quantity: 2, note: "سطر أول\nسطر ثان" }]);
    expect(csv).toContain('"بند, ""خاص"""');
    expect(csv).toContain('"سطر أول\nسطر ثان"');
  });
});
