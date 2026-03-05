import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  FlatList,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import * as Haptics from "expo-haptics";
import { Feather } from "@expo/vector-icons";
import { Audio } from "expo-av";
import * as FileSystem from "expo-file-system/legacy";
import * as SecureStore from "expo-secure-store";
import * as DocumentPicker from "expo-document-picker";
import { useAuth } from "@/lib/auth-context";
import { useGuest } from "@/lib/guest-context";
import { useLocale } from "@/lib/locale-context";
import { sendMessage, sendGuestMessage, transcribeAudio, uploadFile, ChatResponse, MarketResearch, MvpBlueprint } from "@/lib/api";
import Colors from "@/constants/colors";

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*\*(.+?)\*\*\*/g, "$1")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/`(.+?)`/g, "$1")
    .trim();
}

type MessageRole = "user" | "ai";

interface Message {
  id: string;
  role: MessageRole;
  text: string;
  question?: string;
  topic?: string;
  connectedThoughts?: string[];
  marketResearch?: MarketResearch | null;
  mvpBlueprint?: MvpBlueprint | null;
}

function UserBubble({ text }: { text: string }) {
  return (
    <View style={styles.userBubbleWrap}>
      <View style={styles.userBubble}>
        <Text style={styles.userBubbleText}>{text}</Text>
      </View>
    </View>
  );
}

function MarketResearchSection({ research, t, onExploreMvp }: { research: MarketResearch; t: (k: string) => string; onExploreMvp?: () => void }) {
  return (
    <View style={styles.marketWrap}>
      <View style={styles.marketHeader}>
        <Feather name="bar-chart-2" size={12} color="#64B5F6" />
        <Text style={styles.marketHeaderText}>{t("market_research_title")}</Text>
      </View>

      {research.competitors?.length > 0 && (
        <View style={styles.marketSection}>
          <Text style={styles.marketSectionTitle}>{t("market_competitors")}</Text>
          {research.competitors.map((c, i) => (
            <View key={i} style={styles.marketItem}>
              <Text style={styles.marketItemName}>{c.name}</Text>
              <Text style={styles.marketItemDesc}>{c.what_they_do}</Text>
              <Text style={styles.marketItemWeak}>{t("market_weakness")}: {c.weakness}</Text>
            </View>
          ))}
        </View>
      )}

      {research.gaps?.length > 0 && (
        <View style={styles.marketSection}>
          <Text style={[styles.marketSectionTitle, { color: "#FFB74D" }]}>{t("market_gaps")}</Text>
          {research.gaps.map((g, i) => (
            <View key={i} style={styles.marketItem}>
              <Text style={styles.marketItemName}>{g.area}</Text>
              <Text style={styles.marketItemDesc}>{g.why_it_matters}</Text>
            </View>
          ))}
        </View>
      )}

      {research.niches?.length > 0 && (
        <View style={styles.marketSection}>
          <Text style={[styles.marketSectionTitle, { color: "#6BCB77" }]}>{t("market_niches")}</Text>
          {research.niches.map((n, i) => (
            <View key={i} style={styles.marketItem}>
              <Text style={styles.marketItemName}>{n.niche}</Text>
              <Text style={styles.marketItemDesc}>{n.potential}</Text>
            </View>
          ))}
        </View>
      )}

      {research.tools && research.tools.length > 0 && (
        <View style={styles.marketSection}>
          <Text style={[styles.marketSectionTitle, { color: "#CE93D8" }]}>{t("market_tools")}</Text>
          {research.tools.map((tool, i) => (
            <View key={i} style={styles.marketItem}>
              <Text style={styles.marketItemName}>{tool.name}</Text>
              <Text style={styles.marketItemDesc}>{tool.what_it_does}</Text>
              {tool.url ? <Text style={styles.marketItemUrl}>{tool.url}</Text> : null}
            </View>
          ))}
        </View>
      )}

      {research.mvp_route && (
        <View style={styles.marketSection}>
          <Text style={[styles.marketSectionTitle, { color: "#FF8A65" }]}>{t("market_mvp")}</Text>
          <View style={styles.marketItem}>
            <Text style={styles.marketItemName}>{research.mvp_route.approach}</Text>
            {research.mvp_route.steps?.map((step, i) => (
              <View key={i} style={styles.mvpStepRow}>
                <Text style={styles.mvpStepNum}>{i + 1}</Text>
                <Text style={[styles.marketItemDesc, { flex: 1 }]}>{step}</Text>
              </View>
            ))}
            {research.mvp_route.timeline ? (
              <View style={styles.mvpTimeline}>
                <Feather name="clock" size={11} color="#FF8A65" />
                <Text style={styles.mvpTimelineText}>{research.mvp_route.timeline}</Text>
              </View>
            ) : null}
            {onExploreMvp && (
              <Pressable style={styles.exploreMvpBtn} onPress={onExploreMvp}>
                <Feather name="message-circle" size={13} color="#FF8A65" />
                <Text style={styles.exploreMvpText}>{t("explore_mvp")}</Text>
                <Feather name="arrow-right" size={13} color="#FF8A65" />
              </Pressable>
            )}
          </View>
        </View>
      )}
    </View>
  );
}

