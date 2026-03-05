import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/lib/auth-context";
import { useGuest } from "@/lib/guest-context";
import { useLocale } from "@/lib/locale-context";
import { useRevenueCat, ENTITLEMENT_ID } from "@/lib/revenuecat";
import { fetchProfile, updateLanguage, updateTier, updateProfileName, UserProfile } from "@/lib/api";
import Colors from "@/constants/colors";
import Constants from "expo-constants";

function GuestBanner({ t, onSignUp }: { t: (k: string) => string; onSignUp: () => void }) {
  return (
    <View style={guestStyles.banner}>
      <Text style={guestStyles.bannerText}>{t("guest_banner")}</Text>
      <Pressable style={guestStyles.bannerBtn} onPress={onSignUp}>
        <Text style={guestStyles.bannerBtnText}>{t("guest_create_account")}</Text>
      </Pressable>
    </View>
  );
}

const guestStyles = StyleSheet.create({
  banner: {
    backgroundColor: "rgba(79, 166, 255, 0.12)",
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "rgba(79, 166, 255, 0.2)",
  },
  bannerText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#4FA6FF",
    lineHeight: 20,
    marginBottom: 12,
  },
  bannerBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center" as const,
  },
  bannerBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "#fff",
  },
});

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { isGuest, exitGuestMode } = useGuest();
  const { t, language, setLanguage, priceString } = useLocale();
  const { isProUser, refreshCustomerInfo } = useRevenueCat();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [apiKey, setApiKey] = useState("");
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

  const displayName = profile?.name || user?.email?.split("@")[0] || "";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

  const appVersion = Constants.expoConfig?.version || "1.0.0";

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <Text style={styles.headerTitle}>{t("profile_title")}</Text>
        <View style={{ width: 36 }} />
      </View>

      {isGuest && (
        <GuestBanner t={t} onSignUp={async () => {
          await exitGuestMode();
          router.replace("/");
        }} />
      )}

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
            <View style={styles.avatarSection}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <Text style={styles.avatarName}>{displayName}</Text>
              <Text style={styles.avatarEmail}>{profile?.email || user?.email || ""}</Text>
              <View style={styles.planBadge}>
                <Text style={styles.planBadgeText}>{tierLabel}</Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{profile?.total_sessions ?? 0}</Text>
                <Text style={styles.statLabel}>{t("profile_sessions")}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{profile?.total_topics ?? 0}</Text>
                <Text style={styles.statLabel}>{t("profile_topics")}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNumber}>{profile?.total_plans ?? 0}</Text>
                <Text style={styles.statLabel}>{t("profile_plans")}</Text>
              </View>
            </View>

            <View style={styles.divider} />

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
              {profile?.tier === "free" && (
                <Text style={styles.messagesText}>
                  {profile.messages_this_month} / {profile.free_limit} - {Math.max(0, profile.free_limit - profile.messages_this_month)} {t("free_messages_left")}
                </Text>
              )}
              {!isProUser && profile?.tier !== "subscribed" && (
                <Pressable
                  style={({ pressed }) => [styles.upgradeBtn, { opacity: pressed ? 0.8 : 1 }]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    router.push("/paywall");
                  }}
                >
                  <Text style={styles.upgradeBtnText}>
                    {t("settings_upgrade").replace("{price}", priceString)}
                  </Text>
                </Pressable>
              )}
              {(isProUser || profile?.tier === "subscribed") && (
                <Pressable
                  style={({ pressed }) => [styles.manageSubBtn, { opacity: pressed ? 0.8 : 1 }]}
                  onPress={async () => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    try {
                      const url = Platform.OS === "android"
                        ? "https://play.google.com/store/account/subscriptions"
                        : "https://apps.apple.com/account/subscriptions";
                      await Linking.openURL(url);
                    } catch (err) {
                      console.warn("Could not open subscription management:", err);
                    }
                  }}
                >
                  <Feather name="settings" size={14} color={Colors.ACCENT} />
                  <Text style={styles.manageSubText}>{t("manage_subscription")}</Text>
                </Pressable>
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>{t("settings_language")}</Text>
              <View style={styles.langRow}>
                {(["en", "pt", "es", "da"] as const).map((lang) => (
                  <Pressable
                    key={lang}
                    style={[styles.langBtn, language === lang && styles.langBtnActive]}
                    onPress={() => handleLanguageChange(lang)}
                  >
                    <Text style={[styles.langBtnText, language === lang && styles.langBtnTextActive]}>
                      {{ en: "English", pt: "Portugu\u00eas", es: "Espa\u00f1ol", da: "Dansk" }[lang]}
                    </Text>
                  </Pressable>
                ))}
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
              style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.7 : 1 }]}
              onPress={() => { try { Linking.openURL("https://get-iai.com/privacy"); } catch {} }}
            >
              <Feather name="shield" size={16} color={Colors.TEXT_SECONDARY} />
              <Text style={styles.linkText}>{t("profile_privacy")}</Text>
              <Feather name="external-link" size={14} color={Colors.TEXT_MUTED} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              style={({ pressed }) => [styles.signOutBtn, { opacity: pressed ? 0.8 : 1 }]}
              onPress={handleSignOut}
            >
              <Feather name="log-out" size={16} color={Colors.ERROR} />
              <Text style={styles.signOutText}>{t("profile_sign_out")}</Text>
            </Pressable>

            <Text style={styles.versionText}>
              iAI{"\u2122"} Clarity {t("profile_version")} {appVersion}
            </Text>
          </>
        )}
      </ScrollView>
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
  content: {
    padding: 20,
    gap: 4,
  },
  avatarSection: {
    alignItems: "center",
    paddingVertical: 16,
    gap: 6,
  },
  avatarCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.ACCENT_DIM,
    borderWidth: 2,
    borderColor: "rgba(200,180,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  avatarText: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    color: Colors.ACCENT,
  },
  avatarName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 18,
    color: Colors.TEXT_PRIMARY,
  },
  avatarEmail: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
  },
  planBadge: {
    alignSelf: "center",
    backgroundColor: Colors.ACCENT_DIM,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
    marginTop: 4,
  },
  planBadgeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    color: Colors.ACCENT,
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
  },
  statsRow: {
    flexDirection: "row",
    backgroundColor: Colors.SURFACE,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    paddingVertical: 16,
    marginTop: 8,
    marginBottom: 4,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statNumber: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: Colors.TEXT_PRIMARY,
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    textTransform: "uppercase" as const,
    letterSpacing: 0.3,
  },
  statDivider: {
    width: 1,
    backgroundColor: Colors.BORDER,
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
  manageSubBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.SURFACE_2,
    borderRadius: 10,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    marginTop: 4,
  },
  manageSubText: {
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
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  linkText: {
    flex: 1,
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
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
  versionText: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: Colors.TEXT_MUTED,
    textAlign: "center",
    marginTop: 20,
    letterSpacing: 0.2,
  },
});
