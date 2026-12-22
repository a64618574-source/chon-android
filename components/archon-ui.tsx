import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, View, type PressableProps } from "react-native";

export const COLORS = {
  bg: "#080d14",
  panel: "#111a25",
  panelAlt: "#162235",
  border: "#243448",
  text: "#eef2f7",
  muted: "#8b9bb0",
  gold: "#e8b04b",
  cyan: "#35d0e6",
  green: "#59c58a",
  orange: "#f59e72",
};

export function BrandHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View className="mb-5 flex-row items-center justify-between">
      <View>
        <Text className="text-xs font-bold tracking-[3px] text-[#e8b04b]">ARCHON</Text>
        <Text className="mt-1 text-2xl font-bold text-[#eef2f7]">{title}</Text>
        {subtitle ? <Text className="mt-1 text-sm text-[#8b9bb0]">{subtitle}</Text> : null}
      </View>
      <View className="h-11 w-11 items-center justify-center rounded-2xl border border-[#e8b04b55] bg-[#e8b04b18]">
        <Ionicons name="triangle-outline" size={23} color={COLORS.gold} />
      </View>
    </View>
  );
}

export function ActionButton({ children, icon, onPress, tone = "gold", ...props }: PressableProps & { children: React.ReactNode; icon?: keyof typeof Ionicons.glyphMap; tone?: "gold" | "cyan" | "dark" }) {
  const styles = tone === "cyan" ? "bg-[#35d0e6]" : tone === "dark" ? "border border-[#2a3b50] bg-[#162235]" : "bg-[#e8b04b]";
  const color = tone === "cyan" ? "#07131a" : tone === "gold" ? "#1c1303" : COLORS.text;
  return (
    <Pressable className={`min-h-12 flex-row items-center justify-center gap-2 rounded-2xl px-4 ${styles}`} {...props} onPress={onPress}>
      {icon ? <Ionicons name={icon} size={18} color={color} /> : null}
      <Text className="font-bold" style={{ color }}>{children}</Text>
    </Pressable>
  );
}

export function FeatureCard({ icon, title, description, onPress, accent = COLORS.cyan }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; onPress?: () => void; accent?: string }) {
  return (
    <Pressable className="flex-1 rounded-3xl border border-[#243448] bg-[#111a25] p-4 active:opacity-80" onPress={onPress}>
      <View className="mb-3 h-10 w-10 items-center justify-center rounded-2xl" style={{ backgroundColor: `${accent}22` }}>
        <Ionicons name={icon} size={21} color={accent} />
      </View>
      <Text className="text-base font-bold text-[#eef2f7]">{title}</Text>
      <Text className="mt-1 text-xs leading-5 text-[#8b9bb0]">{description}</Text>
    </Pressable>
  );
}

export function SectionTitle({ children, action, onAction }: { children: React.ReactNode; action?: string; onAction?: () => void }) {
  return (
    <View className="mb-3 flex-row items-center justify-between">
      <Text className="text-lg font-bold text-[#eef2f7]">{children}</Text>
      {action ? <Pressable onPress={onAction}><Text className="text-xs font-bold text-[#35d0e6]">{action}</Text></Pressable> : null}
    </View>
  );
}

export function Page({ children }: { children: React.ReactNode }) {
  return <ScrollView className="flex-1 bg-[#080d14]" contentContainerStyle={{ padding: 20, paddingBottom: 36 }}>{children}</ScrollView>;
}
