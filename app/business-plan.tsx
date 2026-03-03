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
import * as FileSystem from "expo-file-system/legacy";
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
    const lColor = r.likelihood === "High" ? "#C0392B" : r.likelihood === "Medium" ? "#E67E22" : "#27AE60";
    return `<tr><td>${esc(r.risk)}</td><td><span class="badge" style="color:${lColor};border-color:${lColor}">${esc(r.likelihood)}</span></td><td>${esc(r.mitigation)}</td></tr>`;
  }).join("");

  const listItems = (arr: any[]) => arr?.map((i: string) => `<li>${esc(i)}</li>`).join("") ?? "";

  const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  const tocItems: {label: string; num: string}[] = [];
  let secNum = 1;
  const sec = (label: string) => { const n = String(secNum++); tocItems.push({label, num: n}); return n; };

  const nExec = sec(t("bplan_executive_summary"));
  const nProb = plan.problem_solution ? sec(t("bplan_problem_solution")) : "";
  const nMarket = plan.market_analysis ? sec(t("bplan_market_analysis")) : "";
  const nComp = competitorsHtml ? sec(t("bplan_competitive_landscape")) : "";
  const nBiz = plan.business_model ? sec(t("bplan_business_model_pricing")) : "";
  const nGtm = plan.go_to_market ? sec(t("bplan_go_to_market")) : "";
  const nGrowth = plan.growth_strategy ? sec(t("bplan_growth_strategy")) : "";
  const nFin = plan.financial_projections ? sec(t("bplan_financial_projections")) : "";
  const nTime = milestonesHtml ? sec(t("bplan_timeline_milestones")) : "";
  const nRisk = risksHtml ? sec(t("bplan_risk_assessment")) : "";
  const nNext = plan.next_steps?.length ? sec("Next Steps") : "";

  const tocHtml = tocItems.map(i => `<div class="toc-item"><span class="toc-num">${i.num}.</span><span class="toc-label">${i.label}</span></div>`).join("");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>iAI Clarity - Business Plan: ${esc(topic)}</title>
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Inter',system-ui,-apple-system,sans-serif;background:#fff;color:#1a1a1a;min-height:100vh;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{padding:56px 52px;max-width:820px;margin:0 auto}

