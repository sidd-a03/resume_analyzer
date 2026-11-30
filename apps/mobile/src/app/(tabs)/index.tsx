import { useQuery } from "@tanstack/react-query"
import { router } from "expo-router"
import * as WebBrowser from "expo-web-browser"
import { Coins, ScanSearch } from "lucide-react-native"
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { AnalysisRow } from "@/components/analysis-row"
import { useTabBarSpace } from "@/components/tab-bar"
import { ScreenHeader } from "@/components/screen-header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Text } from "@/components/ui/text"
import { authClient } from "@/lib/auth-client"
import { webURL } from "@/lib/config"
import { balanceQuery, recentAnalysesQuery } from "@/lib/queries"
import { radius, space, useTheme } from "@/theme"

function greeting(hour: number) {
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets()
  const bottomSpace = useTabBarSpace()
  const { colors } = useTheme()
  const { data: session } = authClient.useSession()
  const balance = useQuery(balanceQuery)
  const recent = useQuery(recentAnalysesQuery)
  const firstName = session?.user.name.split(" ")[0] ?? "there"

  const refreshing = balance.isRefetching || recent.isRefetching
  function refresh() {
    void balance.refetch()
    void recent.refetch()
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl, paddingBottom: bottomSpace }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.mutedForeground} />}
    >
      <ScreenHeader eyebrow={greeting(new Date().getHours())} title={`Hi, ${firstName}`} />

      <Card style={styles.balance}>
        <View style={styles.balanceRow}>
          <View style={[styles.coin, { backgroundColor: colors.highlight }]}>
            <Coins size={20} color="#1d1c19" />
          </View>
          <View style={styles.flex}>
            <Text variant="label" tone="mutedForeground">
              Credits
            </Text>
            <Text variant="number">{balance.data?.balance ?? "–"}</Text>
          </View>
        </View>
        <Text variant="small" tone="mutedForeground">
          A full analysis uses 1 credit, a job match 2. Credits never expire.
        </Text>
        <Button
          variant="outline"
          label="Buy credits on the website"
          onPress={() => void WebBrowser.openBrowserAsync(`${webURL}/credits`)}
        />
      </Card>

      <Button
        label="Analyze a resume"
        icon={<ScanSearch size={19} color={colors.primaryForeground} />}
        onPress={() => router.navigate("/analyze")}
        style={styles.cta}
      />

      <View style={styles.sectionHead}>
        <Text variant="heading">Recent analyses</Text>
        {(recent.data?.length ?? 0) > 0 && (
          <Text variant="small" tone="mutedForeground" onPress={() => router.navigate("/history")}>
            See all
          </Text>
        )}
      </View>

      <Card style={styles.list}>
        {recent.isPending && <Text tone="mutedForeground">Loading…</Text>}
        {recent.isError && <Text tone="destructive">Couldn&apos;t load your analyses. Pull to retry.</Text>}
        {recent.data?.length === 0 && (
          <View style={styles.empty}>
            <Text tone="mutedForeground">No analyses yet.</Text>
            <Text variant="hand" tone="pen">
              upload your first resume ↑
            </Text>
          </View>
        )}
        {recent.data?.map((analysis, i) => (
          <View key={analysis.id} style={i > 0 && [styles.divider, { borderColor: colors.border }]}>
            <AnalysisRow analysis={analysis} />
          </View>
        ))}
      </Card>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl },
  flex: { flex: 1 },
  balance: { gap: space.lg },
  balanceRow: { flexDirection: "row", alignItems: "center", gap: space.lg },
  coin: { width: 48, height: 48, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  cta: { marginTop: space.lg },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: space.xxl,
    marginBottom: space.md,
  },
  list: { paddingVertical: space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.lg },
})
