import type { BoqLine } from "@/lib/boq";

function cell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** UTF-8 BOM + CRLF makes Arabic CSV open reliably in common spreadsheet apps. */
export function buildBoqCsv(lines: BoqLine[], projectName = "ARCHON", floorName = "ground"): string {
  const rows: (string | number)[][] = [
    ["المشروع", projectName, "", ""],
    ["الطابق", floorName, "", ""],
    [],
    ["البند", "الكمية", "الوحدة", "ملاحظات"],
    ...lines.map(line => [line.title, line.quantity, line.unit, line.note ?? ""]),
  ];
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
