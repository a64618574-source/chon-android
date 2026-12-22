import type { WallSegment, DetectedRoom } from "./drawings";
import type { WallOpening } from "./openings";
import type { PlanSystemElement } from "./systems";
import { calculateBillOfQuantities } from "./boq";

export type AssistantProjectContext = {
  projectName: string;
  floorName: string;
  walls: WallSegment[];
  openings: WallOpening[];
  rooms: DetectedRoom[];
  systems: PlanSystemElement[];
};

const format = (value: number) => Number.isFinite(value) ? value.toFixed(2) : "0.00";
const wallLength = (walls: WallSegment[]) => walls.reduce(
  (sum, wall) => sum + Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y), 0,
);

function projectSummary(context: AssistantProjectContext): string {
  const length = wallLength(context.walls);
  const electrical = context.systems.filter(item => item.system === "electrical").length;
  const plumbing = context.systems.filter(item => item.system === "plumbing").length;
  const area = context.rooms.reduce((sum, room) => sum + room.areaSquareMeters, 0);
  return [
    `المشروع: ${context.projectName} — ${context.floorName}.`,
    `المخطط يحتوي على ${context.walls.length} جدارًا بطول إجمالي ${format(length)} م.`,
    `الغرف المغلقة المكتشفة: ${context.rooms.length}، ومساحتها المجمعة ${format(area)} م².`,
    `الفتحات المسجلة: ${context.openings.length}، ونقاط الكهرباء: ${electrical}، ونقاط السباكة: ${plumbing}.`,
  ].join("\n");
}

