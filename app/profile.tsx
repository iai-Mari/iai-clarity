import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  ScrollView,
  Modal,
  Alert,
  ActivityIndicator,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { fetchProfile, updateLanguage, updateTier, updateProfileName, UserProfile } from "@/lib/api";
import Colors from "@/constants/colors";

function PaymentModal({ visible, onClose, t }: { visible: boolean; onClose: () => void; t: (k: string) => string }) {
  const [activeTab, setActiveTab] = useState(0);
  const tabs = ["payment_tab_denmark", "payment_tab_brazil", "payment_tab_other"];
  const bodies = ["payment_modal_denmark", "payment_modal_brazil", "payment_modal_other"];

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={modalStyles.overlay}>
        <View style={modalStyles.sheet}>
          <Text style={modalStyles.title}>{t("payment_modal_title")}</Text>

          <View style={modalStyles.tabRow}>
            {tabs.map((tab, i) => (
              <Pressable
                key={tab}
                style={[modalStyles.tab, i === activeTab && modalStyles.tabActive]}
                onPress={() => setActiveTab(i)}
              >
                <Text style={[modalStyles.tabText, i === activeTab && modalStyles.tabTextActive]}>
                  {t(tab)}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={modalStyles.body}>{t(bodies[activeTab])}</Text>

          <Pressable
            style={({ pressed }) => [modalStyles.closeBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={onClose}
          >
            <Text style={modalStyles.closeBtnText}>{t("payment_modal_close")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { t, language, setLanguage, priceString } = useLocale();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProfile();
    loadApiKey();
  }, []);

  const loadProfile = async () => {
    try {
      const data = await fetchProfile();
      setProfile(data);
      setName(data.name || "");
    } catch (err) {
      console.error("Failed to load profile:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadApiKey = async () => {
    try {
      if (Platform.OS !== "web") {
        const key = await SecureStore.getItemAsync("openai_api_key");
        if (key) setApiKey(key);
      }
    } catch {}
  };

  const handleSaveName = useCallback(async () => {
    try {
      setSaving(true);
      await updateProfileName(name);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert("Error", "Could not save name.");
    } finally {
      setSaving(false);
    }
  }, [name]);

  const handleSaveApiKey = useCallback(async () => {
    try {
      setSaving(true);
      if (Platform.OS !== "web") {
        await SecureStore.setItemAsync("openai_api_key", apiKey.trim());
      }
      if (apiKey.trim()) {
        await updateTier("own_key");
        setProfile((p) => p ? { ...p, tier: "own_key" } : p);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      Alert.alert("Error", "Could not save API key.");
    } finally {
      setSaving(false);
    }
  }, [apiKey]);

  const handleLanguageChange = useCallback(async (lang: string) => {
    setLanguage(lang);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await updateLanguage(lang);
    } catch {}
  }, [setLanguage]);

  const handleSignOut = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await signOut();
    router.replace("/");
  }, [signOut]);

  const tierLabel = profile?.tier === "subscribed" ? t("plan_subscribed") : profile?.tier === "own_key" ? t("plan_own_key") : t("plan_free");

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("profile_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24) },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <ActivityIndicator color={Colors.ACCENT} style={{ marginTop: 40 }} />
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("profile_email")}</Text>
              <View style={styles.readonlyField}>
                <Text style={styles.readonlyText}>{profile?.email || user?.email || ""}</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("profile_name")}</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder={t("profile_name")}
                  placeholderTextColor={Colors.TEXT_MUTED}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveName}
                />
                <Pressable
                  style={({ pressed }) => [styles.saveBtn, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={handleSaveName}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>{t("settings_save")}</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("settings_plan")}</Text>
              <View style={styles.planRow}>
                <View style={styles.planBadge}>
                  <Text style={styles.planBadgeText}>{tierLabel}</Text>
                </View>
                {profile?.tier === "free" && (
                  <Text style={styles.messagesText}>
                    {profile.messages_this_month} / {profile.free_limit} - {10 - profile.messages_this_month} {t("free_messages_left")}
                  </Text>
                )}
              </View>
              {profile?.tier !== "subscribed" && (
                <Pressable
                  style={({ pressed }) => [styles.upgradeBtn, { opacity: pressed ? 0.8 : 1 }]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setShowPaymentModal(true);
                  }}
                >
                  <Text style={styles.upgradeBtnText}>
                    {t("settings_upgrade").replace("{price}", priceString)}
                  </Text>
                </Pressable>
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("settings_language")}</Text>
              <View style={styles.langRow}>
                <Pressable
                  style={[styles.langBtn, language === "en" && styles.langBtnActive]}
                  onPress={() => handleLanguageChange("en")}
                >
                  <Text style={[styles.langBtnText, language === "en" && styles.langBtnTextActive]}>
                    English
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.langBtn, language === "pt" && styles.langBtnActive]}
                  onPress={() => handleLanguageChange("pt")}
                >
                  <Text style={[styles.langBtnText, language === "pt" && styles.langBtnTextActive]}>
                    Português
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.langBtn, language === "es" && styles.langBtnActive]}
                  onPress={() => handleLanguageChange("es")}
                >
                  <Text style={[styles.langBtnText, language === "es" && styles.langBtnTextActive]}>
                    Español
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.langBtn, language === "da" && styles.langBtnActive]}
                  onPress={() => handleLanguageChange("da")}
                >
                  <Text style={[styles.langBtnText, language === "da" && styles.langBtnTextActive]}>
                    Dansk
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("settings_api_key_label")}</Text>
              <Text style={styles.apiKeyNote}>{t("settings_api_key_note")}</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  value={apiKey}
                  onChangeText={setApiKey}
                  placeholder="sk-..."
                  placeholderTextColor={Colors.TEXT_MUTED}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <Pressable
                  style={({ pressed }) => [styles.saveBtn, { opacity: pressed ? 0.7 : 1 }]}
                  onPress={handleSaveApiKey}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>{t("settings_save")}</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.divider} />

            <Pressable
              style={({ pressed }) => [styles.signOutBtn, { opacity: pressed ? 0.8 : 1 }]}
              onPress={handleSignOut}
            >
              <Feather name="log-out" size={16} color={Colors.ERROR} />
              <Text style={styles.signOutText}>{t("profile_sign_out")}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <PaymentModal
        visible={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        t={t}
      />
    </View>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.SURFACE,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    gap: 20,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    borderBottomWidth: 0,
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: Colors.TEXT_PRIMARY,
    textAlign: "center",
  },
  tabRow: {
    flexDirection: "row",
    gap: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: Colors.SURFACE_2,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  tabActive: {
    backgroundColor: Colors.ACCENT_DIM,
    borderColor: "rgba(200,180,255,0.3)",
  },
  tabText: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
  },
  tabTextActive: {
    color: Colors.ACCENT,
  },
  body: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    lineHeight: 22,
  },
  closeBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
  },
  closeBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#000",
  },
});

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
  content: {
    padding: 20,
    gap: 4,
  },
  section: {
    gap: 8,
    paddingVertical: 8,
  },
  sectionLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    letterSpacing: 0.5,
    textTransform: "uppercase" as const,
  },
  readonlyField: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  readonlyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_SECONDARY,
  },
  inputRow: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: Colors.SURFACE,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_PRIMARY,
  },
  saveBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 10,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "#000",
  },
  divider: {
    height: 1,
    backgroundColor: Colors.BORDER,
    marginVertical: 8,
  },
  planRow: {
    gap: 6,
  },
  planBadge: {
    alignSelf: "flex-start",
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
  },
  planBadgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: Colors.ACCENT,
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
  },
  messagesText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
  },
  upgradeBtn: {
    backgroundColor: Colors.SURFACE_2,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.BORDER,
    marginTop: 4,
  },
  upgradeBtnText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.ACCENT,
  },
  langRow: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },
  langBtn: {
    flexGrow: 1,
    flexBasis: "22%",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.SURFACE,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  langBtnActive: {
    backgroundColor: Colors.ACCENT_DIM,
    borderColor: "rgba(200,180,255,0.3)",
  },
  langBtnText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: Colors.TEXT_SECONDARY,
  },
  langBtnTextActive: {
    color: Colors.ACCENT,
  },
  apiKeyNote: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: Colors.TEXT_MUTED,
    lineHeight: 18,
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: "rgba(255, 77, 109, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 77, 109, 0.2)",
  },
  signOutText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.ERROR,
  },
});
