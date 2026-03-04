import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Platform,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { fetchRecap, fetchThread, RecapSession, ThreadMessage, MarketResearch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

function stripMarkdown(text: string): string {
  let result = text;
  result = result.replace(/\*\*\*([^*]+)\*\*\*/g, "$1");
  result = result.replace(/\*\*([^*]+)\*\*/g, "$1");
  result = result.replace(/^#{1,6}\s+/gm, "");
  result = result.replace(/```[\s\S]*?```/g, "");
  result = result.replace(/`([^`]+)`/g, "$1");
  result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)");
  result = result.replace(/^[-]\s+/gm, "\u2022 ");
  return result.trim();
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function MarketResearchSection({ mr, t }: { mr: MarketResearch; t: (key: string) => string }) {
  return (
    <View style={styles.mrContainer}>
      {mr.competitors?.length > 0 && (
        <View style={styles.mrSection}>
          <Text style={[styles.mrSectionTitle, { color: "#FF6B6B" }]}>{t("market_competitors")}</Text>
          {mr.competitors.map((c, i) => (
            <View key={i} style={[styles.mrCard, { borderColor: "rgba(255,107,107,0.15)" }]}>
              <Text style={styles.mrCardTitle}>{c.name}</Text>
              <Text style={styles.mrCardBody}>{c.what_they_do}</Text>
              {c.weakness ? <Text style={styles.mrWeakness}>{t("market_weakness")}: {c.weakness}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {mr.gaps?.length > 0 && (
        <View style={styles.mrSection}>
          <Text style={[styles.mrSectionTitle, { color: "#FFB74D" }]}>{t("market_gaps")}</Text>
          {mr.gaps.map((g, i) => (
            <View key={i} style={[styles.mrCard, { borderColor: "rgba(255,183,77,0.15)" }]}>
              <Text style={styles.mrCardTitle}>{g.area}</Text>
              <Text style={styles.mrCardBody}>{g.why_it_matters}</Text>
            </View>
          ))}
        </View>
      )}

      {mr.niches?.length > 0 && (
        <View style={styles.mrSection}>
          <Text style={[styles.mrSectionTitle, { color: "#6BCB77" }]}>{t("market_niches")}</Text>
          {mr.niches.map((n, i) => (
            <View key={i} style={[styles.mrCard, { borderColor: "rgba(107,203,119,0.15)" }]}>
              <Text style={styles.mrCardTitle}>{n.niche}</Text>
              <Text style={styles.mrCardBody}>{n.potential}</Text>
            </View>
          ))}
        </View>
      )}

      {mr.tools?.length > 0 && (
        <View style={styles.mrSection}>
          <Text style={[styles.mrSectionTitle, { color: "#BB86FC" }]}>{t("market_tools")}</Text>
          {mr.tools.map((tool, i) => (
            <View key={i} style={[styles.mrCard, { borderColor: "rgba(187,134,252,0.15)" }]}>
              <Text style={styles.mrCardTitle}>{tool.name}</Text>
              <Text style={styles.mrCardBody}>{tool.what_it_does}</Text>
              {tool.url ? <Text style={styles.mrUrl}>{tool.url}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {mr.mvp_route && (
        <View style={styles.mrSection}>
          <Text style={[styles.mrSectionTitle, { color: "#FF8A50" }]}>{t("market_mvp")}</Text>
          <View style={[styles.mrCard, { borderColor: "rgba(255,138,80,0.15)" }]}>
            <Text style={styles.mrCardTitle}>{mr.mvp_route.approach}</Text>
            {mr.mvp_route.steps?.map((step, i) => (
              <View key={i} style={styles.mvpStepRow}>
                <Text style={styles.mvpStepNum}>{i + 1}</Text>
                <Text style={styles.mrCardBody}>{step}</Text>
              </View>
            ))}
            {mr.mvp_route.timeline ? (
              <View style={styles.timelineBadge}>
                <Feather name="clock" size={11} color="#FF8A50" />
                <Text style={styles.timelineText}>{mr.mvp_route.timeline}</Text>
              </View>
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
}

function SessionCard({ session, index, t }: { session: RecapSession; index: number; t: (key: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);

  const handleExpand = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !expanded;
    setExpanded(next);
    if (next && !thread && session.topic) {
      setLoadingThread(true);
      try {
        const data = await fetchThread(session.topic);
        setThread(data);
      } catch {
        setThread(null);
      } finally {
        setLoadingThread(false);
      }
    }
  }, [expanded, thread, session.topic]);

  return (
    <View>
      <Pressable
        style={[styles.card, expanded && styles.cardExpanded]}
        onPress={handleExpand}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardMeta}>
            {session.topic ? (
              <View style={styles.topicChip}>
                <Text style={styles.topicText}>{session.topic}</Text>
              </View>
            ) : null}
            <Text style={styles.dateText}>{formatDate(session.created_at)}</Text>
          </View>
          <Feather
            name={expanded ? "chevron-up" : "chevron-down"}
            size={16}
            color={Colors.TEXT_MUTED}
          />
        </View>

        {session.summary ? (
          <Text style={styles.summaryText} numberOfLines={expanded ? undefined : 3}>
            {session.summary}
          </Text>
        ) : null}

        {expanded && (
          <View style={styles.expandedContent}>
            {loadingThread ? (
              <ActivityIndicator color={Colors.ACCENT} style={{ marginVertical: 12 }} />
            ) : thread && thread.length > 1 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>{t("full_conversation")} ({thread.length})</Text>
                {thread.map((msg, i) => (
                  <View key={msg.id} style={{ marginBottom: i < thread.length - 1 ? 16 : 0 }}>
                    <View style={styles.bubbleUser}>
                      <Text style={styles.bubbleUserText}>{msg.user_message}</Text>
                    </View>
                    {msg.ai_response ? (
                      <View style={styles.bubbleAi}>
                        <Text style={styles.bubbleAiText}>{stripMarkdown(msg.ai_response)}</Text>
                      </View>
                    ) : null}
                    {msg.next_question && i === thread.length - 1 ? (
                      <View style={styles.questionBox}>
                        <View style={styles.questionLine} />
                        <Text style={styles.questionText}>{msg.next_question}</Text>
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <>
                {session.user_message ? (
                  <View style={styles.section}>
                    <View style={styles.bubbleUser}>
                      <Text style={styles.bubbleUserText}>{session.user_message}</Text>
                    </View>
                  </View>
                ) : null}

                {session.ai_response ? (
                  <View style={styles.section}>
                    <View style={styles.bubbleAi}>
                      <Text style={styles.bubbleAiText}>{stripMarkdown(session.ai_response)}</Text>
                    </View>
                  </View>
                ) : null}

                {session.next_question ? (
                  <View style={styles.questionBox}>
                    <View style={styles.questionLine} />
                    <Text style={styles.questionText}>{session.next_question}</Text>
                  </View>
                ) : null}
              </>
            )}

            {session.extracted_decisions?.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>{t("decisions")}</Text>
                {session.extracted_decisions.map((d, i) => (
                  <View key={i} style={styles.listRow}>
                    <View style={styles.dot} />
                    <Text style={styles.sectionBody}>{d}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {session.assumptions?.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>{t("assumptions_label")}</Text>
                {session.assumptions.map((a, i) => (
                  <View key={i} style={styles.listRow}>
                    <View style={[styles.dot, { backgroundColor: Colors.TEXT_SECONDARY }]} />
                    <Text style={styles.sectionBody}>{a}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {session.market_research ? (
              <MarketResearchSection mr={session.market_research} t={t} />
            ) : null}
          </View>
        )}
      </Pressable>
    </View>
  );
}

function RecapScreenInner() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { t } = useLocale();
  const [topicFilter, setTopicFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const {
    data: sessions,
    isLoading,
    isError,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ["/api/recap", topicFilter],
    queryFn: () => fetchRecap(topicFilter || undefined),
    enabled: !!session,
  });

  const handleSearch = useCallback(() => {
    setTopicFilter(searchQuery.trim());
  }, [searchQuery]);

  const clearFilter = useCallback(() => {
    setSearchQuery("");
    setTopicFilter("");
  }, []);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("sessions_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Feather name="search" size={15} color={Colors.TEXT_MUTED} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("filter_topic")}
            placeholderTextColor={Colors.TEXT_MUTED}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
            autoCapitalize="none"
          />
          {searchQuery ? (
            <Pressable onPress={clearFilter}>
              <Feather name="x" size={15} color={Colors.TEXT_MUTED} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {topicFilter ? (
        <View style={styles.filterRow}>
          <View style={styles.filterChip}>
            <Text style={styles.filterChipText}>{topicFilter}</Text>
            <Pressable onPress={clearFilter}>
              <Feather name="x" size={12} color={Colors.ACCENT} />
            </Pressable>
          </View>
        </View>
      ) : null}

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
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => <SessionCard session={item} index={index} t={t} />}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 16) },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={Colors.ACCENT}
            />
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <Feather name="layers" size={28} color={Colors.TEXT_MUTED} />
              <Text style={styles.emptyMsg}>
                {topicFilter ? t("no_sessions_topic") : t("no_sessions")}
              </Text>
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
  searchRow: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.BORDER,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.SURFACE,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
  },
  filterRow: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
    flexDirection: "row",
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
  },
  filterChipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: Colors.ACCENT,
  },
  listContent: {
    padding: 16,
    gap: 10,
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    padding: 16,
    gap: 10,
    marginBottom: 10,
  },
  cardExpanded: {
    borderColor: "rgba(200,180,255,0.2)",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  topicChip: {
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  topicText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    color: Colors.ACCENT,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  dateText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
  },
  summaryText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 22,
  },
  expandedContent: {
    gap: 14,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
    paddingTop: 14,
  },
  section: {
    gap: 6,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  sectionBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 21,
    flex: 1,
  },
  listRow: {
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
    marginTop: 8,
    flexShrink: 0,
  },
  questionBox: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: Colors.QUESTION_BG,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.QUESTION_BORDER,
  },
  questionLine: {
    width: 2,
    borderRadius: 1,
    backgroundColor: Colors.ACCENT,
    flexShrink: 0,
  },
  questionText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.ACCENT,
    lineHeight: 20,
    flex: 1,
  },
  mrContainer: {
    gap: 16,
    marginTop: 4,
  },
  mrSection: {
    gap: 8,
  },
  mrSectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase" as const,
  },
  mrCard: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    gap: 4,
  },
  mrCardTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
  },
  mrCardBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 20,
    flex: 1,
  },
  mrWeakness: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#FFB74D",
    marginTop: 2,
  },
  mrUrl: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.ACCENT,
    marginTop: 2,
  },
  mvpStepRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 8,
    marginTop: 6,
  },
  mvpStepNum: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "#FF8A50",
    width: 18,
  },
  timelineBadge: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 5,
    marginTop: 10,
    alignSelf: "flex-start" as const,
    backgroundColor: "rgba(255,138,80,0.1)",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  timelineText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#FF8A50",
  },
  bubbleUser: {
    alignSelf: "flex-end" as const,
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 14,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "85%" as any,
    marginBottom: 6,
  },
  bubbleUserText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 21,
  },
  bubbleAi: {
    alignSelf: "flex-start" as const,
    backgroundColor: Colors.SURFACE_2,
    borderRadius: 14,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: "85%" as any,
    marginBottom: 6,
  },
  bubbleAiText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 21,
  },
});

export default function RecapScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <RecapScreenInner />
    </QueryClientProvider>
  );
}
