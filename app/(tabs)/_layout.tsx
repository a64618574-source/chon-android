import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Platform } from "react-native";

import { HapticTab } from "@/components/haptic-tab";

const icons: Record<string, keyof typeof Ionicons.glyphMap> = { index: "home-outline", projects: "folder-open-outline", studio: "create-outline", assistant: "sparkles-outline", account: "person-circle-outline" };

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Platform.OS === "web" ? 12 : Math.max(insets.bottom, 8);
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarButton: HapticTab, tabBarActiveTintColor: "#e8b04b", tabBarInactiveTintColor: "#8b9bb0", tabBarStyle: { paddingTop: 8, paddingBottom: bottomPadding, height: 56 + bottomPadding, backgroundColor: "#111a25", borderTopColor: "#243448", borderTopWidth: 0.5 }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name] ?? "ellipse-outline"} size={size} color={String(color)} /> })}>
    <Tabs.Screen name="index" options={{ title: "الرئيسية" }} />
    <Tabs.Screen name="projects" options={{ title: "مشاريعي" }} />
    <Tabs.Screen name="studio" options={{ title: "الهندسة" }} />
    <Tabs.Screen name="assistant" options={{ title: "المساعد" }} />
    <Tabs.Screen name="account" options={{ title: "حسابي" }} />
  </Tabs>;
}
