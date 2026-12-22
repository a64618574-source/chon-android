import React, { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Platform, Share, Text, Pressable, View } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { Ionicons } from "@expo/vector-icons";
import { findClosedRooms, getProjectDrawing } from "@/lib/drawings";
import { getProjectOpenings } from "@/lib/openings";
import { getProjectFurniture } from "@/lib/furniture";
import { getProjectDimensions } from "@/lib/dimensions";
import { getProjectSystems, getProjectSystemRoutes } from "@/lib/systems";
import { buildPlanDxf } from "@/lib/dxf";
import { buildPlanPdf } from "@/lib/pdf";
import { calculateBillOfQuantities } from "@/lib/boq";
import { buildBoqCsv } from "@/lib/boq-csv";

export default function ExportScreen() {
  const { projectId, floorId } = useLocalSearchParams<{ projectId?: string; floorId?: string }>();
  const activeProjectId = typeof projectId === "string" ? projectId : "";
  const activeFloorId = typeof floorId === "string" ? floorId : "ground";
  const [dxf, setDxf] = useState("");
  const [pdf, setPdf] = useState("");
  const [csv, setCsv] = useState("");
  const [savingFormat, setSavingFormat] = useState<"DXF" | "PDF" | "CSV" | null>(null);
  const [counts, setCounts] = useState({ walls: 0, openings: 0, furniture: 0, dimensions: 0, electrical: 0, plumbing: 0, electricalRoutes: 0, plumbingRoutes: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        if (!activeProjectId) throw new Error("لم يتم تحديد المشروع.");
        const [drawing, openings, furniture, dimensions, systems, systemRoutes] = await Promise.all([
          getProjectDrawing(activeProjectId, activeFloorId),
          getProjectOpenings(activeProjectId, activeFloorId),
          getProjectFurniture(activeProjectId, activeFloorId),
          getProjectDimensions(activeProjectId, activeFloorId),
          getProjectSystems(activeProjectId, activeFloorId),
          getProjectSystemRoutes(activeProjectId, activeFloorId),
        ]);
        const output = buildPlanDxf({
          walls: drawing.walls,
          openings,
          furniture,
          dimensions,
          systems,
          systemRoutes,
          drawingName: `ARCHON_${activeFloorId}`,
        });
        const pdfOutput = buildPlanPdf({ walls: drawing.walls, openings, furniture, dimensions, systems, systemRoutes, projectName: `ARCHON ${activeProjectId}`, floorName: activeFloorId });
        const boq = calculateBillOfQuantities({ walls: drawing.walls, openings, rooms: findClosedRooms(drawing.walls), electricalCount: systems.filter(item => item.system === "electrical").length, plumbingCount: systems.filter(item => item.system === "plumbing").length });
        const csvOutput = buildBoqCsv(boq.lines, `ARCHON ${activeProjectId}`, activeFloorId);
        if (!alive) return;
        setDxf(output);
        setPdf(pdfOutput);
        setCsv(csvOutput);
        setCounts({ walls: drawing.walls.length, openings: openings.length, furniture: furniture.length, dimensions: dimensions.length, electrical: systems.filter(item => item.system === "electrical").length, plumbing: systems.filter(item => item.system === "plumbing").length, electricalRoutes: systemRoutes.filter(item => item.system === "electrical").length, plumbingRoutes: systemRoutes.filter(item => item.system === "plumbing").length });
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "تعذّر تجهيز التصدير.");
      } finally {
        if (alive) setLoading(false);
      }
    }
    void load();
    return () => { alive = false; };
  }, [activeProjectId, activeFloorId]);

  const toBase64 = (value: string) => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let output = "";
    for (let i = 0; i < value.length; i += 3) {
      const a = value.charCodeAt(i), hasB = i + 1 < value.length, hasC = i + 2 < value.length;
      const b = hasB ? value.charCodeAt(i + 1) : 0, c = hasC ? value.charCodeAt(i + 2) : 0;
      output += chars[a >> 2] + chars[((a & 3) << 4) | (b >> 4)] + (hasB ? chars[((b & 15) << 2) | (c >> 6)] : "=") + (hasC ? chars[c & 63] : "=");
    }
    return output;
  };

  const saveExportFile = async (format: "DXF" | "PDF" | "CSV") => {
    const content = format === "DXF" ? dxf : format === "PDF" ? pdf : csv;
    if (!content || Platform.OS !== "android") {
      setError("حفظ الملفات عبر مجلد الجهاز متاح حاليًا على Android فقط.");
      return;
    }
    setSavingFormat(format);
    setError("");
    setNotice("");
    try {
      const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permission.granted) return;
      const baseName = `ARCHON_${activeProjectId}_${activeFloorId}`.replace(/[^A-Za-z0-9_-]/g, "_");
      const mimeType = format === "DXF" ? "application/dxf" : format === "PDF" ? "application/pdf" : "text/csv";
      const uri = await FileSystem.StorageAccessFramework.createFileAsync(permission.directoryUri, `${baseName}.${format.toLowerCase()}`, mimeType);
      await FileSystem.writeAsStringAsync(uri, format === "PDF" ? toBase64(content) : content, {
        encoding: format === "PDF" ? FileSystem.EncodingType.Base64 : FileSystem.EncodingType.UTF8,
      });
      setNotice(`تم حفظ ملف ${format} داخل المجلد الذي اخترته.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `تعذّر حفظ ملف ${format}.`);
    } finally {
      setSavingFormat(null);
    }
  };

  const shareDxf = async () => {
    if (!dxf) return;
    try {
      await Share.share({ title: "ARCHON DXF", message: dxf });
    } catch {
      setError("تعذّرت مشاركة بيانات DXF.");
    }
  };

  return (
    <View className="flex-1 bg-[#080d14] px-4 pt-4">
      <View className="mb-5 flex-row items-center justify-between">
        <Pressable onPress={() => router.back()} className="h-10 w-10 items-center justify-center rounded-xl border border-[#243448] bg-[#111a25]">
          <Ionicons name="arrow-forward" size={20} color="#eef2f7" />
        </Pressable>
        <View className="flex-1 items-end px-3">
          <Text className="text-xs font-bold tracking-[3px] text-[#35d0e6]">ARCHON • EXPORT</Text>
          <Text className="mt-1 text-lg font-bold text-[#eef2f7]">تصدير المخطط</Text>
        </View>
        <Ionicons name="share-social-outline" size={22} color="#35d0e6" />
      </View>
      {error ? <Text className="mb-3 rounded-xl border border-[#f59e7244] bg-[#f59e7215] p-3 text-xs text-[#f59e72]">{error}</Text> : null}
      {notice ? <Text className="mb-3 rounded-xl border border-[#35d0e644] bg-[#35d0e615] p-3 text-xs text-[#8de7ef]">{notice}</Text> : null}
      <View className="rounded-2xl border border-[#243448] bg-[#111a25] p-4">
        <Text className="mb-1 text-base font-bold text-[#eef2f7]">ملف تبادل CAD • DXF 2000</Text>
        <Text className="mb-4 text-xs leading-5 text-[#8b9bb0]">يحوّل عناصر الطابق إلى كيانات CAD على طبقات منفصلة وبوحدة المتر.</Text>
        {[
          ["الجدران", counts.walls],
          ["الأبواب والنوافذ", counts.openings],
          ["الأثاث", counts.furniture],
          ["الأبعاد اليدوية", counts.dimensions],
          ["نقاط الكهرباء", counts.electrical],
          ["نقاط السباكة", counts.plumbing],
          ["مسارات الكهرباء", counts.electricalRoutes],
          ["مسارات السباكة", counts.plumbingRoutes],
        ].map(([label, value]) => (
          <View key={label} className="mb-2 flex-row items-center justify-between border-b border-[#243448] pb-2">
            <Text className="text-sm text-[#b8c4d4]">{label}</Text>
            <Text className="text-sm font-bold text-[#eef2f7]">{value}</Text>
          </View>
        ))}
        <Pressable onPress={() => void saveExportFile("DXF")} disabled={loading || !dxf || savingFormat !== null} className="mt-3 flex-row items-center justify-center gap-2 rounded-xl bg-[#35d0e6] p-4 disabled:opacity-40">
          <Ionicons name="download-outline" size={18} color="#08121a" />
          <Text className="font-bold text-[#08121a]">{savingFormat === "DXF" ? "جارٍ حفظ DXF..." : "حفظ ملف DXF"}</Text>
        </Pressable>
        <Pressable onPress={() => void saveExportFile("PDF")} disabled={loading || !pdf || savingFormat !== null} className="mt-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#35d0e6] p-4 disabled:opacity-40">
          <Ionicons name="document-text-outline" size={18} color="#35d0e6" />
          <Text className="font-bold text-[#35d0e6]">{savingFormat === "PDF" ? "جارٍ حفظ PDF..." : "حفظ مخطط PDF"}</Text>
        </Pressable>
        <Pressable onPress={() => void saveExportFile("CSV")} disabled={loading || !csv || savingFormat !== null} className="mt-2 flex-row items-center justify-center gap-2 rounded-xl border border-[#e8b04b] p-4 disabled:opacity-40">
          <Ionicons name="grid-outline" size={18} color="#e8b04b" />
          <Text className="font-bold text-[#e8b04b]">{savingFormat === "CSV" ? "جارٍ حفظ CSV..." : "حفظ جدول الكميات CSV"}</Text>
        </Pressable>
        <Pressable onPress={shareDxf} disabled={loading || !dxf} className="mt-2 flex-row items-center justify-center gap-2 rounded-xl bg-[#243448] p-3 disabled:opacity-40">
          <Ionicons name="share-outline" size={16} color="#eef2f7" />
          <Text className="text-xs font-bold text-[#eef2f7]">مشاركة نص DXF</Text>
        </Pressable>
      </View>
      <View className="mt-4 rounded-xl border border-[#e8b04b44] bg-[#e8b04b12] p-3">
        <Text className="text-xs leading-5 text-[#e8c98e]">اختر مجلدًا على جهاز Android لحفظ ملف DXF أو PDF أو CSV فعلي. ملف CSV يتضمن جدول الكميات ويمكن فتحه في تطبيقات الجداول. ملف PDF مخطط متجهي تخطيطي، وليس مستند اعتماد هندسي أو مخطط تنفيذ.</Text>
      </View>
    </View>
  );
}
