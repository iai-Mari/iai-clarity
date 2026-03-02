import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  RefreshControl,
  FlatList,
  Alert,
} from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient, getApiUrl } from "@/lib/query-client";
import * as SecureStore from "expo-secure-store";
import { Feather } from "@expo/vector-icons";
import { fetchDailyBrief, fetchBriefHistory, fetchBriefById, DailyBriefResponse, BriefHistoryItem } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { supabase } from "@/lib/supabase";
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

function BriefContent({ data, t, insets, onRefresh, refreshing, onDownload, downloading }: {
  data: DailyBriefResponse;
  t: (k: string) => string;
  insets: { bottom: number };
  onRefresh: () => void;
  refreshing: boolean;
  onDownload?: () => void;
  downloading?: boolean;
}) {
  const brief = data.brief;
  const dateStr = data.date
    ? new Date(data.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
    : "";

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.ACCENT} />
      }
    >
      <View style={styles.dateRow}>
        <Text style={styles.dateText}>{dateStr}</Text>
        <View style={styles.dateActions}>
          {onDownload && (
            <Pressable style={styles.downloadBtn} onPress={onDownload} disabled={downloading}>
              {downloading ? (
                <ActivityIndicator size="small" color={Colors.ACCENT} />
              ) : (
                <>
                  <Feather name="download" size={13} color={Colors.ACCENT} />
                  <Text style={styles.downloadText}>{t("brief_download")}</Text>
                </>
              )}
            </Pressable>
          )}
          <Text style={styles.sessionCountText}>
            {data.session_count ?? 0} {t("brief_sessions_today")}
          </Text>
        </View>
      </View>

      {brief?.one_liner && (
        <View style={styles.oneLinerCard}>
          <Text style={styles.oneLinerText}>{brief.one_liner}</Text>
        </View>
      )}

      {brief?.topics_discussed && brief.topics_discussed.length > 0 && (
        <View style={styles.section}>
          <SectionHeader icon="message-circle" title={t("brief_discussed")} count={brief.topics_discussed.length} color={Colors.ACCENT} />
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
          <SectionHeader icon="zap" title={t("brief_take_action")} count={brief.take_action.length} color="#6BCB77" />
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
          <SectionHeader icon="alert-triangle" title={t("brief_reconsider")} count={brief.reconsider.length} color="#FFB74D" />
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
          <SectionHeader icon="compass" title={t("brief_opportunities")} count={brief.opportunities.length} color="#64B5F6" />
          {brief.opportunities.map((item, i) => (
            <View key={i} style={[styles.card, styles.opportunityCard]}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              <Text style={styles.cardBody}>{item.reasoning}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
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
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<BriefHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [viewingBriefId, setViewingBriefId] = useState<string | undefined>(undefined);
  const [viewingPast, setViewingPast] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [historyError, setHistoryError] = useState(false);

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
      setViewingBriefId(result.brief_id ?? undefined);
      setViewingPast(false);
    } catch (err: any) {
      setError(err.message || "Failed to load brief");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadHistory = async () => {
    try {
      setHistoryLoading(true);
      setHistoryError(false);
      const items = await fetchBriefHistory();
      setHistory(items);
    } catch (err: any) {
      console.error("Failed to load brief history:", err);
      setHistoryError(true);
    } finally {
      setHistoryLoading(false);
    }
  };

  const loadPastBrief = async (briefId: string) => {
    try {
      setLoading(true);
      setShowHistory(false);
      setError(null);

      let apiKey: string | null = null;
      if (Platform.OS !== "web") {
        try {
          apiKey = await SecureStore.getItemAsync("openai_api_key");
        } catch {}
      }

      const result = await fetchBriefById(briefId, apiKey ?? undefined);
      setData(result);
      setViewingBriefId(briefId);
      setViewingPast(true);
    } catch (err: any) {
      setError(err.message || "Failed to load brief");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = useCallback(async () => {
    if (!data?.brief || downloading) return;
    try {
      setDownloading(true);
      const brief = data.brief;
      const dateStr = data.date
        ? new Date(data.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
        : "Daily Brief";
      const sessionCount = data.session_count ?? 0;

      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

      const topicsHtml = (brief.topics_discussed ?? []).map((t: any) =>
        `<div class="card"><div class="card-title">${esc(t.topic)}</div><div class="card-body">${esc(t.summary)}</div></div>`
      ).join("");

      const actionsHtml = (brief.take_action ?? []).map((t: any) => {
        const urgencyColor = t.urgency === "high" ? "#FF4D6D" : t.urgency === "medium" ? "#FFB74D" : "#6BCB77";
        return `<div class="card action-card"><div class="card-title-row"><span class="card-title">${esc(t.title)}</span><span class="urgency" style="color:${urgencyColor};background:${urgencyColor}15">${(t.urgency ?? "").toUpperCase()}</span></div><div class="card-body">${esc(t.reasoning)}</div></div>`;
      }).join("");

      const reconsiderHtml = (brief.reconsider ?? []).map((t: any) =>
        `<div class="card reconsider-card"><div class="card-title">${esc(t.title)}</div><div class="card-body">${esc(t.reasoning)}</div></div>`
      ).join("");

      const opportunitiesHtml = (brief.opportunities ?? []).map((t: any) =>
        `<div class="card opportunity-card"><div class="card-title">${esc(t.title)}</div><div class="card-body">${esc(t.reasoning)}</div></div>`
      ).join("");

      const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>iAI Clarity — Daily Brief ${esc(dateStr)}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Inter',sans-serif;background:#0A0A12;color:#E8E6F0;padding:40px 20px;min-height:100vh}
.container{max-width:680px;margin:0 auto}.header{text-align:center;margin-bottom:40px;padding-bottom:24px;border-bottom:1px solid rgba(200,180,255,0.1)}
.logo{font-size:36px;font-weight:700;color:#fff;letter-spacing:-1.5px}.logo-tm{font-size:10px;color:rgba(200,180,255,0.6);vertical-align:super}
.logo-clarity{font-size:18px;font-weight:600;color:#C8B4FF;margin-top:2px;letter-spacing:2px;text-transform:uppercase}
.date{font-size:14px;color:rgba(200,180,255,0.5);margin-top:12px}.session-count{font-size:12px;color:rgba(200,180,255,0.35);margin-top:4px}
.one-liner{background:rgba(200,180,255,0.08);border:1px solid rgba(200,180,255,0.15);border-radius:12px;padding:20px;margin-bottom:32px;text-align:center}
.one-liner-text{font-size:16px;font-weight:600;color:#C8B4FF;line-height:1.5}
.section{margin-bottom:28px}.section-title{font-size:12px;font-weight:600;letter-spacing:1px;text-transform:uppercase;margin-bottom:12px;display:flex;align-items:center;gap:8px}
.section-title .dot{width:8px;height:8px;border-radius:4px}
.card{background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:16px;margin-bottom:10px}
.action-card{border-color:rgba(107,203,119,0.15)}.reconsider-card{border-color:rgba(255,183,77,0.15)}.opportunity-card{border-color:rgba(100,181,246,0.15)}
.card-title{font-size:14px;font-weight:600;color:#E8E6F0;margin-bottom:6px}
.card-title-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.card-body{font-size:13px;color:rgba(200,180,255,0.6);line-height:1.6}
.urgency{font-size:10px;font-weight:600;letter-spacing:0.5px;padding:3px 8px;border-radius:10px}
.footer{text-align:center;margin-top:48px;padding-top:24px;border-top:1px solid rgba(200,180,255,0.08)}
.footer-logo{font-size:20px;font-weight:700;color:rgba(255,255,255,0.3);letter-spacing:-1px}
.footer-tm{font-size:8px;color:rgba(200,180,255,0.2);vertical-align:super}
.footer-tagline{font-size:11px;color:rgba(200,180,255,0.25);margin-top:4px}
.footer-contact{font-size:11px;color:rgba(200,180,255,0.3);margin-top:8px}
.footer-contact a{color:#C8B4FF;text-decoration:none}
.footer-url{font-size:10px;color:rgba(200,180,255,0.2);margin-top:4px}
@media print{body{background:#0A0A12;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div class="container">
<div class="header"><div class="logo">iAI<span class="logo-tm">\u2122</span></div><div class="logo-clarity">Clarity</div>
<div class="date">${esc(dateStr)}</div><div class="session-count">${sessionCount} sessions analyzed</div></div>
${brief.one_liner ? `<div class="one-liner"><div class="one-liner-text">${esc(brief.one_liner)}</div></div>` : ""}
${topicsHtml ? `<div class="section"><div class="section-title"><span class="dot" style="background:#C8B4FF"></span><span style="color:#C8B4FF">What you discussed</span></div>${topicsHtml}</div>` : ""}
${actionsHtml ? `<div class="section"><div class="section-title"><span class="dot" style="background:#6BCB77"></span><span style="color:#6BCB77">Take action</span></div>${actionsHtml}</div>` : ""}
${reconsiderHtml ? `<div class="section"><div class="section-title"><span class="dot" style="background:#FFB74D"></span><span style="color:#FFB74D">Reconsider or drop</span></div>${reconsiderHtml}</div>` : ""}
${opportunitiesHtml ? `<div class="section"><div class="section-title"><span class="dot" style="background:#64B5F6"></span><span style="color:#64B5F6">Opportunities spotted</span></div>${opportunitiesHtml}</div>` : ""}
<div class="footer"><div class="footer-logo">iAI<span class="footer-tm">\u2122</span> Clarity</div>
<div class="footer-tagline">Your thinking, sharpened.</div>
<div class="footer-contact"><a href="mailto:hello@get-iai.com">hello@get-iai.com</a></div>
<div class="footer-url">get-iai.com</div></div></div></body></html>`;

      if (Platform.OS === "web") {
        const blob = new Blob([html], { type: "text/html" });
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = `iAI-Clarity-Brief.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(blobUrl);
      } else {
        const ts = Date.now().toString(36);
        const fileUri = FileSystem.documentDirectory + `iAI-Clarity-Brief-${ts}.html`;
        await FileSystem.writeAsStringAsync(fileUri, html, { encoding: FileSystem.EncodingType.UTF8 });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(fileUri, { mimeType: "text/html", dialogTitle: "iAI Clarity Brief" });
        } else {
          Alert.alert("Saved", `Brief saved to ${fileUri}`);
        }
      }
    } catch (err: any) {
      console.error("Download failed:", err);
      Alert.alert("Error", "Could not download the brief.");
    } finally {
      setDownloading(false);
    }
  }, [data, downloading]);

  useEffect(() => {
    if (session) loadBrief();
  }, [session]);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {showHistory ? t("brief_history") : t("brief_title")}
        </Text>
        <Pressable
          style={styles.historyBtn}
          onPress={() => {
            if (showHistory) {
              setShowHistory(false);
            } else {
              setShowHistory(true);
              loadHistory();
            }
          }}
        >
          <Feather
            name={showHistory ? "sun" : "archive"}
            size={18}
            color={showHistory ? Colors.ACCENT : Colors.TEXT_SECONDARY}
          />
        </Pressable>
      </View>

      {viewingPast && !showHistory && (
        <Pressable
          style={styles.backToTodayBtn}
          onPress={() => loadBrief()}
        >
          <Feather name="arrow-left" size={14} color={Colors.ACCENT} />
          <Text style={styles.backToTodayText}>{t("brief_back_today")}</Text>
        </Pressable>
      )}

      {showHistory ? (
        historyLoading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={Colors.ACCENT} size="large" />
          </View>
        ) : historyError ? (
          <View style={styles.centered}>
            <Feather name="alert-circle" size={28} color={Colors.TEXT_MUTED} />
            <Text style={styles.errorMsg}>{t("could_not_load")}</Text>
            <Pressable style={styles.retryBtn} onPress={loadHistory}>
              <Text style={styles.retryText}>{t("retry")}</Text>
            </Pressable>
          </View>
        ) : history.length === 0 ? (
          <View style={styles.centered}>
            <Feather name="archive" size={28} color={Colors.TEXT_MUTED} />
            <Text style={styles.emptyMsg}>{t("brief_no_history")}</Text>
          </View>
        ) : (
          <FlatList
            data={history}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.historyList,
              { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
            ]}
            renderItem={({ item }) => {
              const dateStr = new Date(item.date + "T12:00:00").toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
              });
              return (
                <Pressable
                  style={styles.historyItem}
                  onPress={() => loadPastBrief(item.id)}
                >
                  <View style={styles.historyItemLeft}>
                    <Text style={styles.historyDate}>{dateStr}</Text>
                    <Text style={styles.historyOneLiner} numberOfLines={2}>
                      {item.one_liner || "—"}
                    </Text>
                  </View>
                  <View style={styles.historyItemRight}>
                    <Text style={styles.historySessionCount}>{item.session_count}</Text>
                    <Feather name="chevron-right" size={16} color={Colors.TEXT_MUTED} />
                  </View>
                </Pressable>
              );
            }}
          />
        )
      ) : loading ? (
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
        <BriefContent
          data={data}
          t={t}
          insets={insets}
          onRefresh={() => viewingBriefId ? loadPastBrief(viewingBriefId) : loadBrief(true)}
          refreshing={refreshing}
          briefId={viewingBriefId}
          onDownload={viewingBriefId ? handleDownload : undefined}
          downloading={downloading}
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
  historyBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  backToTodayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.BORDER,
  },
  backToTodayText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.ACCENT,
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
  dateActions: {
    alignItems: "flex-end",
    gap: 4,
  },
  downloadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.15)",
  },
  downloadText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: Colors.ACCENT,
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
  historyList: {
    padding: 16,
    gap: 8,
  },
  historyItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    marginBottom: 8,
  },
  historyItemLeft: {
    flex: 1,
    gap: 4,
  },
  historyDate: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.2,
  },
  historyOneLiner: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
  },
  historyItemRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: 12,
  },
  historySessionCount: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
  },
});

export default function DailyBriefScreen() {
  return (
    <QueryClientProvider client={queryClient}>
      <DailyBriefInner />
    </QueryClientProvider>
  );
}
