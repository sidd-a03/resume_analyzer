import { Tabs } from "expo-router/tabs"

import { TabBar } from "@/components/tab-bar"
import { useTheme } from "@/theme"

export default function TabsLayout() {
  const { colors } = useTheme()

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="analyze" options={{ title: "Analyze" }} />
      <Tabs.Screen name="history" options={{ title: "History" }} />
      <Tabs.Screen name="settings" options={{ title: "Settings" }} />
    </Tabs>
  )
}