export function buildAssistantReply(message: string, context: AssistantProjectContext | null): string {
  const prompt = message.trim().toLocaleLowerCase();
  if (!prompt) return "اكتب طلبك حتى أتمكن من مساعدتك.";
  if (!context) return "لا يوجد مشروع محفوظ حتى الآن. أنشئ مشروعًا أولًا، ثم ارجع إليّ لأحلل مخططه وبياناته.";

  const summary = projectSummary(context);
  if (/صمم|تصميم|وزع|توزيع|غرفة|مطبخ|نوم|معيشة/.test(prompt)) {
    const dimensions = prompt.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)/);
    if (dimensions) {
      const width = Number(dimensions[1].replace(",", "."));
      const depth = Number(dimensions[2].replace(",", "."));
      if (width > 0 && depth > 0 && width <= 100 && depth <= 100) {
        return [
          `مقترح تصميم مبدئي لمساحة ${format(width)} × ${format(depth)} م (المساحة ${format(width * depth)} م²):`,
          "1. ابدأ بتحديد مكان الباب ومسار الحركة قبل توزيع الأثاث.",
          "2. اترك ممرًا واضحًا ومريحًا، ولا تضع الأثاث أمام الأبواب أو النوافذ.",
          "3. وزّع القطع الكبيرة أولًا، ثم أضف وحدات التخزين والإضاءة.",
          "4. حدّد مواقع الكهرباء والإنارة بعد تثبيت توزيع الأثاث.",
          "هذا تصور نصي فقط؛ لم أضف جدرانًا أو أثاثًا إلى ملف الرسم. أرسل نوع الغرفة ومواقع الأبواب والنوافذ لأخصص المقترح.",
          summary,
        ].join("\n");
      }
    }
    return "أستطيع إعداد تصور توزيع مبدئي، لكن أحتاج أبعاد الغرفة (مثل 4×5 م) ونوعها ومواقع الباب والنافذة. حاليًا أقدّم مقترحات نصية ولا أغيّر عناصر الرسم تلقائيًا.\n\n" + summary;
  }

  if (/كم|كمي|boq|بلاط|بلوك|لياس|دهان|مساح|تكلف/.test(prompt)) {
    const boq = calculateBillOfQuantities({
      walls: context.walls,
      openings: context.openings,
      rooms: context.rooms,
      wallHeightMeters: 3,
      electricalCount: context.systems.filter(item => item.system === "electrical").length,
      plumbingCount: context.systems.filter(item => item.system === "plumbing").length,
    });
    return [
      "حصر أولي من بيانات المخطط (على افتراض ارتفاع جدار 3 م):",
      `• طول الجدران: ${format(boq.wallLengthMeters)} م.`,
      `• مساحة الجدران الصافية: ${format(boq.netWallAreaSquareMeters)} م².`,
      `• مساحة الغرف المكتشفة: ${format(boq.floorAreaSquareMeters)} م².`,
      `• اللياسة التقديرية للوجهين: ${format(boq.lines.find(line => line.code === "PLASTER")?.quantity ?? 0)} م².`,
      `• البلاط التقديري: ${boq.lines.find(line => line.code === "TILES")?.quantity ?? 0} قطعة (مقاس افتراضي 60×60 سم وهدر 5%).`,
      "هذه أرقام استرشادية وليست كشفًا تنفيذيًا؛ راجع المقاسات ومواصفات المواد قبل الشراء.",
    ].join("\n");
  }

  if (/غرف|الغرف|مساح/.test(prompt)) {
    if (!context.rooms.length) return "لم أكتشف غرفًا مغلقة في هذا الطابق بعد. تأكد أن الجدران تلتقي لتكوين حدود مغلقة، وأن نقاط نهاياتها متطابقة.";
    return "الغرف المغلقة المكتشفة:\n" + context.rooms.map((room, index) =>
      `${index + 1}. مساحة ${format(room.areaSquareMeters)} م² — محيط ${format(room.perimeterMeters)} م.`,
    ).join("\n") + "\n\nيعالج المحرك الجدران المشتركة ونقاط التقاطع الهندسية؛ راجع حدود الغرف والقياسات على المخطط قبل اعتمادها.";
  }

  if (/باب|نافذ|فتح/.test(prompt)) {
    const wallIds = new Set(context.walls.map(wall => wall.id));
    const orphaned = context.openings.filter(opening => !wallIds.has(opening.wallId));
    return `الطابق يحتوي على ${context.openings.length} فتحة مسجلة: ${context.openings.filter(item => item.kind === "door").length} أبواب و${context.openings.filter(item => item.kind === "window").length} نوافذ. ${orphaned.length ? `تنبيه: ${orphaned.length} فتحة غير مرتبطة بجدار موجود.` : "كل الفتحات مرتبطة بجدار موجود."}`;
  }

  if (/كهرب|سباك|نقاط|خدمات/.test(prompt)) {
    const electrical = context.systems.filter(item => item.system === "electrical");
    const plumbing = context.systems.filter(item => item.system === "plumbing");
    return `نقاط الخدمات المسجلة: ${electrical.length} كهرباء و${plumbing.length} سباكة.\nالكهرباء: ${electrical.map(item => item.kind).join("، ") || "لا توجد نقاط"}.\nالسباكة: ${plumbing.map(item => item.kind).join("، ") || "لا توجد نقاط"}.\n\nهذه مراجعة للعدد والأنواع فقط، وليست تدقيقًا لكود التمديدات أو السلامة.`;
  }

  if (/تعارض|خطأ|راجع|افحص|مشكلة/.test(prompt)) {
    const zeroWalls = context.walls.filter(wall => Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) < 0.001);
    const wallIds = new Set(context.walls.map(wall => wall.id));
    const orphaned = context.openings.filter(opening => !wallIds.has(opening.wallId));
    const issues = [
      zeroWalls.length ? `• ${zeroWalls.length} جدار بطول شبه صفري.` : "",
      orphaned.length ? `• ${orphaned.length} فتحة غير مرتبطة بجدار موجود.` : "",
      !zeroWalls.length && !orphaned.length ? "• لم أجد أخطاء هندسية بسيطة ضمن الفحوص المتاحة." : "",
    ].filter(Boolean);
    return "فحص أولي للبيانات:\n" + issues.join("\n") + "\n\nهذا ليس نظام كشف تعارضات هندسيًا كاملًا؛ لا يفحص الأحمال الإنشائية أو مسارات الخدمات أو اشتراطات الكود.";
  }

  return summary + "\n\nيمكنك سؤالي عن أطوال الجدران، الغرف، الفتحات، نقاط الخدمات أو حصر الكميات. ولتصور غرفة، اكتب مثلًا: «صمم غرفة نوم 4×5 م».";
}
