import React, { Component, useEffect, useState, ReactNode } from "react";
import { View, Text } from "react-native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from "@expo-google-fonts/inter";

try {
  SplashScreen.preventAutoHideAsync();
} catch (e) {
  console.warn("SplashScreen.preventAutoHideAsync failed:", e);
}

let GestureHandlerRootView: React.ComponentType<any> = View as any;
try {
  GestureHandlerRootView = require("react-native-gesture-handler").GestureHandlerRootView;
} catch (e) {
  console.warn("GestureHandlerRootView failed to load:", e);
}

let KeyboardProvider: React.ComponentType<any> = ({ children }: any) => <>{children}</>;
try {
  KeyboardProvider = require("react-native-keyboard-controller").KeyboardProvider;
} catch (e) {
  console.warn("KeyboardProvider failed to load:", e);
}

const { QueryClientProvider } = require("@tanstack/react-query");
const { queryClient } = require("@/lib/query-client");
const { AuthProvider } = require("@/lib/auth-context");
const { LocaleProvider } = require("@/lib/locale-context");

class MinimalErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("App error boundary caught:", error);
  }

  render() {
    if (this.state.error) {
      return <CrashFallback error={this.state.error.message} />;
    }
    return this.props.children;
  }
}

let ExternalErrorBoundary: React.ComponentType<any> = MinimalErrorBoundary;
try {
  ExternalErrorBoundary = require("@/components/ErrorBoundary").ErrorBoundary;
} catch (e) {
  console.warn("ErrorBoundary failed to load, using minimal fallback:", e);
}

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="index" />
      <Stack.Screen name="chat" />
      <Stack.Screen name="recap" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="paywall" />
      <Stack.Screen name="dashboard" />
    </Stack>
  );
}

function CrashFallback({ error }: { error: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: "#0A0A0F", justifyContent: "center", alignItems: "center", padding: 24 }}>
      <Text style={{ color: "#F0EEF8", fontSize: 20, fontWeight: "700" as const, textAlign: "center", marginBottom: 12 }}>
        Something went wrong
      </Text>
      <Text style={{ color: "#7A7A96", fontSize: 14, textAlign: "center", lineHeight: 20 }}>
        Please close and reopen the app.
      </Text>
      {__DEV__ && (
        <Text style={{ color: "#FF4D6D", fontSize: 11, textAlign: "center", marginTop: 16 }}>
          {error}
        </Text>
      )}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      try {
        SplashScreen.hideAsync();
      } catch {}
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: "#0A0A0F" }} />;
  }

  return (
    <MinimalErrorBoundary>
      <ExternalErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <AuthProvider>
              <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#0A0A0F" }}>
                <KeyboardProvider>
                  <StatusBar style="light" />
                  <RootLayoutNav />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </AuthProvider>
          </LocaleProvider>
        </QueryClientProvider>
      </ExternalErrorBoundary>
    </MinimalErrorBoundary>
  );
}
