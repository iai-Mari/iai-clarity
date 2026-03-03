import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Platform,
  TextInput,
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  TouchableWithoutFeedback,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Feather } from "@expo/vector-icons";
import { generateBusinessPlan, fetchBusinessPlan } from "@/lib/api";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

function buildPdfHtml(plan: any, topic: string, t: (k: string) => string): string {
  const esc = (s: string) => (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");

  const competitorsHtml = (plan.competitive_landscape ?? []).map((c: any) =>
    `<tr><td class="td-name">${esc(c.name)}</td><td>${esc(c.description)}</td><td>${esc(c.strengths)}</td><td>${esc(c.weaknesses)}</td><td class="td-adv">${esc(c.your_advantage)}</td></tr>`
  ).join("");

  const milestonesHtml = (plan.timeline_milestones ?? []).map((m: any) =>
    `<tr><td class="td-name">${esc(m.milestone)}</td><td>${esc(m.timeframe)}</td><td>${esc(m.description)}</td></tr>`
  ).join("");

  const risksHtml = (plan.risk_assessment ?? []).map((r: any) => {
    const lColor = r.likelihood === "High" ? "#FF4D6D" : r.likelihood === "Medium" ? "#FFB74D" : "#6BCB77";
    return `<tr><td>${esc(r.risk)}</td><td><span class="badge" style="color:${lColor};border-color:${lColor}">${esc(r.likelihood)}</span></td><td>${esc(r.mitigation)}</td></tr>`;
  }).join("");

  const listItems = (arr: any[]) => arr?.map((i: string) => `<li>${esc(i)}</li>`).join("") ?? "";

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>iAI Clarity — Business Plan: ${esc(topic)}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter',sans-serif;background:#0A0A12;color:#E8E6F0;padding:40px 24px;min-height:100vh}
.container{max-width:760px;margin:0 auto}
.header{text-align:center;margin-bottom:36px;padding-bottom:24px;border-bottom:1px solid rgba(200,180,255,0.1)}
.logo{font-size:36px;font-weight:700;color:#fff;letter-spacing:-1.5px}.logo-tm{font-size:10px;color:rgba(200,180,255,0.6);vertical-align:super}
.logo-clarity{font-size:18px;font-weight:600;color:#C8B4FF;margin-top:2px;letter-spacing:2px;text-transform:uppercase}
.plan-title{font-size:22px;font-weight:700;color:#E8E6F0;margin-top:20px;line-height:1.3}
.plan-date{font-size:12px;color:rgba(200,180,255,0.4);margin-top:8px}
h2{font-size:14px;font-weight:600;letter-spacing:1px;text-transform:uppercase;color:#C8B4FF;margin:28px 0 12px;display:flex;align-items:center;gap:8px}
h2 .dot{width:8px;height:8px;border-radius:4px;background:#C8B4FF}
.card{background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:10px;padding:18px;margin-bottom:12px}
.card p,.card li{font-size:13px;color:rgba(200,180,255,0.7);line-height:1.7}
.card ul{padding-left:18px;margin:8px 0}
.card .label{font-size:11px;font-weight:600;color:#C8B4FF;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px}
.sub-card{background:rgba(200,180,255,0.04);border-radius:8px;padding:14px;margin-top:10px}
.sub-card .sub-title{font-size:12px;font-weight:600;color:#E8E6F0;margin-bottom:4px}
table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}
th{text-align:left;font-weight:600;color:#C8B4FF;padding:8px 10px;border-bottom:1px solid rgba(200,180,255,0.15);font-size:11px;text-transform:uppercase;letter-spacing:0.3px}
td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,0.04);color:rgba(200,180,255,0.7);vertical-align:top}
.td-name{font-weight:600;color:#E8E6F0;min-width:100px}
.td-adv{color:#6BCB77}
.badge{font-size:10px;font-weight:600;padding:2px 8px;border-radius:10px;border:1px solid;display:inline-block}
.next-steps{margin-top:20px}.next-steps li{margin-bottom:8px}
.footer{text-align:center;margin-top:48px;padding-top:24px;border-top:1px solid rgba(200,180,255,0.08)}
.footer-logo{font-size:20px;font-weight:700;color:rgba(255,255,255,0.3);letter-spacing:-1px}
.footer-tm{font-size:8px;color:rgba(200,180,255,0.2);vertical-align:super}
.footer-tagline{font-size:11px;color:rgba(200,180,255,0.25);margin-top:4px}
.footer-contact{font-size:11px;color:rgba(200,180,255,0.3);margin-top:8px}
.footer-contact a{color:#C8B4FF;text-decoration:none}
.footer-url{font-size:10px;color:rgba(200,180,255,0.2);margin-top:4px}
@media print{body{background:#0A0A12;-webkit-print-color-adjust:exact;print-color-adjust:exact}h2{page-break-after:avoid}.card{page-break-inside:avoid}}
</style></head><body><div class="container">
<div class="header">
  <div class="logo">iAI<span class="logo-tm">\u2122</span></div>
  <div class="logo-clarity">Clarity</div>
  <div class="plan-title">${esc(plan.title || topic)}</div>
  <div class="plan-date">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</div>
</div>

<h2><span class="dot"></span>${t("bplan_executive_summary")}</h2>
<div class="card"><p>${esc(plan.executive_summary)}</p></div>

${plan.problem_solution ? `
<h2><span class="dot" style="background:#FF8A65"></span>${t("bplan_problem_solution")}</h2>
<div class="card">
  <div class="sub-card"><div class="sub-title">Problem</div><p>${esc(plan.problem_solution.problem)}</p></div>
  <div class="sub-card"><div class="sub-title">Solution</div><p>${esc(plan.problem_solution.solution)}</p></div>
  <div class="sub-card"><div class="sub-title">Value Proposition</div><p>${esc(plan.problem_solution.value_proposition)}</p></div>
</div>` : ""}

${plan.market_analysis ? `
<h2><span class="dot" style="background:#64B5F6"></span>${t("bplan_market_analysis")}</h2>
<div class="card">
  <div class="label">Market Size</div><p>${esc(plan.market_analysis.market_size)}</p>
  ${plan.market_analysis.target_segments?.length ? `<div class="sub-card"><div class="sub-title">Target Segments</div><ul>${listItems(plan.market_analysis.target_segments)}</ul></div>` : ""}
  ${plan.market_analysis.trends?.length ? `<div class="sub-card"><div class="sub-title">Trends</div><ul>${listItems(plan.market_analysis.trends)}</ul></div>` : ""}
  ${plan.market_analysis.regional_factors ? `<div class="sub-card"><div class="sub-title">Regional Factors</div><p>${esc(plan.market_analysis.regional_factors)}</p></div>` : ""}
</div>` : ""}

${competitorsHtml ? `
<h2><span class="dot" style="background:#CE93D8"></span>${t("bplan_competitive_landscape")}</h2>
<div class="card"><table><tr><th>Name</th><th>Description</th><th>Strengths</th><th>Weaknesses</th><th>Your Advantage</th></tr>${competitorsHtml}</table></div>` : ""}

${plan.business_model ? `
<h2><span class="dot" style="background:#81C784"></span>${t("bplan_business_model_pricing")}</h2>
<div class="card">
  ${plan.business_model.revenue_streams?.length ? `<div class="sub-card"><div class="sub-title">Revenue Streams</div><ul>${listItems(plan.business_model.revenue_streams)}</ul></div>` : ""}
  ${plan.business_model.pricing_strategy ? `<div class="sub-card"><div class="sub-title">Pricing Strategy</div><p>${esc(plan.business_model.pricing_strategy)}</p></div>` : ""}
  ${plan.business_model.cost_structure ? `<div class="sub-card"><div class="sub-title">Cost Structure</div><p>${esc(plan.business_model.cost_structure)}</p></div>` : ""}
  ${plan.business_model.unit_economics ? `<div class="sub-card"><div class="sub-title">Unit Economics</div><p>${esc(plan.business_model.unit_economics)}</p></div>` : ""}
</div>` : ""}

${plan.go_to_market ? `
<h2><span class="dot" style="background:#FFB74D"></span>${t("bplan_go_to_market")}</h2>
<div class="card">
  ${plan.go_to_market.launch_strategy ? `<div class="sub-card"><div class="sub-title">Launch Strategy</div><p>${esc(plan.go_to_market.launch_strategy)}</p></div>` : ""}
  ${plan.go_to_market.channels?.length ? `<div class="sub-card"><div class="sub-title">Channels</div><ul>${listItems(plan.go_to_market.channels)}</ul></div>` : ""}
  ${plan.go_to_market.partnerships ? `<div class="sub-card"><div class="sub-title">Partnerships</div><p>${esc(plan.go_to_market.partnerships)}</p></div>` : ""}
  ${plan.go_to_market.first_100_customers ? `<div class="sub-card"><div class="sub-title">First 100 Customers</div><p>${esc(plan.go_to_market.first_100_customers)}</p></div>` : ""}
</div>` : ""}

${plan.growth_strategy ? `
<h2><span class="dot" style="background:#4FC3F7"></span>${t("bplan_growth_strategy")}</h2>
<div class="card">
  ${plan.growth_strategy.phase_1 ? `<div class="sub-card"><div class="sub-title">Phase 1 (Months 1-3)</div><p>${esc(plan.growth_strategy.phase_1)}</p></div>` : ""}
  ${plan.growth_strategy.phase_2 ? `<div class="sub-card"><div class="sub-title">Phase 2 (Months 4-6)</div><p>${esc(plan.growth_strategy.phase_2)}</p></div>` : ""}
  ${plan.growth_strategy.phase_3 ? `<div class="sub-card"><div class="sub-title">Phase 3 (Months 7-12)</div><p>${esc(plan.growth_strategy.phase_3)}</p></div>` : ""}
  ${plan.growth_strategy.key_metrics?.length ? `<div class="sub-card"><div class="sub-title">Key Metrics</div><ul>${listItems(plan.growth_strategy.key_metrics)}</ul></div>` : ""}
</div>` : ""}

${plan.financial_projections ? `
<h2><span class="dot" style="background:#6BCB77"></span>${t("bplan_financial_projections")}</h2>
<div class="card">
  ${plan.financial_projections.startup_costs ? `<div class="sub-card"><div class="sub-title">Startup Costs</div><p>${esc(plan.financial_projections.startup_costs)}</p></div>` : ""}
  ${plan.financial_projections.monthly_costs ? `<div class="sub-card"><div class="sub-title">Monthly Costs</div><p>${esc(plan.financial_projections.monthly_costs)}</p></div>` : ""}
  ${plan.financial_projections.revenue_forecast ? `<div class="sub-card"><div class="sub-title">Revenue Forecast</div><p>${esc(plan.financial_projections.revenue_forecast)}</p></div>` : ""}
  ${plan.financial_projections.break_even ? `<div class="sub-card"><div class="sub-title">Break Even</div><p>${esc(plan.financial_projections.break_even)}</p></div>` : ""}
  ${plan.financial_projections.year_1_summary ? `<div class="sub-card"><div class="sub-title">Year 1 Summary</div><p>${esc(plan.financial_projections.year_1_summary)}</p></div>` : ""}
</div>` : ""}

${milestonesHtml ? `
<h2><span class="dot" style="background:#FF8A65"></span>${t("bplan_timeline_milestones")}</h2>
<div class="card"><table><tr><th>Milestone</th><th>Timeframe</th><th>Description</th></tr>${milestonesHtml}</table></div>` : ""}

${risksHtml ? `
<h2><span class="dot" style="background:#FF4D6D"></span>${t("bplan_risk_assessment")}</h2>
<div class="card"><table><tr><th>Risk</th><th>Likelihood</th><th>Mitigation</th></tr>${risksHtml}</table></div>` : ""}

${plan.next_steps?.length ? `
<h2><span class="dot" style="background:#6BCB77"></span>Next Steps</h2>
<div class="card next-steps"><ul>${listItems(plan.next_steps)}</ul></div>` : ""}

<div class="footer">
  <div class="footer-logo">iAI<span class="footer-tm">\u2122</span> Clarity</div>
  <div class="footer-tagline">Your thinking, sharpened.</div>
  <div class="footer-contact"><a href="mailto:hello@get-iai.com">hello@get-iai.com</a></div>
  <div class="footer-url">get-iai.com</div>
</div>
</div></body></html>`;
}

export default function BusinessPlanScreen() {
  const insets = useSafeAreaInsets();
  const { t, language } = useLocale();
  const params = useLocalSearchParams<{ topic?: string; planId?: string }>();
  const topic = params.topic ?? "";
  const planId = params.planId;

  const [phase, setPhase] = useState<"intake" | "generating" | "result">(planId ? "generating" : "intake");
  const [plan, setPlan] = useState<any>(null);
  const [savedId, setSavedId] = useState<string | null>(planId ?? null);
  const [downloading, setDownloading] = useState(false);

  const [targetMarket, setTargetMarket] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [budget, setBudget] = useState("");
  const [timeline, setTimeline] = useState("");
  const [revenueModel, setRevenueModel] = useState("");

  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    if (phase === "generating") {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
  }, [phase]);

  const [resolvedTopic, setResolvedTopic] = useState(topic);

  useEffect(() => {
    if (planId) {
      (async () => {
        try {
          const data = await fetchBusinessPlan(planId);
          setPlan(data.plan_data);
          if (data.topic) setResolvedTopic(data.topic);
          setPhase("result");
        } catch {
          Alert.alert("Error", "Could not load business plan.");
          router.back();
        }
      })();
    }
  }, [planId]);

  const handleGenerate = useCallback(async () => {
    setPhase("generating");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      let userApiKey: string | undefined;
      if (Platform.OS !== "web") {
        const key = await SecureStore.getItemAsync("openai_api_key");
        if (key) userApiKey = key;
      }
      const result = await generateBusinessPlan(
        topic,
        { target_market: targetMarket, target_audience: targetAudience, budget, timeline, revenue_model: revenueModel },
        language,
        userApiKey
      );
      setPlan(result.plan);
      setSavedId(result.id);
      setPhase("result");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      setPhase("intake");
      if (err.status === 402) {
        router.push("/paywall");
        return;
      }
      Alert.alert("Error", err.message || "Could not generate business plan.");
    }
  }, [topic, targetMarket, targetAudience, budget, timeline, revenueModel, language]);

  const handleDownload = useCallback(async () => {
    if (!plan || downloading) return;
    setDownloading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const html = buildPdfHtml(plan, resolvedTopic, t);
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: `iAI Clarity — ${resolvedTopic}` });
        } else {
          Alert.alert("Saved", `PDF saved to ${uri}`);
        }
      }
    } catch (err: any) {
      console.error("PDF download failed:", err);
      Alert.alert("Error", "Could not generate PDF.");
    } finally {
      setDownloading(false);
    }
  }, [plan, downloading, resolvedTopic, t]);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{t("bplan_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      {phase === "intake" && (
        <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 60) }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            <View style={styles.topicBanner}>
              <Feather name="briefcase" size={16} color="#C8B4FF" />
              <Text style={styles.topicBannerText}>{topic}</Text>
            </View>

            <Text style={styles.intakeTitle}>{t("bplan_intake_title")}</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t("bplan_target_market")}</Text>
              <TextInput
                style={styles.fieldInput}
                value={targetMarket}
                onChangeText={setTargetMarket}
                placeholder={t("bplan_target_market_placeholder")}
                placeholderTextColor={Colors.TEXT_MUTED}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t("bplan_target_audience")}</Text>
              <TextInput
                style={styles.fieldInput}
                value={targetAudience}
                onChangeText={setTargetAudience}
                placeholder={t("bplan_target_audience_placeholder")}
                placeholderTextColor={Colors.TEXT_MUTED}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t("bplan_budget")}</Text>
              <TextInput
                style={styles.fieldInput}
                value={budget}
                onChangeText={setBudget}
                placeholder={t("bplan_budget_placeholder")}
                placeholderTextColor={Colors.TEXT_MUTED}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t("bplan_timeline")}</Text>
              <TextInput
                style={styles.fieldInput}
                value={timeline}
                onChangeText={setTimeline}
                placeholder={t("bplan_timeline_placeholder")}
                placeholderTextColor={Colors.TEXT_MUTED}
                returnKeyType="next"
                blurOnSubmit={false}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t("bplan_revenue_model")}</Text>
              <TextInput
                style={styles.fieldInput}
                value={revenueModel}
                onChangeText={setRevenueModel}
                placeholder={t("bplan_revenue_model_placeholder")}
                placeholderTextColor={Colors.TEXT_MUTED}
                returnKeyType="done"
                onSubmitEditing={Keyboard.dismiss}
              />
            </View>

            <Pressable
              style={({ pressed }) => [styles.generateBtn, { opacity: pressed ? 0.8 : 1 }]}
              onPress={() => { Keyboard.dismiss(); handleGenerate(); }}
            >
              <Feather name="file-text" size={16} color="#fff" />
              <Text style={styles.generateBtnText}>{t("bplan_submit")}</Text>
            </Pressable>
          </ScrollView>
        </TouchableWithoutFeedback>
      )}

      {phase === "generating" && (
        <View style={styles.generatingWrap}>
          <Animated.View style={[styles.generatingIcon, { opacity: pulseAnim }]}>
            <Feather name="briefcase" size={48} color="#C8B4FF" />
          </Animated.View>
          <Text style={styles.generatingTitle}>{t("bplan_generating")}</Text>
          <Text style={styles.generatingSub}>{t("bplan_generating_sub")}</Text>
          <ActivityIndicator color={Colors.ACCENT} style={{ marginTop: 20 }} />
        </View>
      )}

      {phase === "result" && plan && (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) }]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.planTitle}>{plan.title || resolvedTopic}</Text>

          {plan.executive_summary ? (
            <PlanSection icon="file-text" color="#C8B4FF" title={t("bplan_executive_summary")}>
              <Text style={styles.planText}>{plan.executive_summary}</Text>
            </PlanSection>
          ) : null}

          {plan.problem_solution ? (
            <PlanSection icon="target" color="#FF8A65" title={t("bplan_problem_solution")}>
              <SubCard label="Problem" text={plan.problem_solution.problem} />
              <SubCard label="Solution" text={plan.problem_solution.solution} />
              <SubCard label="Value Proposition" text={plan.problem_solution.value_proposition} />
            </PlanSection>
          ) : null}

          {plan.market_analysis ? (
            <PlanSection icon="bar-chart-2" color="#64B5F6" title={t("bplan_market_analysis")}>
              {plan.market_analysis.market_size ? <SubCard label="Market Size" text={plan.market_analysis.market_size} /> : null}
              {plan.market_analysis.target_segments?.length ? (
                <SubCard label="Target Segments">
                  {plan.market_analysis.target_segments.map((s: string, i: number) => (
                    <BulletItem key={i} text={s} />
                  ))}
                </SubCard>
              ) : null}
              {plan.market_analysis.trends?.length ? (
                <SubCard label="Trends">
                  {plan.market_analysis.trends.map((s: string, i: number) => (
                    <BulletItem key={i} text={s} color="#64B5F6" />
                  ))}
                </SubCard>
              ) : null}
              {plan.market_analysis.regional_factors ? <SubCard label="Regional Factors" text={plan.market_analysis.regional_factors} /> : null}
            </PlanSection>
          ) : null}

          {plan.competitive_landscape?.length ? (
            <PlanSection icon="users" color="#CE93D8" title={t("bplan_competitive_landscape")}>
              {plan.competitive_landscape.map((c: any, i: number) => (
                <View key={i} style={styles.competitorCard}>
                  <Text style={styles.competitorName}>{c.name}</Text>
                  <Text style={styles.planTextSmall}>{c.description}</Text>
                  <View style={styles.competitorRow}>
                    <View style={styles.competitorCol}>
                      <Text style={[styles.competitorLabel, { color: "#6BCB77" }]}>Strengths</Text>
                      <Text style={styles.planTextSmall}>{c.strengths}</Text>
                    </View>
                    <View style={styles.competitorCol}>
                      <Text style={[styles.competitorLabel, { color: "#FF4D6D" }]}>Weaknesses</Text>
                      <Text style={styles.planTextSmall}>{c.weaknesses}</Text>
                    </View>
                  </View>
                  {c.your_advantage ? (
                    <View style={styles.advantageBadge}>
                      <Feather name="check-circle" size={10} color="#6BCB77" />
                      <Text style={styles.advantageText}>{c.your_advantage}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </PlanSection>
          ) : null}

          {plan.business_model ? (
            <PlanSection icon="dollar-sign" color="#81C784" title={t("bplan_business_model_pricing")}>
              {plan.business_model.revenue_streams?.length ? (
                <SubCard label="Revenue Streams">
                  {plan.business_model.revenue_streams.map((s: string, i: number) => (
                    <BulletItem key={i} text={s} color="#81C784" />
                  ))}
                </SubCard>
              ) : null}
              {plan.business_model.pricing_strategy ? <SubCard label="Pricing Strategy" text={plan.business_model.pricing_strategy} /> : null}
              {plan.business_model.cost_structure ? <SubCard label="Cost Structure" text={plan.business_model.cost_structure} /> : null}
              {plan.business_model.unit_economics ? <SubCard label="Unit Economics" text={plan.business_model.unit_economics} /> : null}
            </PlanSection>
          ) : null}

          {plan.go_to_market ? (
            <PlanSection icon="send" color="#FFB74D" title={t("bplan_go_to_market")}>
              {plan.go_to_market.launch_strategy ? <SubCard label="Launch Strategy" text={plan.go_to_market.launch_strategy} /> : null}
              {plan.go_to_market.channels?.length ? (
                <SubCard label="Channels">
                  {plan.go_to_market.channels.map((s: string, i: number) => (
                    <BulletItem key={i} text={s} color="#FFB74D" />
                  ))}
                </SubCard>
              ) : null}
              {plan.go_to_market.partnerships ? <SubCard label="Partnerships" text={plan.go_to_market.partnerships} /> : null}
              {plan.go_to_market.first_100_customers ? <SubCard label="First 100 Customers" text={plan.go_to_market.first_100_customers} /> : null}
            </PlanSection>
          ) : null}

          {plan.growth_strategy ? (
            <PlanSection icon="trending-up" color="#4FC3F7" title={t("bplan_growth_strategy")}>
              {plan.growth_strategy.phase_1 ? <SubCard label="Phase 1 (Months 1-3)" text={plan.growth_strategy.phase_1} /> : null}
              {plan.growth_strategy.phase_2 ? <SubCard label="Phase 2 (Months 4-6)" text={plan.growth_strategy.phase_2} /> : null}
              {plan.growth_strategy.phase_3 ? <SubCard label="Phase 3 (Months 7-12)" text={plan.growth_strategy.phase_3} /> : null}
              {plan.growth_strategy.key_metrics?.length ? (
                <SubCard label="Key Metrics">
                  {plan.growth_strategy.key_metrics.map((s: string, i: number) => (
                    <BulletItem key={i} text={s} color="#4FC3F7" />
                  ))}
                </SubCard>
              ) : null}
            </PlanSection>
          ) : null}

          {plan.financial_projections ? (
            <PlanSection icon="activity" color="#6BCB77" title={t("bplan_financial_projections")}>
              {plan.financial_projections.startup_costs ? <SubCard label="Startup Costs" text={plan.financial_projections.startup_costs} /> : null}
              {plan.financial_projections.monthly_costs ? <SubCard label="Monthly Costs" text={plan.financial_projections.monthly_costs} /> : null}
              {plan.financial_projections.revenue_forecast ? <SubCard label="Revenue Forecast" text={plan.financial_projections.revenue_forecast} /> : null}
              {plan.financial_projections.break_even ? <SubCard label="Break Even" text={plan.financial_projections.break_even} /> : null}
              {plan.financial_projections.year_1_summary ? <SubCard label="Year 1 Summary" text={plan.financial_projections.year_1_summary} /> : null}
            </PlanSection>
          ) : null}

          {plan.timeline_milestones?.length ? (
            <PlanSection icon="clock" color="#FF8A65" title={t("bplan_timeline_milestones")}>
              {plan.timeline_milestones.map((m: any, i: number) => (
                <View key={i} style={styles.milestoneCard}>
                  <View style={styles.milestoneNumCircle}>
                    <Text style={styles.milestoneNumText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.milestoneName}>{m.milestone}</Text>
                    <Text style={styles.milestoneTime}>{m.timeframe}</Text>
                    <Text style={styles.planTextSmall}>{m.description}</Text>
                  </View>
                </View>
              ))}
            </PlanSection>
          ) : null}

          {plan.risk_assessment?.length ? (
            <PlanSection icon="alert-triangle" color="#FF4D6D" title={t("bplan_risk_assessment")}>
              {plan.risk_assessment.map((r: any, i: number) => (
                <View key={i} style={styles.riskCard}>
                  <View style={styles.riskHeader}>
                    <Text style={styles.riskName}>{r.risk}</Text>
                    <View style={[styles.riskBadge, { borderColor: r.likelihood === "High" ? "#FF4D6D" : r.likelihood === "Medium" ? "#FFB74D" : "#6BCB77" }]}>
                      <Text style={[styles.riskBadgeText, { color: r.likelihood === "High" ? "#FF4D6D" : r.likelihood === "Medium" ? "#FFB74D" : "#6BCB77" }]}>{r.likelihood}</Text>
                    </View>
                  </View>
                  <Text style={styles.planTextSmall}>{r.mitigation}</Text>
                </View>
              ))}
            </PlanSection>
          ) : null}

          {plan.next_steps?.length ? (
            <PlanSection icon="check-circle" color="#6BCB77" title="Next Steps">
              {plan.next_steps.map((s: string, i: number) => (
                <View key={i} style={styles.nextStepRow}>
                  <View style={styles.nextStepNum}><Text style={styles.nextStepNumText}>{i + 1}</Text></View>
                  <Text style={[styles.planText, { flex: 1 }]}>{s}</Text>
                </View>
              ))}
            </PlanSection>
          ) : null}

          <Pressable
            style={({ pressed }) => [styles.downloadBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={handleDownload}
            disabled={downloading}
          >
            {downloading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Feather name="download" size={16} color="#fff" />
                <Text style={styles.downloadBtnText}>{t("bplan_download")}</Text>
              </>
            )}
          </Pressable>
        </ScrollView>
      )}
    </View>
  );
}

function PlanSection({ icon, color, title, children }: { icon: string; color: string; title: string; children: React.ReactNode }) {
  return (
    <View style={styles.planSection}>
      <View style={styles.planSectionHeader}>
        <Feather name={icon as any} size={13} color={color} />
        <Text style={[styles.planSectionTitle, { color }]}>{title}</Text>
      </View>
      <View style={styles.planSectionBody}>{children}</View>
    </View>
  );
}

function SubCard({ label, text, children }: { label: string; text?: string; children?: React.ReactNode }) {
  return (
    <View style={styles.subCard}>
      <Text style={styles.subCardLabel}>{label}</Text>
      {text ? <Text style={styles.planText}>{text}</Text> : null}
      {children}
    </View>
  );
}

function BulletItem({ text, color }: { text: string; color?: string }) {
  return (
    <View style={styles.bulletRow}>
      <View style={[styles.bulletDot, color ? { backgroundColor: color } : undefined]} />
      <Text style={[styles.planText, { flex: 1 }]}>{text}</Text>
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
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: Colors.TEXT_PRIMARY,
    flex: 1,
    textAlign: "center",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 14,
  },
  topicBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.15)",
  },
  topicBannerText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.ACCENT,
    flex: 1,
  },
  intakeTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    marginTop: 4,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  fieldInput: {
    backgroundColor: Colors.SURFACE,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
  },
  generateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#C8B4FF",
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 8,
  },
  generateBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#0A0A12",
  },
  generatingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  generatingIcon: {
    marginBottom: 20,
  },
  generatingTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 18,
    color: Colors.TEXT_PRIMARY,
    textAlign: "center",
  },
  generatingSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  planTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 28,
  },
  planSection: {
    gap: 8,
  },
  planSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 6,
  },
  planSectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  planSectionBody: {
    backgroundColor: "rgba(255,255,255,0.02)",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    gap: 8,
  },
  planText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 20,
  },
  planTextSmall: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
  },
  subCard: {
    backgroundColor: "rgba(200,180,255,0.04)",
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  subCardLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 4,
  },
  bulletDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.ACCENT,
    marginTop: 7,
    flexShrink: 0,
  },
  competitorCard: {
    backgroundColor: "rgba(206,147,216,0.04)",
    borderRadius: 8,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(206,147,216,0.1)",
  },
  competitorName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
  },
  competitorRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  competitorCol: {
    flex: 1,
    gap: 2,
  },
  competitorLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  advantageBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(107,203,119,0.08)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginTop: 4,
  },
  advantageText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#6BCB77",
    flex: 1,
  },
  milestoneCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  milestoneNumCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(255,138,101,0.15)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  milestoneNumText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#FF8A65",
  },
  milestoneName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
  },
  milestoneTime: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#FF8A65",
    marginBottom: 2,
  },
  riskCard: {
    backgroundColor: "rgba(255,77,109,0.04)",
    borderRadius: 8,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(255,77,109,0.1)",
  },
  riskHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  riskName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
    flex: 1,
  },
  riskBadge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  riskBadgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 10,
    letterSpacing: 0.3,
  },
  nextStepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  nextStepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(107,203,119,0.15)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  nextStepNumText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#6BCB77",
  },
  downloadBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#C8B4FF",
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 12,
    marginBottom: 20,
  },
  downloadBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#0A0A12",
  },
});
