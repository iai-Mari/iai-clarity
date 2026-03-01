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
import { useLocale } from "@/lib/locale-context";
import { sendMessage, transcribeAudio, uploadFile, ChatResponse } from "@/lib/api";
import Colors from "@/constants/colors";

type MessageRole = "user" | "ai";

interface Message {
  id: string;
  role: MessageRole;
  text: string;
  question?: string;
  topic?: string;
  connectedThoughts?: string[];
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

function AIBubble({ text, question, topic, connectedThoughts, connectedLabel }: { text: string; question?: string; topic?: string; connectedThoughts?: string[]; connectedLabel: string }) {
  return (
    <View style={styles.aiBubbleWrap}>
      {topic ? (
        <View style={styles.topicChip}>
          <Text style={styles.topicText}>{topic}</Text>
        </View>
      ) : null}
      <Text style={styles.aiBubbleText}>{text}</Text>
      {question ? (
        <View style={styles.questionBox}>
          <View style={styles.questionLine} />
          <Text style={styles.questionText}>{question}</Text>
        </View>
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
  const { t } = useLocale();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!session) router.replace("/");
  }, [session]);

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
        const { recording: rec } = await Audio.Recording.createAsync({
          isMeteringEnabled: false,
          android: {
            extension: ".m4a",
            outputFormat: 2,
            audioEncoder: 3,
            sampleRate: 16000,
            numberOfChannels: 1,
            bitRate: 32000,
          },
          ios: {
            extension: ".m4a",
            audioQuality: 32,
            sampleRate: 16000,
            numberOfChannels: 1,
            bitRate: 32000,
            linearPCMBitDepth: 16,
            linearPCMIsBigEndian: false,
            linearPCMIsFloat: false,
          },
          web: {
            mimeType: "audio/webm",
            bitsPerSecond: 32000,
          },
        });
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

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || sending) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInput("");
    setSending(true);

    const userMsg: Message = {
      id: Date.now().toString() + "_user",
      role: "user",
      text,
    };
    setMessages((prev) => [userMsg, ...prev]);

    try {
      let userApiKey: string | undefined;
      if (Platform.OS !== "web") {
        const key = await SecureStore.getItemAsync("openai_api_key");
        if (key) userApiKey = key;
      }
      const res: ChatResponse = await sendMessage(text, userApiKey);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const aiMsg: Message = {
        id: Date.now().toString() + "_ai",
        role: "ai",
        text: res.response_text,
        question: res.next_question,
        topic: res.topic,
        connectedThoughts: res.connected_thoughts ?? [],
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
  }, [input, sending]);

  const connectedLabel = t("connected_past");
  const renderItem = useCallback(({ item }: { item: Message }) => {
    if (item.role === "user") return <UserBubble text={item.text} />;
    return <AIBubble text={item.text} question={item.question} topic={item.topic} connectedThoughts={item.connectedThoughts} connectedLabel={connectedLabel} />;
  }, [connectedLabel]);

  const ListHeader = sending ? <TypingIndicator label={t("thinking")} /> : null;

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: topPad }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <View style={styles.topBar}>
        <Pressable style={styles.topLeft} onPress={() => router.push("/profile")}>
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
            onPress={() => router.push("/dashboard")}
          >
            <Feather name="grid" size={18} color={Colors.TEXT_SECONDARY} />
          </Pressable>
          <Pressable
            style={styles.iconBtn}
            onPress={() => router.push("/recap")}
          >
            <Feather name="clock" size={18} color={Colors.TEXT_SECONDARY} />
          </Pressable>
        </View>
      </View>

      {messages.length === 0 && !sending ? (
        <View style={styles.emptyState}>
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
        />
      )}

      <View
        style={[
          styles.inputArea,
          { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 12) },
        ]}
      >
        <View style={styles.inputRow}>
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
            onPress={handleSend}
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
    backgroundColor: Colors.SURFACE,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    boxShadow: "0px 1px 0px rgba(255,255,255,0.03), 0px 2px 6px rgba(0,0,0,0.4), inset 0px 1px 0px rgba(255,255,255,0.05)",
  },
  brandLogoSmall: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.6,
  },
  brandTMSmall: {
    fontFamily: "Inter_500Medium",
    fontSize: 7,
    color: Colors.TEXT_PRIMARY,
    marginTop: 3,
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
    paddingTop: 120,
    gap: 10,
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
});