function MvpBlueprintSection({ blueprint, t }: { blueprint: MvpBlueprint; t: (k: string) => string }) {
  return (
    <View style={styles.blueprintWrap}>
      <View style={styles.blueprintHeader}>
        <Feather name="map" size={13} color="#4FC3F7" />
        <Text style={styles.blueprintHeaderText}>{t("mvp_blueprint_title")}</Text>
      </View>

      {blueprint.idea_summary ? (
        <View style={styles.blueprintCard}>
          <View style={styles.blueprintCardHeader}>
            <Feather name="target" size={12} color="#81C784" />
            <Text style={styles.blueprintCardTitle}>{t("bp_idea")}</Text>
          </View>
          <Text style={styles.blueprintCardBody}>{blueprint.idea_summary}</Text>
        </View>
      ) : null}

      {blueprint.refine_prompt ? (
        <View style={styles.blueprintCard}>
          <View style={styles.blueprintCardHeader}>
            <Feather name="terminal" size={12} color="#CE93D8" />
            <Text style={[styles.blueprintCardTitle, { color: "#CE93D8" }]}>{t("bp_prompt")}</Text>
          </View>
          <View style={styles.promptBox}>
            <Text style={styles.promptText}>{blueprint.refine_prompt}</Text>
          </View>
        </View>
      ) : null}

      {blueprint.build_steps?.length > 0 ? (
        <View style={styles.blueprintCard}>
          <View style={styles.blueprintCardHeader}>
            <Feather name="list" size={12} color="#FF8A65" />
            <Text style={[styles.blueprintCardTitle, { color: "#FF8A65" }]}>{t("bp_steps")}</Text>
          </View>
          {blueprint.build_steps.map((step, i) => (
            <View key={i} style={styles.bpStep}>
              <View style={styles.bpStepNumCircle}>
                <Text style={styles.bpStepNumText}>{i + 1}</Text>
              </View>
              <View style={styles.bpStepContent}>
                <Text style={styles.bpStepTitle}>{step.title}</Text>
                <Text style={styles.bpStepDesc}>{step.description}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {blueprint.tools_needed?.length > 0 ? (
        <View style={styles.blueprintCard}>
          <View style={styles.blueprintCardHeader}>
            <Feather name="tool" size={12} color="#64B5F6" />
            <Text style={[styles.blueprintCardTitle, { color: "#64B5F6" }]}>{t("bp_tools")}</Text>
          </View>
          {blueprint.tools_needed.map((tool, i) => (
            <View key={i} style={styles.bpToolRow}>
              <View style={styles.bpToolTopRow}>
                <Text style={styles.bpToolName}>{tool.name}</Text>
                <View style={styles.bpToolCostBadge}>
                  <Text style={styles.bpToolCostText}>{tool.cost}</Text>
                </View>
              </View>
              <Text style={styles.bpToolPurpose}>{tool.purpose}</Text>
              {tool.url ? <Text style={styles.bpToolUrl}>{tool.url}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}

      {blueprint.requirements?.length > 0 ? (
        <View style={styles.blueprintCard}>
          <View style={styles.blueprintCardHeader}>
            <Feather name="check-circle" size={12} color="#FFB74D" />
            <Text style={[styles.blueprintCardTitle, { color: "#FFB74D" }]}>{t("bp_requirements")}</Text>
          </View>
          {blueprint.requirements.map((req, i) => (
            <View key={i} style={styles.bpReqRow}>
              <Feather name="check" size={11} color="#FFB74D" />
              <Text style={styles.bpReqText}>{req}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {(blueprint.timeline || blueprint.estimated_cost) ? (
        <View style={styles.blueprintFooter}>
          {blueprint.timeline ? (
            <View style={styles.bpFooterItem}>
              <Feather name="clock" size={13} color="#4FC3F7" />
              <View>
                <Text style={styles.bpFooterLabel}>{t("bp_timeline")}</Text>
                <Text style={styles.bpFooterValue}>{blueprint.timeline}</Text>
              </View>
            </View>
          ) : null}
          {blueprint.timeline && blueprint.estimated_cost ? <View style={styles.bpFooterDivider} /> : null}
          {blueprint.estimated_cost ? (
            <View style={styles.bpFooterItem}>
              <Feather name="dollar-sign" size={13} color="#81C784" />
              <View>
                <Text style={styles.bpFooterLabel}>{t("bp_cost")}</Text>
                <Text style={styles.bpFooterValue}>{blueprint.estimated_cost}</Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function AIBubble({ text, question, topic, connectedThoughts, connectedLabel, marketResearch, mvpBlueprint, t, onExploreMvp }: { text: string; question?: string; topic?: string; connectedThoughts?: string[]; connectedLabel: string; marketResearch?: MarketResearch | null; mvpBlueprint?: MvpBlueprint | null; t: (k: string) => string; onExploreMvp?: () => void }) {
  return (
    <View style={styles.aiBubbleWrap}>
      {topic ? (
        <View style={styles.topicChip}>
          <Text style={styles.topicText}>{topic}</Text>
        </View>
      ) : null}
      <Text style={styles.aiBubbleText}>{stripMarkdown(text)}</Text>
      {question ? (
        <View style={styles.questionBox}>
          <View style={styles.questionLine} />
          <Text style={styles.questionText}>{stripMarkdown(question)}</Text>
        </View>
      ) : null}
      {mvpBlueprint && mvpBlueprint.build_steps?.length > 0 ? (
        <MvpBlueprintSection blueprint={mvpBlueprint} t={t} />
      ) : null}
      {marketResearch && (marketResearch.competitors?.length > 0 || marketResearch.gaps?.length > 0 || marketResearch.niches?.length > 0 || marketResearch.tools?.length || marketResearch.mvp_route) ? (
        <MarketResearchSection research={marketResearch} t={t} onExploreMvp={marketResearch.mvp_route ? onExploreMvp : undefined} />
      ) : null}
      {connectedThoughts && connectedThoughts.length > 0 ? (
        <View style={styles.connectedWrap}>
          <Text style={styles.connectedLabel}>{connectedLabel}</Text>
          {connectedThoughts.map((thought, i) => (
            <View key={i} style={styles.connectedPill}>
              <Text style={styles.connectedPillText}>{thought}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function TypingIndicator({ label }: { label: string }) {
  return (
    <View style={styles.typingWrap}>
      <ActivityIndicator size="small" color={Colors.ACCENT} />
      <Text style={styles.typingText}>{label}</Text>
    </View>
  );
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useAuth();
  const { isGuest, guestMessageCount, guestLimit, incrementGuestMessages } = useGuest();
  const { t, language } = useLocale();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!session && !isGuest) router.replace("/");
  }, [session, isGuest]);

  const toggleVoice = useCallback(async () => {
    if (isRecording) {
      setIsRecording(false);
      setTranscribing(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      try {
        if (!recordingRef.current) throw new Error("No active recording");
        await recordingRef.current.stopAndUnloadAsync();
        const uri = recordingRef.current.getURI();
        recordingRef.current = null;
        await Audio.setAudioModeAsync({ allowsRecordingIOS: false });

        if (!uri) throw new Error("No recording URI");

        let base64: string;
        if (Platform.OS === "web") {
          const resp = await globalThis.fetch(uri);
          const blob = await resp.blob();
          const reader = new FileReader();
          base64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const result = reader.result as string;
              resolve(result.split(",")[1]);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } else {
          base64 = await FileSystem.readAsStringAsync(uri, {
            encoding: "base64",
          });
        }

        const text = await transcribeAudio(base64);
        if (text.trim()) setInput((prev) => (prev ? prev + " " + text.trim() : text.trim()));
      } catch (err: any) {
        console.error("Transcription failed:", err);
        Alert.alert("Error", err.message || t("transcription_error"));
      } finally {
        setTranscribing(false);
      }
    } else {
      try {
        const permission = await Audio.requestPermissionsAsync();
        if (!permission.granted) {
          Alert.alert("Microphone", t("mic_access"));
          return;
        }
        await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
        const { recording: rec } = await Audio.Recording.createAsync(
          Audio.RecordingOptionsPresets.HIGH_QUALITY
        );
        recordingRef.current = rec;
        setIsRecording(true);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch (err) {
        console.error("Failed to start recording:", err);
        Alert.alert("Error", t("recording_error"));
      }
    }
  }, [isRecording]);

  const handleFilePick = useCallback(async () => {
    if (sending) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/*", "audio/*", "text/*", "application/json"],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSending(true);

      const userMsg: Message = {
        id: Date.now().toString() + "_user",
        role: "user",
        text: `📎 ${asset.name}`,
      };
      setMessages((prev) => [userMsg, ...prev]);

      let base64: string;
      try {
        if (Platform.OS === "web") {
          const resp = await globalThis.fetch(asset.uri);
          const blob = await resp.blob();
          const reader = new FileReader();
          base64 = await new Promise<string>((resolve, reject) => {
            reader.onloadend = () => {
              const r = reader.result as string;
              resolve(r.split(",")[1]);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } else {
          let fileUri = asset.uri;
          if (!fileUri.startsWith("file://") && !fileUri.startsWith("content://")) {
            fileUri = "file://" + fileUri;
          }
          base64 = await FileSystem.readAsStringAsync(fileUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
        }
      } catch (readErr: any) {
        console.error("File read error:", readErr);
        throw new Error(t("upload_error"));
      }

      if (!base64 || base64.length === 0) {
        throw new Error(t("upload_error"));
      }

      let userApiKey: string | undefined;
      if (Platform.OS !== "web") {
        const key = await SecureStore.getItemAsync("openai_api_key");
        if (key) userApiKey = key;
      }

      const res = await uploadFile(base64, asset.name, asset.mimeType ?? "application/octet-stream", userApiKey);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const aiMsg: Message = {
        id: Date.now().toString() + "_ai",
        role: "ai",
        text: res.response_text,
        question: res.next_question,
        topic: res.topic,
        connectedThoughts: res.connected_thoughts ?? [],
        marketResearch: (res as any).market_research ?? null,
        mvpBlueprint: (res as any).mvp_blueprint ?? null,
      };
      setMessages((prev) => [aiMsg, ...prev]);
    } catch (err: any) {
      if (err.status === 402) {
        router.push("/paywall");
        return;
      }
      const errMsg: Message = {
        id: Date.now().toString() + "_err",
        role: "ai",
        text: err.message || t("upload_error"),
      };
      setMessages((prev) => [errMsg, ...prev]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSending(false);
    }
  }, [sending]);

  const handleSend = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    if (isGuest && guestMessageCount >= guestLimit) {
      Alert.alert(
        t("continue_as_guest"),
        t("guest_limit_reached"),
        [
          { text: t("guest_create_account"), onPress: () => router.replace("/") },
          { text: "OK", style: "cancel" },
        ]
      );
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!overrideText) setInput("");
    setSending(true);

    if (isGuest) {
      await incrementGuestMessages();
    }

    const userMsg: Message = {
      id: Date.now().toString() + "_user",
      role: "user",
      text,
    };

    const currentMessages = [...messages];
    setMessages((prev) => [userMsg, ...prev]);

    const convHistory = currentMessages
      .slice(0, 6)
      .reverse()
      .map((m) => ({ role: m.role, text: m.text.substring(0, 200), ...(m.topic ? { topic: m.topic } : {}) }));

    try {
      let res: ChatResponse;
      if (isGuest) {
        res = await sendGuestMessage(text, convHistory, language);
      } else {
        let userApiKey: string | undefined;
        if (Platform.OS !== "web") {
          const key = await SecureStore.getItemAsync("openai_api_key");
          if (key) userApiKey = key;
        }
        const lastAiTopic = currentMessages.find((m) => m.role === "ai" && m.topic)?.topic;
        res = await sendMessage(text, userApiKey, convHistory, language, lastAiTopic || undefined);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const aiMsg: Message = {
        id: Date.now().toString() + "_ai",
        role: "ai",
        text: res.response_text,
        question: res.next_question,
        topic: res.topic,
        connectedThoughts: res.connected_thoughts ?? [],
        marketResearch: res.market_research ?? null,
        mvpBlueprint: res.mvp_blueprint ?? null,
      };
      setMessages((prev) => [aiMsg, ...prev]);
    } catch (err: any) {
      if (err.status === 402) {
        router.push("/paywall");
        return;
      }
      const errMsg: Message = {
        id: Date.now().toString() + "_err",
        role: "ai",
        text: err.message || "Something went wrong. Try again.",
      };
      setMessages((prev) => [errMsg, ...prev]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSending(false);
    }
  }, [input, sending, messages]);

  const connectedLabel = t("connected_past");
  const handleExploreMvp = useCallback((item: Message) => {
    if (!item.marketResearch?.mvp_route || sending) return;
    const mvp = item.marketResearch.mvp_route;
    const topic = item.topic || "this idea";
    const shortDisplay = `${t("explore_mvp")}: ${topic}`;
    const fullPrompt = `Continue the topic "${topic}" - now let's dig deeper into the MVP. You mentioned "${mvp.approach}" - walk me through how to actually start this, step by step. What tools, costs, timeline, and requirements do I need? Give me the full MVP blueprint. IMPORTANT: Keep the same topic name "${topic}", do not create a new topic.`;

    const userMsg: Message = {
      id: Date.now().toString() + "_user",
      role: "user",
      text: shortDisplay,
    };
    setMessages((prev) => [userMsg, ...prev]);
    setSending(true);

    (async () => {
      try {
        let userApiKey: string | undefined;
        if (Platform.OS !== "web") {
          const key = await SecureStore.getItemAsync("openai_api_key");
          if (key) userApiKey = key;
        }
        const currentMsgs = messages;
        const convHist = [userMsg, ...currentMsgs]
          .slice(0, 6)
          .reverse()
          .map((m) => ({ role: m.role, text: m.text.substring(0, 200), ...(m.topic ? { topic: m.topic } : {}) }));
        const res: ChatResponse = await sendMessage(fullPrompt, userApiKey, convHist, language, topic);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const aiMsg: Message = {
          id: Date.now().toString() + "_ai",
          role: "ai",
          text: res.response_text,
          question: res.next_question,
          topic: res.topic,
          connectedThoughts: res.connected_thoughts ?? [],
          marketResearch: res.market_research ?? null,
          mvpBlueprint: res.mvp_blueprint ?? null,
        };
        setMessages((prev) => [aiMsg, ...prev]);
      } catch (err: any) {
        if (err.status === 402) {
          router.push("/paywall");
          return;
        }
        const errMsg: Message = {
          id: Date.now().toString() + "_err",
          role: "ai",
          text: err.message || "Something went wrong. Try again.",
        };
        setMessages((prev) => [errMsg, ...prev]);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } finally {
        setSending(false);
      }
    })();
  }, [handleSend, sending, messages, t]);

  const renderItem = useCallback(({ item }: { item: Message }) => {
    if (item.role === "user") return <UserBubble text={item.text} />;
    return <AIBubble text={item.text} question={item.question} topic={item.topic} connectedThoughts={item.connectedThoughts} connectedLabel={connectedLabel} marketResearch={item.marketResearch} mvpBlueprint={item.mvpBlueprint} t={t} onExploreMvp={item.marketResearch?.mvp_route ? () => handleExploreMvp(item) : undefined} />;
  }, [connectedLabel, t, handleExploreMvp]);

  const ListHeader = sending ? <TypingIndicator label={t("thinking")} /> : null;

  const showGuestPrompt = useCallback(() => {
    Alert.alert(
      t("guest_create_account"),
      t("guest_limit_reached"),
      [
        { text: t("guest_create_account"), onPress: () => router.replace("/") },
        { text: "OK", style: "cancel" },
      ]
    );
  }, [t]);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: topPad }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <View style={styles.topBar}>
        <Pressable style={styles.topLeft} onPress={() => {
          if (isGuest) {
            showGuestPrompt();
          } else {
            router.push("/profile");
          }
        }}>
          <View style={styles.logoRowSmall}>
            <Text style={styles.brandLogoSmall}>iAI</Text>
            <Text style={styles.brandTMSmall}>{"\u2122"}</Text>
          </View>
        </Pressable>
        <View style={styles.topActions}>
          {messages.length > 0 && (
            <Pressable
              style={styles.iconBtn}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setMessages([]);
                setInput("");
              }}
            >
              <Feather name="edit" size={18} color={Colors.TEXT_SECONDARY} />
            </Pressable>
          )}
          <Pressable
            style={styles.iconBtn}
            onPress={() => {
              if (isGuest) { showGuestPrompt(); return; }
              router.push("/daily-brief");
            }}
          >
            <Feather name="sun" size={18} color={Colors.TEXT_SECONDARY} />
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            onPress={() => {
              if (isGuest) { showGuestPrompt(); return; }
              router.push("/dashboard");
            }}
          >
            <Feather name="grid" size={18} color={Colors.TEXT_SECONDARY} />
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            onPress={() => {
              if (isGuest) { showGuestPrompt(); return; }
              router.push("/recap");
            }}
          >
            <Feather name="clock" size={18} color={Colors.TEXT_SECONDARY} />
          </Pressable>
        </View>
      </View>

      {messages.length === 0 && !sending ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyLogo}>iAI</Text>
          <Text style={styles.emptyTagline}>{t("your_thinking_sharpened")}</Text>
          <View style={{ height: 16 }} />
          <Text style={styles.emptyTitle}>{t("clear_mind")}</Text>
          <Text style={styles.emptySubtitle}>
            {t("clear_mind_sub")}
          </Text>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={messages}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          inverted
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={ListHeader}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          initialNumToRender={5}
          maxToRenderPerBatch={3}
          windowSize={7}
          removeClippedSubviews={Platform.OS !== "web"}
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        />
      )}

      <View
        style={[
          styles.inputArea,
          { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 12) },
        ]}
      >
        <View style={styles.inputRow}>
          {!isGuest && (
            <Pressable
              style={({ pressed }) => [
                styles.micBtn,
                isRecording && styles.micBtnActive,
                { opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={toggleVoice}
              disabled={sending || transcribing}
            >
              {transcribing ? (
                <ActivityIndicator size="small" color={Colors.ACCENT} />
              ) : (
                <Feather
                  name={isRecording ? "mic-off" : "mic"}
                  size={18}
                  color={isRecording ? "#fff" : Colors.TEXT_SECONDARY}
                />
              )}
            </Pressable>
          )}
          {!isGuest && (
            <Pressable
              style={({ pressed }) => [
                styles.micBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
              onPress={handleFilePick}
              disabled={sending || isRecording || transcribing}
            >
              <Feather name="paperclip" size={18} color={Colors.TEXT_SECONDARY} />
            </Pressable>
          )}
          <TextInput
            style={styles.textInput}
            value={input}
            onChangeText={setInput}
            placeholder={isRecording ? t("listening") : transcribing ? t("transcribing") : t("whats_on_mind")}
            placeholderTextColor={isRecording ? Colors.ACCENT : Colors.TEXT_MUTED}
            multiline
            maxLength={3000}
            returnKeyType="default"
            blurOnSubmit={false}
            editable={!isRecording}
          />
          <Pressable
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: input.trim() && !sending ? Colors.ACCENT : Colors.SURFACE_2,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
          >
            <Feather
              name="arrow-up"
              size={18}
              color={input.trim() && !sending ? "#000" : Colors.TEXT_MUTED}
            />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.BACKGROUND,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.BORDER,
  },
  topLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  logoRowSmall: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    backgroundColor: "#1A1A2E",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.15)",
    boxShadow: "0px 2px 8px rgba(0,0,0,0.5), inset 0px 1px 0px rgba(255,255,255,0.06)",
  },
  brandLogoSmall: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: "#FFFFFF",
    letterSpacing: -0.8,
  },
  brandTMSmall: {
    fontFamily: "Inter_500Medium",
    fontSize: 7,
    color: "rgba(200,180,255,0.5)",
    marginTop: 1,
    marginLeft: 1,
  },
  topActions: {
    flexDirection: "row",
    gap: 4,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexGrow: 1,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  emptyLogo: {
    fontFamily: "Inter_700Bold",
    fontSize: 36,
    color: Colors.ACCENT,
    letterSpacing: -1,
  },
  emptyTagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.5,
  },
  emptyTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 22,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.5,
  },
  emptySubtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 22,
  },
  userBubbleWrap: {
    alignItems: "flex-end",
    marginVertical: 6,
  },
  userBubble: {
    backgroundColor: Colors.USER_BUBBLE,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: "80%",
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  userBubbleText: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 22,
  },
  aiBubbleWrap: {
    alignItems: "flex-start",
    marginVertical: 6,
    maxWidth: "92%",
    gap: 8,
  },
  topicChip: {
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
  },
  topicText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.ACCENT,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  aiBubbleText: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 24,
  },
  questionBox: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: Colors.QUESTION_BG,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.QUESTION_BORDER,
    alignSelf: "stretch",
  },
  questionLine: {
    width: 2,
    borderRadius: 1,
    backgroundColor: Colors.ACCENT,
    flexShrink: 0,
  },
  questionText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.ACCENT,
    lineHeight: 21,
    flex: 1,
  },
  connectedWrap: {
    gap: 6,
    marginTop: 4,
  },
  connectedLabel: {
    fontFamily: "Inter_500Medium",
    fontSize: 10,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  connectedPill: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.07)",
  },
  connectedPillText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
  },
  marketWrap: {
    backgroundColor: "rgba(100,181,246,0.06)",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(100,181,246,0.12)",
    gap: 12,
    alignSelf: "stretch",
  },
  marketHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  marketHeaderText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#64B5F6",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  marketSection: {
    gap: 6,
  },
  marketSectionTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#64B5F6",
    letterSpacing: 0.3,
  },
  marketItem: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 8,
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  marketItemName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
  },
  marketItemDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
  },
  marketItemWeak: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(255,183,77,0.7)",
    lineHeight: 16,
    fontStyle: "italic" as const,
  },
  marketItemUrl: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(206,147,216,0.6)",
    lineHeight: 16,
  },
  mvpStepRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 8,
    marginTop: 4,
    flexShrink: 1,
  },
  mvpStepNum: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#FF8A65",
    width: 16,
    textAlign: "center" as const,
    lineHeight: 18,
  },
  mvpTimeline: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 4,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,138,101,0.12)",
  },
  mvpTimelineText: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#FF8A65",
  },
  exploreMvpBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "rgba(255,138,101,0.1)",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(255,138,101,0.2)",
    alignSelf: "stretch",
    justifyContent: "center",
  },
  exploreMvpText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: "#FF8A65",
    flex: 1,
  },
  typingWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  typingText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
  },
  inputArea: {
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.BORDER,
    backgroundColor: Colors.BACKGROUND,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: Colors.SURFACE,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
    maxHeight: 120,
    lineHeight: 22,
  },
  micBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    flexShrink: 0,
    backgroundColor: Colors.SURFACE,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  micBtnActive: {
    backgroundColor: "rgba(200, 100, 100, 0.3)",
    borderColor: "rgba(255, 100, 100, 0.4)",
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  blueprintWrap: {
    backgroundColor: "rgba(79,195,247,0.06)",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(79,195,247,0.12)",
    gap: 10,
    alignSelf: "stretch",
    marginTop: 8,
  },
  blueprintHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 7,
    marginBottom: 2,
  },
  blueprintHeaderText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: "#4FC3F7",
    letterSpacing: 0.5,
    textTransform: "uppercase" as const,
  },
  blueprintCard: {
    backgroundColor: "rgba(255,255,255,0.03)",
    borderRadius: 10,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  blueprintCardHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 6,
  },
  blueprintCardTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#81C784",
    letterSpacing: 0.3,
    textTransform: "uppercase" as const,
  },
  blueprintCardBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
    lineHeight: 20,
  },
  promptBox: {
    backgroundColor: "rgba(206,147,216,0.08)",
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: "rgba(206,147,216,0.15)",
  },
  promptText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "rgba(206,147,216,0.9)",
    lineHeight: 18,
  },
  bpStep: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 10,
  },
  bpStepNumCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(255,138,101,0.15)",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    flexShrink: 0,
    marginTop: 1,
  },
  bpStepNumText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#FF8A65",
  },
  bpStepContent: {
    flex: 1,
    gap: 2,
  },
  bpStepTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
  },
  bpStepDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
  },
  bpToolRow: {
    backgroundColor: "rgba(100,181,246,0.04)",
    borderRadius: 8,
    padding: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(100,181,246,0.08)",
  },
  bpToolTopRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    gap: 8,
  },
  bpToolInfo: {
    flex: 1,
    gap: 2,
  },
  bpToolName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
  },
  bpToolPurpose: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 17,
  },
  bpToolUrl: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "rgba(79,195,247,0.6)",
  },
  bpToolCostBadge: {
    backgroundColor: "rgba(129,199,132,0.12)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: "45%",
  },
  bpToolCostText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: "#81C784",
  },
  bpReqRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },
  bpReqText: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 18,
    flex: 1,
  },
  blueprintFooter: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    backgroundColor: "rgba(79,195,247,0.06)",
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(79,195,247,0.1)",
  },
  bpFooterItem: {
    flex: 1,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  },
  bpFooterLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: Colors.TEXT_MUTED,
    textTransform: "uppercase" as const,
    letterSpacing: 0.4,
  },
  bpFooterValue: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.TEXT_PRIMARY,
  },
  bpFooterDivider: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.08)",
    marginHorizontal: 8,
  },
});
