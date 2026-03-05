import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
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
import { fetchDashboardTopics, DashboardTopic, fetchBusinessPlans, BusinessPlanSummary } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useGuest } from "@/lib/guest-context";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function TopicRow({ topic, t, isLast, existingPlan }: { topic: DashboardTopic; t: (k: string) => string; isLast: boolean; existingPlan?: BusinessPlanSummary }) {
  const [expanded, setExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"ideas" | "decisions" | "assumptions">("ideas");

  const tabData = activeTab === "ideas" ? topic.ideas
    : activeTab === "decisions" ? topic.decisions
    : topic.assumptions;

  const ideaCount = topic.ideas.length;
  const decisionCount = topic.decisions.length;
  const assumptionCount = topic.assumptions.length;

  const latestSummary = topic.sessions?.[0]?.summary ?? null;
  const canGeneratePlan = topic.session_count >= 1;

  return (
    <Pressable
      style={[styles.topicRow, !isLast && styles.topicRowBorder]}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setExpanded((v) => !v);
      }}
    >
      <View style={styles.topicRowHeader}>
        <View style={styles.topicRowLeft}>
          <Text style={styles.topicRowName} numberOfLines={1}>{topic.topic}</Text>
          <View style={styles.topicRowMeta}>
            <Text style={styles.topicRowDate}>{formatDate(topic.latest_date)}</Text>
            <View style={styles.metaDot} />
            <Text style={styles.topicRowDate}>{topic.session_count} {t("dashboard_sessions")}</Text>
          </View>
          {latestSummary ? (
            <Text style={styles.topicSummarySnippet} numberOfLines={2}>{latestSummary}</Text>
          ) : null}
        </View>
        <View style={styles.topicRowRight}>
          <View style={styles.badgeRow}>
            {ideaCount > 0 && (
              <View style={styles.badge}>
                <Feather name="zap" size={9} color={Colors.ACCENT} />
                <Text style={styles.badgeText}>{ideaCount}</Text>
              </View>
            )}
            {decisionCount > 0 && (
              <View style={[styles.badge, styles.badgeGreen]}>
                <Feather name="check-circle" size={9} color="#6BCB77" />
                <Text style={[styles.badgeText, { color: "#6BCB77" }]}>{decisionCount}</Text>
              </View>
            )}
            {assumptionCount > 0 && (
              <View style={[styles.badge, styles.badgeOrange]}>
                <Feather name="alert-triangle" size={9} color="#FFB74D" />
                <Text style={[styles.badgeText, { color: "#FFB74D" }]}>{assumptionCount}</Text>
              </View>
            )}
          </View>
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={14} color={Colors.TEXT_MUTED} />
        </View>
      </View>

      {expanded && (
        <View style={styles.expandedContent}>
          <View style={styles.tabRow}>
            {(["ideas", "decisions", "assumptions"] as const).map((tab) => {
              const count = tab === "ideas" ? ideaCount : tab === "decisions" ? decisionCount : assumptionCount;
              const label = tab === "ideas" ? t("dashboard_ideas") : tab === "decisions" ? t("dashboard_decisions") : t("dashboard_assumptions");
              return (
                <Pressable
                  key={tab}
                  style={[styles.tab, activeTab === tab && styles.tabActive]}
                  onPress={() => { Haptics.selectionAsync(); setActiveTab(tab); }}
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
              {tabData.slice(0, 5).map((item, i) => (
                <View key={i} style={styles.itemRow}>
                  <View style={[
                    styles.itemDot,
                    activeTab === "decisions" && { backgroundColor: "#6BCB77" },
                    activeTab === "assumptions" && { backgroundColor: "#FFB74D" },
                  ]} />
                  <Text style={styles.itemText}>{item}</Text>
                </View>
              ))}
              {tabData.length > 5 && (
                <Text style={styles.moreText}>+{tabData.length - 5} more</Text>
              )}
            </View>
          ) : (
            <Text style={styles.emptyTab}>-</Text>
          )}

          {existingPlan ? (
            <Pressable
              style={styles.bplanViewBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push({ pathname: "/business-plan", params: { topic: topic.topic, planId: existingPlan.id } });
              }}
            >
              <Feather name="file-text" size={13} color="#6BCB77" />
              <Text style={styles.bplanViewText}>{t("bplan_view")}</Text>
            </Pressable>
          ) : (
            <Pressable
              style={styles.bplanGenBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push({ pathname: "/business-plan", params: { topic: topic.topic } });
              }}
            >
              <Feather name="briefcase" size={13} color="#C8B4FF" />
              <Text style={styles.bplanGenText}>{t("bplan_button")}</Text>
            </Pressable>
          )}
        </View>
      )}
    </Pressable>
  );
}

