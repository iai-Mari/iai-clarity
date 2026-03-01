import React, { useState, useEffect } from "react";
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
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import * as SecureStore from "expo-secure-store";
import { Feather } from "@expo/vector-icons";
import { fetchDailyBrief, DailyBriefResponse } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

const URGENCY_COLORS: Record<string, string> = {
  high: "#FF4D6D",
  medium: "#FFB74D",
  low: "#6BCB77",
};

function UrgencyBadge({ urgency, t }: { urgency: string; t: (k: string) => string }) {
  const color = URGENCY_COLORS[urgency] ?? Colors.TEXT_MUTED;
  const label = t(`brief_urgency_${urgency}`);
  return (
    <View style={[styles.urgencyBadge, { backgroundColor: `${color}15` }]}>
      <View style={[styles.urgencyDot, { backgroundColor: color }]} />
      <Text style={[styles.urgencyText, { color }]}>{label}</Text>
    </View>
  );
}

function SectionHeader({ icon, title, count, color }: { icon: string; title: string; count: number; color: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Feather name={icon as any} size={14} color={color} />
      <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
      <View style={[styles.sectionCount, { backgroundColor: `${color}15` }]}>
        <Text style={[styles.sectionCountText, { color }]}>{count}</Text>
      </View>
    </View>
  );
}

function DailyBriefInner() {
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { t } = useLocale();
  const [data, setData] = useState<DailyBriefResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadBrief = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      let apiKey: string | null = null;
      if (Platform.OS !== "web") {
        try {
          apiKey = await SecureStore.getItemAsync("openai_api_key");
        } catch {}
      }

      const result = await fetchDailyBrief(apiKey ?? undefined);
      setData(result);
    } catch (err: any) {
      setError(err.message || "Failed to load brief");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (session) loadBrief();
  }, [session]);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const brief = data?.brief;
  const todayStr = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("brief_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={Colors.ACCENT} size="large" />
          <Text style={styles.loadingText}>{t("brief_generating")}</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Feather name="alert-circle" size={28} color={Colors.TEXT_MUTED} />
          <Text style={styles.errorMsg}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={() => loadBrief()}>
            <Text style={styles.retryText}>{t("retry")}</Text>
          </Pressable>
        </View>
      ) : !data?.has_data ? (
        <View style={styles.centered}>
          <Feather name="sun" size={32} color={Colors.TEXT_MUTED} />
          <Text style={styles.emptyMsg}>{t("brief_no_data")}</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
          ]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadBrief(true)} tintColor={Colors.ACCENT} />
          }
        >
          <View style={styles.dateRow}>
            <Text style={styles.dateText}>{todayStr}</Text>
            <Text style={styles.sessionCountText}>
              {data.session_count ?? 0} {t("brief_sessions_today")}
            </Text>
          </View>

          {brief?.one_liner && (
            <View style={styles.oneLinerCard}>
              <Text style={styles.oneLinerText}>{brief.one_liner}</Text>
            </View>
          )}

          {brief?.topics_discussed && brief.topics_discussed.length > 0 && (
            <View style={styles.section}>
              <SectionHeader
                icon="message-circle"
                title={t("brief_discussed")}
                count={brief.topics_discussed.length}
                color={Colors.ACCENT}
              />
              {brief.topics_discussed.map((item, i) => (
                <View key={i} style={styles.card}>
                  <Text style={styles.cardTitle}>{item.topic}</Text>
                  <Text style={styles.cardBody}>{item.summary}</Text>
                </View>
              ))}
            </View>
          )}

          {brief?.take_action && brief.take_action.length > 0 && (
            <View style={styles.section}>
              <SectionHeader
                icon="zap"
                title={t("brief_take_action")}
                count={brief.take_action.length}
                color="#6BCB77"
              />
              {brief.take_action.map((item, i) => (
                <View key={i} style={[styles.card, styles.actionCard]}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardTitle, { flex: 1 }]}>{item.title}</Text>
                    <UrgencyBadge urgency={item.urgency} t={t} />
                  </View>
                  <Text style={styles.cardBody}>{item.reasoning}</Text>
                </View>
              ))}
            </View>
          )}

          {brief?.reconsider && brief.reconsider.length > 0 && (
            <View style={styles.section}>
              <SectionHeader
                icon="alert-triangle"
                title={t("brief_reconsider")}
                count={brief.reconsider.length}
                color="#FFB74D"
              />
              {brief.reconsider.map((item, i) => (
                <View key={i} style={[styles.card, styles.reconsiderCard]}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardBody}>{item.reasoning}</Text>
                </View>
              ))}
            </View>
          )}

          {brief?.opportunities && brief.opportunities.length > 0 && (
            <View style={styles.section}>
              <SectionHeader
                icon="compass"
                title={t("brief_opportunities")}
                count={brief.opportunities.length}
                color="#64B5F6"
              />
              {brief.opportunities.map((item, i) => (
                <View key={i} style={[styles.card, styles.opportunityCard]}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.cardBody}>{item.reasoning}</Text>
                </View>
              ))}
            </View>
          )}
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
    gap: 20,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  loadingText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    marginTop: 8,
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
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  sessionCountText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
  },
  oneLinerCard: {
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.15)",
  },
  oneLinerText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.ACCENT,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    letterSpacing: 0.3,
    textTransform: "uppercase",
    flex: 1,
  },
  sectionCount: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionCountText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
  },
  card: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  actionCard: {
    borderColor: "rgba(107,203,119,0.15)",
  },
  reconsiderCard: {
    borderColor: "rgba(255,183,77,0.15)",
  },
  opportunityCard: {
    borderColor: "rgba(100,181,246,0.15)",
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  cardBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 20,
  },
  urgencyBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  urgencyDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  urgencyText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.3,
  },
});

export default function DailyBriefScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <DailyBriefInner />
    </QueryClientProvider>
  );
}
