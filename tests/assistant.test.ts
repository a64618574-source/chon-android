import { describe, expect, it } from "vitest";
import { buildAssistantReply, type AssistantProjectContext } from "../lib/assistant";

const context: AssistantProjectContext = {
  projectName: "شقة تجريبية",
  floorName: "الطابق الأرضي",
  walls: [
    { id: "w1", start: { x: 0, y: 0 }, end: { x: 4, y: 0 } },
    { id: "w2", start: { x: 4, y: 0 }, end: { x: 4, y: 3 } },
  ],
  openings: [
    { id: "d1", wallId: "w1", kind: "door", offsetMeters: 1, widthMeters: 0.9, heightMeters: 2.1, sillHeightMeters: 0, createdAt: new Date(0).toISOString() },
  ],
  rooms: [{ id: "r1", areaSquareMeters: 12, perimeterMeters: 14, points: [] }],
  systems: [
    { id: "e1", system: "electrical", kind: "light", x: 1, y: 1, rotationDegrees: 0, label: "L1", createdAt: new Date(0).toISOString() },
    { id: "p1", system: "plumbing", kind: "sink", x: 2, y: 1, rotationDegrees: 0, label: "S1", createdAt: new Date(0).toISOString() },
  ],
};

describe("buildAssistantReply", () => {
  it("summarizes actual project geometry", () => {
    const reply = buildAssistantReply("اعطني ملخص المشروع", context);
    expect(reply).toContain("شقة تجريبية");
    expect(reply).toContain("7.00 م");
    expect(reply).toContain("12.00 م²");
  });

  it("creates a dimension-aware conceptual room brief without claiming to draw", () => {
    const reply = buildAssistantReply("صمم غرفة نوم 4×5 م", context);
    expect(reply).toContain("20.00 م²");
    expect(reply).toContain("لم أضف جدرانًا");
  });

  it("answers quantity questions from the current plan", () => {
    const reply = buildAssistantReply("كم مساحة الجدران؟", context);
    expect(reply).toContain("مساحة الجدران الصافية");
    expect(reply).toContain("بلاط");
  });

  it("reports unlinked openings during a basic review", () => {
    const broken = { ...context, openings: [...context.openings, { ...context.openings[0], id: "orphan", wallId: "missing" }] };
    expect(buildAssistantReply("افحص المخطط", broken)).toContain("فتحة غير مرتبطة");
  });

  it("asks for a project before analyzing", () => {
    expect(buildAssistantReply("حلل المخطط", null)).toContain("أنشئ مشروعًا");
  });
});