function GuestBannerDash({ t, onSignUp }: { t: (k: string) => string; onSignUp: () => void }) {
  return (
    <View style={{ backgroundColor: "rgba(79,166,255,0.12)", borderRadius: 12, padding: 16, marginHorizontal: 16, marginTop: 12, marginBottom: 8, borderWidth: 1, borderColor: "rgba(79,166,255,0.2)" }}>
      <Text style={{ fontFamily: "Inter_400Regular", fontSize: 13, color: "#4FA6FF", lineHeight: 20, marginBottom: 12 }}>{t("guest_banner")}</Text>
      <Pressable style={{ backgroundColor: Colors.ACCENT, borderRadius: 8, paddingVertical: 10, alignItems: "center" as const }} onPress={onSignUp}>
        <Text style={{ fontFamily: "Inter_600SemiBold", fontSize: 14, color: "#fff" }}>{t("guest_create_account")}</Text>
      </Pressable>
    </View>
  );
}

function DashboardScreenInner() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { isGuest, exitGuestMode } = useGuest();
  const { t } = useLocale();
  const [showAll, setShowAll] = useState(false);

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

  const { data: businessPlans } = useQuery({
    queryKey: ["/api/business-plans"],
    queryFn: fetchBusinessPlans,
    enabled: !!session,
  });

  const plansByTopic = useMemo(() => {
    const map: Record<string, BusinessPlanSummary> = {};
    if (businessPlans) {
      for (const bp of businessPlans) {
        const key = bp.topic.toLowerCase();
        if (!map[key]) map[key] = bp;
      }
    }
    return map;
  }, [businessPlans]);

  const stats = useMemo(() => {
    if (!topics?.length) return null;
    const totalTopics = topics.length;
    const totalSessions = topics.reduce((sum, tp) => sum + tp.session_count, 0);
    const totalIdeas = topics.reduce((sum, tp) => sum + tp.ideas.length, 0);
    const totalDecisions = topics.reduce((sum, tp) => sum + tp.decisions.length, 0);
    const sorted = [...topics].sort((a, b) => b.session_count - a.session_count);
    const topTopic = sorted[0];
    return { totalTopics, totalSessions, totalIdeas, totalDecisions, topTopic };
  }, [topics]);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const displayTopics = showAll ? topics : topics?.slice(0, 5);
  const hasMore = (topics?.length ?? 0) > 5;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("dashboard_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      {isGuest && (
        <GuestBannerDash t={t} onSignUp={async () => {
          await exitGuestMode();
          router.replace("/");
        }} />
      )}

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
      ) : !topics?.length ? (
        <View style={styles.centered}>
          <Feather name="grid" size={28} color={Colors.TEXT_MUTED} />
          <Text style={styles.emptyMsg}>{t("dashboard_no_topics")}</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
          ]}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={Colors.ACCENT} />
          }
        >
          {stats && (
            <View style={styles.insightsSection}>
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statValue}>{stats.totalTopics}</Text>
                  <Text style={styles.statLabel}>{t("dashboard_stats_topics")}</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statValue}>{stats.totalSessions}</Text>
                  <Text style={styles.statLabel}>{t("dashboard_stats_sessions")}</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={[styles.statValue, { color: Colors.ACCENT }]}>{stats.totalIdeas}</Text>
                  <Text style={styles.statLabel}>{t("dashboard_total_ideas")}</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={[styles.statValue, { color: "#6BCB77" }]}>{stats.totalDecisions}</Text>
                  <Text style={styles.statLabel}>{t("dashboard_total_decisions")}</Text>
                </View>
              </View>

              {stats.topTopic && (
                <View style={styles.topTopicCard}>
                  <Text style={styles.topTopicLabel}>{t("dashboard_top_topic")}</Text>
                  <Text style={styles.topTopicName}>{stats.topTopic.topic}</Text>
                  <Text style={styles.topTopicMeta}>
                    {stats.topTopic.session_count} {t("dashboard_sessions")} · {stats.topTopic.ideas.length} {t("dashboard_ideas").toLowerCase()} · {stats.topTopic.decisions.length} {t("dashboard_decisions").toLowerCase()}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.topicListCard}>
            {displayTopics?.map((topic, i) => (
              <TopicRow
                key={`${topic.topic}-${i}`}
                topic={topic}
                t={t}
                isLast={i === (displayTopics?.length ?? 0) - 1 && !hasMore}
                existingPlan={plansByTopic[topic.topic.toLowerCase()]}
              />
            ))}
            {hasMore && (
              <Pressable
                style={styles.showAllBtn}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowAll((v) => !v);
                }}
              >
                <Text style={styles.showAllText}>
                  {showAll ? t("dashboard_show_less") : `${t("dashboard_show_all")} (${topics?.length})`}
                </Text>
                <Feather name={showAll ? "chevron-up" : "chevron-down"} size={14} color={Colors.ACCENT} />
              </Pressable>
            )}
          </View>
        </ScrollView>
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
  scrollContent: {
    padding: 16,
    gap: 16,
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
  insightsSection: {
    gap: 12,
  },
  statsGrid: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    gap: 10,
  },
  statCard: {
    width: "47%" as any,
    flexGrow: 1,
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    padding: 14,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  statValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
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
  topTopicCard: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.15)",
    gap: 4,
  },
  topTopicLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    color: Colors.ACCENT,
    letterSpacing: 0.8,
    textTransform: "uppercase" as const,
  },
  topTopicName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  topTopicMeta: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
  },
  topicListCard: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    overflow: "hidden" as const,
  },
  topicRow: {
    padding: 14,
    gap: 10,
  },
  topicRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.BORDER,
  },
  topicRowHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
  },
  topicRowLeft: {
    flex: 1,
    gap: 2,
    marginRight: 12,
  },
  topicRowName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  topicRowMeta: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.TEXT_MUTED,
  },
  topicRowDate: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
  },
  topicRowRight: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },
  badgeRow: {
    flexDirection: "row" as const,
    gap: 4,
  },
  badge: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 3,
    backgroundColor: Colors.ACCENT_DIM,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeGreen: {
    backgroundColor: "rgba(107,203,119,0.12)",
  },
  badgeOrange: {
    backgroundColor: "rgba(255,183,77,0.12)",
  },
  badgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    color: Colors.ACCENT,
  },
  expandedContent: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
    paddingTop: 10,
  },
  tabRow: {
    flexDirection: "row" as const,
    gap: 6,
  },
  tab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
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
    gap: 6,
  },
  itemRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 8,
    paddingLeft: 2,
  },
  itemDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.ACCENT,
    marginTop: 6,
    flexShrink: 0,
  },
  itemText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 18,
    flex: 1,
  },
  moreText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
    paddingLeft: 14,
  },
  emptyTab: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_MUTED,
    textAlign: "center" as const,
    paddingVertical: 8,
  },
  showAllBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 6,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
  },
  showAllText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.ACCENT,
  },
  topicSummarySnippet: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
    lineHeight: 17,
    marginTop: 4,
  },
  bplanGenBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 7,
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 8,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
    marginTop: 4,
  },
  bplanGenText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: "#C8B4FF",
  },
  bplanViewBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 7,
    backgroundColor: "rgba(107,203,119,0.08)",
    borderRadius: 8,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "rgba(107,203,119,0.2)",
    marginTop: 4,
  },
  bplanViewText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: "#6BCB77",
  },
});

export default function DashboardScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardScreenInner />
    </QueryClientProvider>
  );
}
