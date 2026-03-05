import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { useGuest } from "@/lib/guest-context";
import { useLocale } from "@/lib/locale-context";
import { updateLanguage } from "@/lib/api";
import Colors from "@/constants/colors";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useAuth();
  const { isGuest, enterGuestMode } = useGuest();
  const { t, language } = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkingOnboarding, setCheckingOnboarding] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem("onboarding_complete").then((val) => {
      if (!val) {
        router.replace("/onboarding");
      }
      setCheckingOnboarding(false);
    }).catch(() => {
      setCheckingOnboarding(false);
    });
  }, []);

  useEffect(() => {
    if (!loading && session) {
      updateLanguage(language).catch(() => {});
      router.replace("/chat");
    }
  }, [session, loading]);

  useEffect(() => {
    if (!loading && !session && isGuest) {
      router.replace("/chat");
    }
  }, [loading, session, isGuest]);

  const handleGuestMode = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await enterGuestMode();
    router.replace("/chat");
  };

  if (loading || checkingOnboarding) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={Colors.ACCENT} />
      </View>
    );
  }

  const handleAuth = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError(t("email_password_required"));
      return;
    }
    setAuthLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) {
          router.replace("/chat");
        } else if (data.user && !data.session) {
          setError(t("confirm_email"));
          setIsSignUp(false);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        if (data.session) {
          router.replace("/chat");
        }
      }
    } catch (err: any) {
      setError(err.message ?? t("auth_failed"));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <View
        style={[
          styles.inner,
          {
            paddingTop: insets.top + (Platform.OS === "web" ? 67 : 40),
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 24),
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.logoGlow}>
            <View style={styles.logoContainer}>
              <View style={styles.logoInnerHighlight}>
                <View style={styles.logoRow}>
                  <Text style={styles.brandLogo}>iAI</Text>
                  <Text style={styles.brandTM}>{"\u2122"}</Text>
                </View>
              </View>
            </View>
          </View>
          <Text style={styles.appName}>Clarity</Text>
          <Text style={styles.tagline}>{t("tagline")}</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>{t("email_label")}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(val) => { setEmail(val); setError(null); }}
              placeholder="you@example.com"
              placeholderTextColor={Colors.TEXT_MUTED}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>{t("password_label")}</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={(val) => { setPassword(val); setError(null); }}
              placeholder="••••••••"
              placeholderTextColor={Colors.TEXT_MUTED}
              secureTextEntry
              autoComplete={isSignUp ? "new-password" : "current-password"}
              returnKeyType="done"
              onSubmitEditing={handleAuth}
            />
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            style={({ pressed }) => [styles.btn, { opacity: pressed || authLoading ? 0.7 : 1 }]}
            onPress={handleAuth}
            disabled={authLoading}
          >
            {authLoading ? (
              <ActivityIndicator color="#000" size="small" />
            ) : (
              <Text style={styles.btnText}>{isSignUp ? t("create_account") : t("sign_in")}</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.toggleBtn}
            onPress={() => { setIsSignUp((v) => !v); setError(null); }}
          >
            <Text style={styles.toggleText}>
              {isSignUp ? t("already_have_account") : t("no_account")}
              <Text style={styles.toggleLink}>{isSignUp ? t("sign_in") : t("create_one")}</Text>
            </Text>
          </Pressable>

          <Pressable
            style={styles.guestBtn}
            onPress={handleGuestMode}
          >
            <Text style={styles.guestText}>{t("continue_as_guest")} {"\u2192"}</Text>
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
  inner: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "space-between",
  },
  header: {
    alignItems: "center",
    marginTop: 60,
    gap: 12,
  },
  logoGlow: {
    borderRadius: 28,
    padding: 2,
    backgroundColor: "rgba(200,180,255,0.06)",
    shadowColor: "#A78BFA",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 20,
  },
  logoContainer: {
    backgroundColor: "#0E0E18",
    borderRadius: 26,
    paddingHorizontal: 36,
    paddingVertical: 22,
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.10)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 15,
  },
  logoInnerHighlight: {
    borderRadius: 14,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  logoRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
  },
  brandLogo: {
    fontFamily: "Inter_700Bold",
    fontSize: 56,
    color: "#FFFFFF",
    letterSpacing: -2,
    textShadowColor: "rgba(167,139,250,0.35)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  brandTM: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "rgba(200,180,255,0.55)",
    marginTop: 8,
    marginLeft: 2,
  },
  appName: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  tagline: {
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    color: Colors.TEXT_SECONDARY,
  },
  form: {
    gap: 16,
    marginTop: 24,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    fontFamily: "Inter_500Medium",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    letterSpacing: 0.3,
  },
  input: {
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
  errorBox: {
    backgroundColor: "rgba(255, 77, 109, 0.10)",
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 77, 109, 0.25)",
  },
  errorText: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.ERROR,
    lineHeight: 18,
  },
  btn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 10,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 4,
  },
  btnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#000",
  },
  toggleBtn: {
    alignItems: "center",
    paddingVertical: 6,
  },
  toggleText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
  },
  toggleLink: {
    fontFamily: "Inter_600SemiBold",
    color: Colors.ACCENT,
  },
  guestBtn: {
    alignItems: "center" as const,
    paddingVertical: 10,
    marginTop: 4,
  },
  guestText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_MUTED,
  },
});
