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
import * as Haptics from "expo-haptics";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import Colors from "@/constants/colors";

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { session, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && session) {
      router.replace("/chat");
    }
  }, [session, loading]);

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center" }]}>
        <ActivityIndicator color={Colors.ACCENT} />
      </View>
    );
  }

  const handleAuth = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Email and password are required.");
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
          setError("Check your email to confirm your account, then sign in.");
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
      setError(err.message ?? "Authentication failed.");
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
          <View style={styles.logoContainer}>
            <View style={styles.logoRow}>
              <Text style={styles.brandLogo}>iAI</Text>
              <Text style={styles.brandTM}>{"\u2122"}</Text>
            </View>
          </View>
          <Text style={styles.appName}>Clarity</Text>
          <Text style={styles.tagline}>Your thinking, sharpened.</Text>
        </View>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(t) => { setEmail(t); setError(null); }}
              placeholder="you@example.com"
              placeholderTextColor={Colors.TEXT_MUTED}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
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
              <Text style={styles.btnText}>{isSignUp ? "Create account" : "Sign in"}</Text>
            )}
          </Pressable>

          <Pressable
            style={styles.toggleBtn}
            onPress={() => { setIsSignUp((v) => !v); setError(null); }}
          >
            <Text style={styles.toggleText}>
              {isSignUp ? "Already have an account? " : "No account? "}
              <Text style={styles.toggleLink}>{isSignUp ? "Sign in" : "Create one"}</Text>
            </Text>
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
  logoContainer: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 16,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    boxShadow: "0px 1px 0px rgba(255,255,255,0.04), 0px 4px 12px rgba(0,0,0,0.5), inset 0px 1px 0px rgba(255,255,255,0.06)",
  },
  logoRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
  },
  brandLogo: {
    fontFamily: "Inter_700Bold",
    fontSize: 48,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -1.5,
  },
  brandTM: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.TEXT_PRIMARY,
    marginTop: 6,
    marginLeft: 1,
  },
  appName: {
    fontFamily: "Inter_700Bold",
    fontSize: 28,
    color: Colors.TEXT_PRIMARY,
    letterSpacing: -0.5,
    marginTop: -2,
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
});
