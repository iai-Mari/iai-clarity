import React, { useState } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { fetchDashboardTopics, DashboardTopic } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function TopicCard({ topic, index, t }: { topic: DashboardTopic; index: number; t: (key: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"ideas" | "decisions" | "assumptions">("ideas");

  const tabData = activeTab === "ideas" ? topic.ideas
    : activeTab === "decisions" ? topic.decisions
    : topic.assumptions;

  return (
    <View>
      <Pressable
        style={[styles.card, expanded && styles.cardExpanded]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setExpanded((v) => !v);
        }}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <View style={styles.topicIcon}>
              <Feather name="layers" size={14} color={Colors.ACCENT} />
            </View>
            <View style={styles.cardTitleInfo}>
              <Text style={styles.topicName}>{topic.topic}</Text>
              <Text style={styles.sessionCount}>
                {topic.session_count} {t("dashboard_sessions")} · {t("dashboard_last_active")} {formatDate(topic.latest_date)}
              </Text>
            </View>
          </View>
          <Feather
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={Colors.TEXT_MUTED}
          />
        </View>

        {!expanded && topic.ideas.length > 0 && (
          <Text style={styles.previewText} numberOfLines={2}>
            {topic.ideas[0]}
          </Text>
        )}

        {expanded && (
          <View style={styles.expandedContent}>
            <View style={styles.tabRow}>
              {(["ideas", "decisions", "assumptions"] as const).map((tab) => {
                const count = tab === "ideas" ? topic.ideas.length
                  : tab === "decisions" ? topic.decisions.length
                  : topic.assumptions.length;
                const label = tab === "ideas" ? t("dashboard_ideas")
                  : tab === "decisions" ? t("dashboard_decisions")
                  : t("dashboard_assumptions");
                return (
                  <Pressable
                    key={tab}
                    style={[styles.tab, activeTab === tab && styles.tabActive]}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setActiveTab(tab);
                    }}
                  >
                    <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                      {label} ({count})
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tabData.length > 0 ? (
              <View style={styles.itemList}>
                {tabData.map((item, i) => (
                  <View key={i} style={styles.itemRow}>
                    <View style={[styles.dot, activeTab === "assumptions" && { backgroundColor: Colors.TEXT_SECONDARY }]} />
                    <Text style={styles.itemText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.emptyTab}>—</Text>
            )}

            {topic.sessions.length > 1 && (
              <View style={styles.timelineSection}>
                <Text style={styles.timelineLabel}>{t("dashboard_timeline")}</Text>
                {topic.sessions.slice(0, 5).map((s, i) => (
                  <View key={s.id} style={styles.timelineItem}>
                    <View style={styles.timelineDot} />
                    {i < Math.min(topic.sessions.length, 5) - 1 && <View style={styles.timelineLine} />}
                    <View style={styles.timelineContent}>
                      <Text style={styles.timelineDate}>{formatDate(s.date)}</Text>
                      <Text style={styles.timelineText} numberOfLines={2}>
                        {s.summary || s.user_message}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </Pressable>
    </View>
  );
}

function DashboardScreenInner() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { t } = useLocale();

  const {
    data: topics,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["/api/dashboard/topics"],
    queryFn: fetchDashboardTopics,
    enabled: !!session,
  });

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  const totalTopics = topics?.length ?? 0;
  const totalSessions = topics?.reduce((sum, tp) => sum + tp.session_count, 0) ?? 0;
  const mostRecent = topics?.length
    ? topics.reduce((latest, tp) => (tp.latest_date > latest ? tp.latest_date : latest), topics[0].latest_date)
    : null;

  const StatsHeader = totalTopics > 0 ? (
    <View style={styles.statsRow}>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>{totalTopics}</Text>
        <Text style={styles.statLabel}>{t("dashboard_stats_topics")}</Text>
      </View>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>{totalSessions}</Text>
        <Text style={styles.statLabel}>{t("dashboard_stats_sessions")}</Text>
      </View>
      <View style={styles.statCard}>
        <Text style={styles.statValue}>{mostRecent ? formatDate(mostRecent) : "—"}</Text>
        <Text style={styles.statLabel}>{t("dashboard_stats_recent")}</Text>
      </View>
    </View>
  ) : null;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("dashboard_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={Colors.ACCENT} />
        </View>
      ) : isError ? (
        <View style={styles.centered}>
          <Feather name="alert-circle" size={28} color={Colors.TEXT_MUTED} />
          <Text style={styles.errorMsg}>{t("could_not_load")}</Text>
          <Pressable style={styles.retryBtn} onPress={() => refetch()}>
            <Text style={styles.retryText}>{t("retry")}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={topics}
          keyExtractor={(item, index) => `${item.topic}-${index}`}
          renderItem={({ item, index }) => <TopicCard topic={item} index={index} t={t} />}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 16) },
          ]}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={StatsHeader}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={Colors.ACCENT}
            />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Feather name="grid" size={28} color={Colors.TEXT_MUTED} />
              <Text style={styles.emptyMsg}>{t("dashboard_no_topics")}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.BACKGROUND,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.BORDER,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  headerTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  statsRow: {
    flexDirection: "row" as const,
    gap: 10,
    marginBottom: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    padding: 14,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  statValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.3,
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.TEXT_SECONDARY,
    marginTop: 2,
    letterSpacing: 0.2,
  },
  listContent: {
    padding: 16,
    gap: 12,
    flexGrow: 1,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  emptyMsg: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 22,
  },
  errorMsg: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: Colors.SURFACE_2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  retryText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
  },
  card: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    padding: 16,
    gap: 10,
  },
  cardExpanded: {
    borderColor: "rgba(200,180,255,0.2)",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  topicIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.ACCENT_DIM,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitleInfo: {
    flex: 1,
    gap: 2,
  },
  topicName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  sessionCount: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
  },
  previewText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 20,
  },
  expandedContent: {
    gap: 14,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
    paddingTop: 14,
  },
  tabRow: {
    flexDirection: "row",
    gap: 6,
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: Colors.SURFACE_2,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  tabActive: {
    backgroundColor: Colors.ACCENT_DIM,
    borderColor: "rgba(200,180,255,0.3)",
  },
  tabText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
  },
  tabTextActive: {
    color: Colors.ACCENT,
  },
  itemList: {
    gap: 8,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingLeft: 2,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.ACCENT,
    marginTop: 7,
    flexShrink: 0,
  },
  itemText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 20,
    flex: 1,
  },
  emptyTab: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_MUTED,
    textAlign: "center",
    paddingVertical: 8,
  },
  timelineSection: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
    paddingTop: 12,
  },
  timelineLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  timelineItem: {
    flexDirection: "row",
    gap: 10,
    minHeight: 36,
  },
  timelineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.ACCENT_DIM,
    borderWidth: 1.5,
    borderColor: Colors.ACCENT,
    marginTop: 4,
    zIndex: 1,
  },
  timelineLine: {
    position: "absolute",
    left: 3,
    top: 12,
    bottom: -4,
    width: 1.5,
    backgroundColor: Colors.BORDER,
  },
  timelineContent: {
    flex: 1,
    gap: 2,
    paddingBottom: 8,
  },
  timelineDate: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.3,
  },
  timelineText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 19,
  },
});

export default function DashboardScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardScreenInner />
    </QueryClientProvider>
  );
}
