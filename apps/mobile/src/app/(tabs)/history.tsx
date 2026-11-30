import { useInfiniteQuery } from "@tanstack/react-query"
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { AnalysisRow } from "@/components/analysis-row"
import { useTabBarSpace } from "@/components/tab-bar"
import { ScreenHeader } from "@/components/screen-header"
import { Text } from "@/components/ui/text"
import { historyQuery } from "@/lib/queries"
import { space, useTheme } from "@/theme"

/** Every analysis, 20 at a time. A FlatList because this list only grows. */
export default function HistoryScreen() {
  const insets = useSafeAreaInsets()
  const bottomSpace = useTabBarSpace()
  const { colors } = useTheme()
  const history = useInfiniteQuery(historyQuery)
  const items = history.data?.pages.flatMap((page) => page.items) ?? []
  const total = history.data?.pages[0]?.total

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <AnalysisRow analysis={item} />}
      ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: colors.border }]} />}
      ListHeaderComponent={
        <ScreenHeader
          eyebrow="History"
          title="Your analyses"
          description={total !== undefined ? `${total} in total, newest first.` : undefined}
        />
      }
      ListEmptyComponent={
        history.isPending ? (
          <ActivityIndicator color={colors.mutedForeground} />
        ) : history.isError ? (
          <Text tone="destructive">Couldn&apos;t load your analyses. Pull to retry.</Text>
        ) : (
          <Text tone="mutedForeground">Nothing here yet. Your analyses will show up here.</Text>
        )
      }
      ListFooterComponent={
        history.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.mutedForeground} /> : undefined
      }
      onEndReached={() => {
        if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage()
      }}
      onEndReachedThreshold={0.4}
      refreshControl={
        <RefreshControl
          refreshing={history.isRefetching && !history.isFetchingNextPage}
          onRefresh={() => void history.refetch()}
          tintColor={colors.mutedForeground}
        />
      }
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl, paddingBottom: bottomSpace }]}
    />
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl },
  divider: { height: StyleSheet.hairlineWidth },
  footer: { marginTop: space.lg },
})
