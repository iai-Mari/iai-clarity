import React, { useState, useEffect, useCallback, useRef } from "react";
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
import * as Print from "expo-print";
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

function OpportunityCard({ item, t }: { item: { title: string; reasoning: string; how_spotted?: string; action_steps?: string }; t: (k: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails = !!(item.how_spotted || item.action_steps);

  return (
    <Pressable
      onPress={() => { if (hasDetails) setExpanded(!expanded); }}
      style={[styles.card, styles.opportunityCard, hasDetails && styles.cardTappable]}
    >
      <View style={styles.cardTitleRow}>
        <Text style={[styles.cardTitle, { flex: 1 }]}>{item.title}</Text>
        {hasDetails && (
          <Feather name={expanded ? "chevron-up" : "chevron-down"} size={16} color="#64B5F6" />
        )}
      </View>
      <Text style={styles.cardBody}>{item.reasoning}</Text>
      {expanded && (
        <View style={styles.opportunityDetails}>
          {item.how_spotted && (
            <View style={styles.detailBlock}>
              <View style={styles.detailLabelRow}>
                <Feather name="eye" size={12} color="#64B5F6" />
                <Text style={styles.detailLabel}>{t("brief_how_spotted")}</Text>
              </View>
              <Text style={styles.detailText}>{item.how_spotted}</Text>
            </View>
          )}
          {item.action_steps && (
            <View style={styles.detailBlock}>
              <View style={styles.detailLabelRow}>
                <Feather name="check-circle" size={12} color="#6BCB77" />
                <Text style={styles.detailLabel}>{t("brief_action_steps")}</Text>
              </View>
              <Text style={styles.detailText}>{item.action_steps}</Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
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
            <OpportunityCard key={i} item={item} t={t} />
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
        `<div class="sub-block"><div class="sub-label">${esc(t.topic)}</div><p>${esc(t.summary)}</p></div>`
      ).join("");

      const actionsHtml = (brief.take_action ?? []).map((t: any) => {
        const lColor = t.urgency === "high" ? "#C0392B" : t.urgency === "medium" ? "#E67E22" : "#27AE60";
        return `<div class="sub-block accent"><div class="sub-label-row"><span class="sub-label">${esc(t.title)}</span><span class="badge" style="color:${lColor};border-color:${lColor}">${(t.urgency ?? "").toUpperCase()}</span></div><p>${esc(t.reasoning)}</p></div>`;
      }).join("");

      const reconsiderHtml = (brief.reconsider ?? []).map((t: any) =>
        `<div class="sub-block"><div class="sub-label">${esc(t.title)}</div><p>${esc(t.reasoning)}</p></div>`
      ).join("");

      const opportunitiesHtml = (brief.opportunities ?? []).map((t: any) =>
        `<div class="sub-block accent"><div class="sub-label">${esc(t.title)}</div><p>${esc(t.reasoning)}</p></div>`
      ).join("");

      const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>iAI Clarity - Daily Brief ${esc(dateStr)}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter',system-ui,-apple-system,sans-serif;background:#fff;color:#1a1a1a;min-height:100vh;-webkit-print-color-adjust:exact;print-color-adjust:exact;margin:0;padding:0}

.cover{min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:#000;color:#fff;padding:80px 52px;page-break-after:always;margin:0}
.cover-brand{margin-bottom:48px}
.cover-logo{font-size:52px;font-weight:800;letter-spacing:-2.5px;color:#fff}
.cover-logo-tm{font-size:13px;font-weight:400;color:rgba(255,255,255,0.4);vertical-align:super;margin-left:1px}
.cover-product{font-size:13px;font-weight:600;letter-spacing:4px;text-transform:uppercase;color:rgba(255,255,255,0.35);margin-top:6px}
.cover-line{width:48px;height:2px;background:linear-gradient(90deg,#7B68EE,#9B8FFF);margin:32px auto}
.cover-title{font-size:16px;font-weight:400;color:rgba(255,255,255,0.5);letter-spacing:1px;text-transform:uppercase}
.cover-date{font-size:14px;font-weight:400;color:rgba(255,255,255,0.4);margin-top:16px}
.cover-sessions{font-size:12px;font-weight:500;color:rgba(255,255,255,0.25);margin-top:8px;letter-spacing:0.5px}
.cover-confidential{font-size:10px;font-weight:500;color:rgba(255,255,255,0.2);margin-top:40px;letter-spacing:0.5px}

.page{padding:56px 52px;max-width:820px;margin:0 auto}
.page-header{display:flex;justify-content:space-between;align-items:center;padding-bottom:16px;margin-bottom:32px;border-bottom:1px solid #e8e8e8}
.page-header-logo{font-size:16px;font-weight:700;letter-spacing:-0.8px;color:#000}
.page-header-logo .tm{font-size:7px;color:#999;vertical-align:super}
.page-header-right{font-size:9px;font-weight:500;color:#999;letter-spacing:0.5px;text-transform:uppercase}

.one-liner{background:#f8f8f8;border-left:3px solid #7B68EE;padding:20px 24px;margin-bottom:32px;border-radius:0 4px 4px 0}
.one-liner-text{font-size:15px;font-weight:600;color:#1a1a1a;line-height:1.6;font-style:italic}

h2{font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#000;margin:0 0 14px;padding-bottom:8px;border-bottom:2px solid #000;page-break-after:avoid}
h2 .accent{display:inline-block;width:10px;height:2px;background:#7B68EE;margin-right:8px;vertical-align:middle}

.chapter{margin-bottom:28px}
.section{margin-bottom:4px}
.section p{font-size:13px;color:#444;line-height:1.8;margin-bottom:8px}

.sub-block{background:#f8f8f8;border-left:3px solid #e0e0e0;padding:14px 18px;margin:10px 0;border-radius:0 4px 4px 0;page-break-inside:avoid}
.sub-block.accent{border-left-color:#7B68EE}
.sub-label{font-size:12px;font-weight:700;letter-spacing:0.5px;color:#1a1a1a;margin-bottom:6px}
.sub-label-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
.sub-block p{font-size:13px;color:#444;line-height:1.7;margin:0}
.badge{font-size:10px;font-weight:600;padding:3px 10px;border-radius:12px;border:1.5px solid;display:inline-block;letter-spacing:0.3px}

.disclaimer-section{margin-top:40px;padding-top:20px;border-top:1px solid #e8e8e8}
.disclaimer-label{font-size:9px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#999;margin-bottom:8px}
.disclaimer-text{font-size:10px;color:#999;line-height:1.7;margin-bottom:6px}

.footer-page{page-break-before:always;min-height:40vh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px 52px}
.footer-brand{font-size:24px;font-weight:800;letter-spacing:-1.2px;color:#000}
.footer-brand .tm{font-size:8px;color:#999;vertical-align:super}
.footer-product{font-size:10px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#999;margin-top:2px}
.footer-tagline{font-size:11px;color:#bbb;margin-top:12px;font-style:italic}
.footer-divider{width:32px;height:1px;background:#ddd;margin:16px auto}
.footer-contact{font-size:11px;color:#999;margin-top:6px}
.footer-contact a{color:#7B68EE;text-decoration:none;font-weight:500}
.footer-url{font-size:10px;color:#bbb;margin-top:4px;letter-spacing:0.3px}

@media print{
  .cover{background:#000 !important}
}
</style></head><body>

<div class="cover">
  <div class="cover-brand">
    <div class="cover-logo">iAI<span class="cover-logo-tm">\u2122</span></div>
    <div class="cover-product">Clarity</div>
  </div>
  <div class="cover-line"></div>
  <div class="cover-title">Daily Brief</div>
  <div class="cover-date">${esc(dateStr)}</div>
  <div class="cover-sessions">${sessionCount} sessions analyzed</div>
  <div class="cover-confidential">Confidential - Prepared by iAI Technologies</div>
</div>

<div class="page">
<div class="page-header">
  <div class="page-header-logo">iAI<span class="tm">\u2122</span> Clarity</div>
  <div class="page-header-right">${esc(dateStr)}</div>
</div>

${brief.one_liner ? `<div class="one-liner"><div class="one-liner-text">${esc(brief.one_liner)}</div></div>` : ""}

${topicsHtml ? `<div class="chapter"><h2><span class="accent"></span>What You Discussed</h2><div class="section">${topicsHtml}</div></div>` : ""}
${actionsHtml ? `<div class="chapter"><h2><span class="accent"></span>Take Action</h2><div class="section">${actionsHtml}</div></div>` : ""}
${reconsiderHtml ? `<div class="chapter"><h2><span class="accent"></span>Reconsider or Drop</h2><div class="section">${reconsiderHtml}</div></div>` : ""}
${opportunitiesHtml ? `<div class="chapter"><h2><span class="accent"></span>Opportunities Spotted</h2><div class="section">${opportunitiesHtml}</div></div>` : ""}

<div class="disclaimer-section">
  <div class="disclaimer-label">Disclaimer</div>
  <div class="disclaimer-text">This daily brief was generated by iAI Clarity using artificial intelligence (GPT-4o-mini) based on your conversation history. AI-generated insights may contain inaccuracies or incomplete analysis. Recommendations should be evaluated independently before acting on them. This document does not constitute professional advice.</div>
  <div class="disclaimer-text">Generated on ${esc(dateStr)} by iAI Clarity (iAI Technologies).</div>
</div>

<div class="footer-page">
  <div class="footer-brand">iAI<span class="tm">\u2122</span> Clarity</div>
  <div class="footer-product">Your thinking, sharpened.</div>
  <div class="footer-divider"></div>
  <div class="footer-contact"><a href="mailto:hello@get-iai.com">hello@get-iai.com</a></div>
  <div class="footer-url">get-iai.com</div>
</div>
</div></body></html>`;

      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html, margins: { top: 40, bottom: 40, left: 30, right: 30 } });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "iAI Clarity Brief", UTI: "com.adobe.pdf" });
        } else {
          const safeDate = (dateStr || "Brief").replace(/[^a-zA-Z0-9]/g, "_").substring(0, 30);
          const fileName = `iAI_Clarity_Brief_${safeDate}.pdf`;
          const destUri = (FileSystem.documentDirectory ?? "") + fileName;
          await FileSystem.copyAsync({ from: uri, to: destUri });
          Alert.alert("Saved", `Brief saved to ${destUri}`);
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
                      {item.one_liner || "-"}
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
  cardTappable: {
    cursor: "pointer" as any,
  },
  opportunityDetails: {
    marginTop: 12,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(100,181,246,0.1)",
    paddingTop: 12,
  },
  detailBlock: {
    gap: 4,
  },
  detailLabelRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
  },
  detailLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#64B5F6",
    letterSpacing: 0.3,
    textTransform: "uppercase" as const,
  },
  detailText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 20,
    paddingLeft: 18,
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