.cover{min-height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:#000;color:#fff;padding:80px 52px;page-break-after:always}
.cover-brand{margin-bottom:48px}
.cover-logo{font-size:52px;font-weight:800;letter-spacing:-2.5px;color:#fff}
.cover-logo-tm{font-size:13px;font-weight:400;color:rgba(255,255,255,0.4);vertical-align:super;margin-left:1px}
.cover-product{font-size:13px;font-weight:600;letter-spacing:4px;text-transform:uppercase;color:rgba(255,255,255,0.35);margin-top:6px}
.cover-line{width:48px;height:2px;background:linear-gradient(90deg,#7B68EE,#9B8FFF);margin:32px auto}
.cover-title{font-size:30px;font-weight:700;letter-spacing:-0.8px;line-height:1.25;color:#fff;max-width:560px}
.cover-subtitle{font-size:15px;font-weight:400;color:rgba(255,255,255,0.5);margin-top:16px;line-height:1.6;max-width:480px}
.cover-date{font-size:12px;font-weight:500;color:rgba(255,255,255,0.3);margin-top:40px;letter-spacing:1px;text-transform:uppercase}
.cover-confidential{font-size:10px;font-weight:500;color:rgba(255,255,255,0.2);margin-top:12px;letter-spacing:0.5px}

.toc-page{padding:56px 52px;max-width:820px;margin:0 auto;page-break-after:always}
.toc-title{font-size:22px;font-weight:700;letter-spacing:-0.5px;color:#000;margin-bottom:8px}
.toc-line{width:40px;height:2px;background:#7B68EE;margin-bottom:32px}
.toc-item{display:flex;align-items:baseline;padding:10px 0;border-bottom:1px solid #f0f0f0}
.toc-num{font-size:13px;font-weight:700;color:#7B68EE;min-width:28px}
.toc-label{font-size:13px;font-weight:500;color:#333;letter-spacing:0.3px}

.page-header{display:flex;justify-content:space-between;align-items:center;padding-bottom:16px;margin-bottom:24px;border-bottom:1px solid #e8e8e8}
.page-header-logo{font-size:16px;font-weight:700;letter-spacing:-0.8px;color:#000}
.page-header-logo .tm{font-size:7px;color:#999;vertical-align:super}
.page-header-right{font-size:9px;font-weight:500;color:#999;letter-spacing:0.5px;text-transform:uppercase}

.chapter{margin-bottom:28px}
h2{font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#000;margin:0 0 14px;padding-bottom:8px;border-bottom:2px solid #000;page-break-after:avoid}
h2 .accent{display:inline-block;width:10px;height:2px;background:#7B68EE;margin-right:8px;vertical-align:middle}
h2 .sec-num{color:#7B68EE;margin-right:6px}

.section{margin-bottom:4px}
.section p{font-size:13px;color:#444;line-height:1.8;margin-bottom:8px}
.section ul{padding-left:20px;margin:8px 0 16px}
.section li{font-size:13px;color:#444;line-height:1.8;margin-bottom:4px}

.sub-block{background:#f8f8f8;border-left:3px solid #e0e0e0;padding:14px 18px;margin:10px 0;border-radius:0 4px 4px 0;page-break-inside:avoid}
.sub-block.accent{border-left-color:#7B68EE}
.sub-block .sub-label{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#888;margin-bottom:6px}
.sub-block p{font-size:13px;color:#444;line-height:1.7;margin:0}

table{width:100%;border-collapse:collapse;font-size:12px;margin:12px 0;page-break-inside:avoid}
thead{background:#f5f5f5}
th{text-align:left;font-weight:700;color:#000;padding:10px 12px;border-bottom:2px solid #ddd;font-size:10px;text-transform:uppercase;letter-spacing:0.5px}
td{padding:10px 12px;border-bottom:1px solid #eee;color:#555;vertical-align:top;line-height:1.6}
.td-name{font-weight:600;color:#1a1a1a;min-width:100px}
.td-adv{color:#27AE60;font-weight:500}
.badge{font-size:10px;font-weight:600;padding:3px 10px;border-radius:12px;border:1.5px solid;display:inline-block;letter-spacing:0.3px}

.next-steps{counter-reset:step}
.next-steps li{list-style:none;position:relative;padding-left:36px;margin-bottom:12px;counter-increment:step}
.next-steps li::before{content:counter(step);position:absolute;left:0;top:0;width:24px;height:24px;border-radius:12px;background:#000;color:#fff;font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;line-height:24px;text-align:center}

.disclaimer-page{page-break-before:always;padding:56px 52px;max-width:820px;margin:0 auto}
.disclaimer-title{font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#000;margin-bottom:14px;padding-bottom:8px;border-bottom:2px solid #000}
.disclaimer-title .accent{display:inline-block;width:10px;height:2px;background:#7B68EE;margin-right:8px;vertical-align:middle}
.disclaimer-text{font-size:11px;color:#666;line-height:1.8;margin-bottom:12px}
.disclaimer-text strong{color:#444;font-weight:600}
.disclaimer-list{padding-left:18px;margin:8px 0 16px}
.disclaimer-list li{font-size:11px;color:#666;line-height:1.8;margin-bottom:4px}
.disclaimer-date{font-size:10px;color:#999;margin-top:20px;font-style:italic}

.footer-page{page-break-before:always;min-height:60vh;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:80px 52px}
.footer-brand{font-size:24px;font-weight:800;letter-spacing:-1.2px;color:#000}
.footer-brand .tm{font-size:8px;color:#999;vertical-align:super}
.footer-product{font-size:10px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#999;margin-top:2px}
.footer-tagline{font-size:11px;color:#bbb;margin-top:12px;font-style:italic}
.footer-divider{width:32px;height:1px;background:#ddd;margin:16px auto}
.footer-company{font-size:11px;font-weight:600;color:#666;letter-spacing:0.5px}
.footer-contact{font-size:11px;color:#999;margin-top:6px}
.footer-contact a{color:#7B68EE;text-decoration:none;font-weight:500}
.footer-url{font-size:10px;color:#bbb;margin-top:4px;letter-spacing:0.3px}
.footer-legal{font-size:9px;color:#ccc;margin-top:16px;line-height:1.5}

@media print{
  .cover{background:#000 !important}
}
@page{margin:0;size:A4}
</style></head><body>

<div class="cover">
  <div class="cover-brand">
    <div class="cover-logo">iAI<span class="cover-logo-tm">\u2122</span></div>
    <div class="cover-product">Clarity</div>
  </div>
  <div class="cover-line"></div>
  <div class="cover-title">${esc(plan.title || topic)}</div>
  <div class="cover-subtitle">Business Plan</div>
  <div class="cover-date">${dateStr}</div>
  <div class="cover-confidential">Confidential - Prepared by iAI Technologies</div>
</div>

<div class="toc-page">
  <div class="page-header">
    <div class="page-header-logo">iAI<span class="tm">\u2122</span> Clarity</div>
    <div class="page-header-right">${dateStr}</div>
  </div>
  <div class="toc-title">Table of Contents</div>
  <div class="toc-line"></div>
  ${tocHtml}
</div>

<div class="page">
<div class="page-header">
  <div class="page-header-logo">iAI<span class="tm">\u2122</span> Clarity</div>
  <div class="page-header-right">${dateStr}</div>
</div>

<div class="chapter">
<h2><span class="sec-num">${nExec}.</span><span class="accent"></span>${t("bplan_executive_summary")}</h2>
<div class="section"><p>${esc(plan.executive_summary)}</p></div>
</div>

${plan.problem_solution ? `
<div class="chapter">
<h2><span class="sec-num">${nProb}.</span><span class="accent"></span>${t("bplan_problem_solution")}</h2>
<div class="section">
  <div class="sub-block accent"><div class="sub-label">Problem</div><p>${esc(plan.problem_solution.problem)}</p></div>
  <div class="sub-block accent"><div class="sub-label">Solution</div><p>${esc(plan.problem_solution.solution)}</p></div>
  <div class="sub-block accent"><div class="sub-label">Value Proposition</div><p>${esc(plan.problem_solution.value_proposition)}</p></div>
</div>
</div>` : ""}

${plan.market_analysis ? `
<div class="chapter">
<h2><span class="sec-num">${nMarket}.</span><span class="accent"></span>${t("bplan_market_analysis")}</h2>
<div class="section">
  <div class="sub-block"><div class="sub-label">Market Size</div><p>${esc(plan.market_analysis.market_size)}</p></div>
  ${plan.market_analysis.target_segments?.length ? `<div class="sub-block"><div class="sub-label">Target Segments</div><ul>${listItems(plan.market_analysis.target_segments)}</ul></div>` : ""}
  ${plan.market_analysis.trends?.length ? `<div class="sub-block"><div class="sub-label">Trends</div><ul>${listItems(plan.market_analysis.trends)}</ul></div>` : ""}
  ${plan.market_analysis.regional_factors ? `<div class="sub-block"><div class="sub-label">Regional Factors</div><p>${esc(plan.market_analysis.regional_factors)}</p></div>` : ""}
</div>
</div>` : ""}

${competitorsHtml ? `
<div class="chapter">
<h2><span class="sec-num">${nComp}.</span><span class="accent"></span>${t("bplan_competitive_landscape")}</h2>
<div class="section"><table><thead><tr><th>Name</th><th>Description</th><th>Strengths</th><th>Weaknesses</th><th>Your Advantage</th></tr></thead><tbody>${competitorsHtml}</tbody></table></div>
</div>` : ""}

${plan.business_model ? `
<div class="chapter">
<h2><span class="sec-num">${nBiz}.</span><span class="accent"></span>${t("bplan_business_model_pricing")}</h2>
<div class="section">
  ${plan.business_model.revenue_streams?.length ? `<div class="sub-block"><div class="sub-label">Revenue Streams</div><ul>${listItems(plan.business_model.revenue_streams)}</ul></div>` : ""}
  ${plan.business_model.pricing_strategy ? `<div class="sub-block"><div class="sub-label">Pricing Strategy</div><p>${esc(plan.business_model.pricing_strategy)}</p></div>` : ""}
  ${plan.business_model.cost_structure ? `<div class="sub-block"><div class="sub-label">Cost Structure</div><p>${esc(plan.business_model.cost_structure)}</p></div>` : ""}
  ${plan.business_model.unit_economics ? `<div class="sub-block"><div class="sub-label">Unit Economics</div><p>${esc(plan.business_model.unit_economics)}</p></div>` : ""}
</div>
</div>` : ""}

${plan.go_to_market ? `
<div class="chapter">
<h2><span class="sec-num">${nGtm}.</span><span class="accent"></span>${t("bplan_go_to_market")}</h2>
<div class="section">
  ${plan.go_to_market.launch_strategy ? `<div class="sub-block"><div class="sub-label">Launch Strategy</div><p>${esc(plan.go_to_market.launch_strategy)}</p></div>` : ""}
  ${plan.go_to_market.channels?.length ? `<div class="sub-block"><div class="sub-label">Channels</div><ul>${listItems(plan.go_to_market.channels)}</ul></div>` : ""}
  ${plan.go_to_market.partnerships ? `<div class="sub-block"><div class="sub-label">Partnerships</div><p>${esc(plan.go_to_market.partnerships)}</p></div>` : ""}
  ${plan.go_to_market.first_100_customers ? `<div class="sub-block"><div class="sub-label">First 100 Customers</div><p>${esc(plan.go_to_market.first_100_customers)}</p></div>` : ""}
</div>
</div>` : ""}

${plan.growth_strategy ? `
<div class="chapter">
<h2><span class="sec-num">${nGrowth}.</span><span class="accent"></span>${t("bplan_growth_strategy")}</h2>
<div class="section">
  ${plan.growth_strategy.phase_1 ? `<div class="sub-block"><div class="sub-label">Phase 1 (Months 1-3)</div><p>${esc(plan.growth_strategy.phase_1)}</p></div>` : ""}
  ${plan.growth_strategy.phase_2 ? `<div class="sub-block"><div class="sub-label">Phase 2 (Months 4-6)</div><p>${esc(plan.growth_strategy.phase_2)}</p></div>` : ""}
  ${plan.growth_strategy.phase_3 ? `<div class="sub-block"><div class="sub-label">Phase 3 (Months 7-12)</div><p>${esc(plan.growth_strategy.phase_3)}</p></div>` : ""}
  ${plan.growth_strategy.key_metrics?.length ? `<div class="sub-block"><div class="sub-label">Key Metrics</div><ul>${listItems(plan.growth_strategy.key_metrics)}</ul></div>` : ""}
</div>
</div>` : ""}

${plan.financial_projections ? `
<div class="chapter">
<h2><span class="sec-num">${nFin}.</span><span class="accent"></span>${t("bplan_financial_projections")}</h2>
<div class="section">
  ${plan.financial_projections.startup_costs ? `<div class="sub-block"><div class="sub-label">Startup Costs</div><p>${esc(plan.financial_projections.startup_costs)}</p></div>` : ""}
  ${plan.financial_projections.monthly_costs ? `<div class="sub-block"><div class="sub-label">Monthly Costs</div><p>${esc(plan.financial_projections.monthly_costs)}</p></div>` : ""}
  ${plan.financial_projections.revenue_forecast ? `<div class="sub-block"><div class="sub-label">Revenue Forecast</div><p>${esc(plan.financial_projections.revenue_forecast)}</p></div>` : ""}
  ${plan.financial_projections.break_even ? `<div class="sub-block"><div class="sub-label">Break Even</div><p>${esc(plan.financial_projections.break_even)}</p></div>` : ""}
  ${plan.financial_projections.year_1_summary ? `<div class="sub-block"><div class="sub-label">Year 1 Summary</div><p>${esc(plan.financial_projections.year_1_summary)}</p></div>` : ""}
</div>
</div>` : ""}

${milestonesHtml ? `
<div class="chapter">
<h2><span class="sec-num">${nTime}.</span><span class="accent"></span>${t("bplan_timeline_milestones")}</h2>
<div class="section"><table><thead><tr><th>Milestone</th><th>Timeframe</th><th>Description</th></tr></thead><tbody>${milestonesHtml}</tbody></table></div>
</div>` : ""}

${risksHtml ? `
<div class="chapter">
<h2><span class="sec-num">${nRisk}.</span><span class="accent"></span>${t("bplan_risk_assessment")}</h2>
<div class="section"><table><thead><tr><th>Risk</th><th>Likelihood</th><th>Mitigation</th></tr></thead><tbody>${risksHtml}</tbody></table></div>
</div>` : ""}

${plan.next_steps?.length ? `
<div class="chapter">
<h2><span class="sec-num">${nNext}.</span><span class="accent"></span>Next Steps</h2>
<div class="section"><ul class="next-steps">${listItems(plan.next_steps)}</ul></div>
</div>` : ""}

<div class="disclaimer-page">
  <div class="page-header">
    <div class="page-header-logo">iAI<span class="tm">\u2122</span> Clarity</div>
    <div class="page-header-right">${dateStr}</div>
  </div>
  <div class="disclaimer-title"><span class="accent"></span>Disclaimer</div>
  <div class="disclaimer-text"><strong>AI-Generated Content.</strong> This business plan was generated by iAI Clarity using artificial intelligence (GPT-4o-mini) based on the user's conversation history and live web research conducted at the time of generation. While the AI is instructed to use only factual, research-backed data, AI-generated content may contain inaccuracies, outdated information, or estimations that should be independently verified.</div>
  <div class="disclaimer-text"><strong>Market Data and Financial Projections.</strong> Market sizes, growth rates, competitor information, and financial projections cited in this document are sourced from publicly available web data as of the generation date. These figures are provided for planning purposes only and should not be treated as guarantees or audited financial statements. Verify all key figures with primary sources before making investment or business decisions.</div>
  <div class="disclaimer-text"><strong>No Professional Advice.</strong> This document does not constitute legal, financial, tax, or professional business advice. Consult qualified professionals before making significant business, legal, or financial commitments based on this plan.</div>
  <div class="disclaimer-text"><strong>Confidentiality.</strong> This document is prepared exclusively for the intended recipient and contains proprietary analysis. Do not distribute without the author's consent.</div>
  <div class="disclaimer-date">Document generated on ${dateStr} by iAI Clarity (iAI Technologies).</div>
</div>

<div class="footer-page">
  <div class="footer-brand">iAI<span class="tm">\u2122</span></div>
  <div class="footer-product">Clarity</div>
  <div class="footer-tagline">Your thinking, sharpened.</div>
  <div class="footer-divider"></div>
  <div class="footer-company">iAI Technologies</div>
  <div class="footer-contact"><a href="mailto:hello@get-iai.com">hello@get-iai.com</a></div>
  <div class="footer-url">get-iai.com</div>
  <div class="footer-legal">\u00A9 ${new Date().getFullYear()} iAI Technologies. All rights reserved.</div>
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
        const safeName = (resolvedTopic || "Business_Plan").replace(/[^a-zA-Z0-9]/g, "_").substring(0, 40);
        const fileName = `iAI_Clarity_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`;
        const destUri = FileSystem.documentDirectory + fileName;
        await FileSystem.copyAsync({ from: uri, to: destUri });
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(destUri, { mimeType: "application/pdf", dialogTitle: `iAI Clarity - ${resolvedTopic}`, UTI: "com.adobe.pdf" });
        } else {
          Alert.alert("Saved", `PDF saved to ${destUri}`);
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
