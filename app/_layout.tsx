import React, { Component, useEffect, useState, ReactNode } from "react";
import { View, Text, StyleSheet } from "react-native";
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
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { AuthProvider } from "@/lib/auth-context";
import { LocaleProvider } from "@/lib/locale-context";
import { RevenueCatProvider } from "@/lib/revenuecat";
import { GuestProvider } from "@/lib/guest-context";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Colors from "@/constants/colors";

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
      <Stack.Screen name="daily-brief" />
      <Stack.Screen name="business-plan" />
    </Stack>
  );
}

function BrandedSplash() {
  return (
    <View style={splashStyles.overlay}>
      <View style={splashStyles.logoGlow}>
        <View style={splashStyles.logoContainer}>
          <View style={splashStyles.logoRow}>
            <Text style={splashStyles.brandLogo}>iAI</Text>
            <Text style={splashStyles.brandTM}>{"\u2122"}</Text>
          </View>
        </View>
      </View>
      <Text style={splashStyles.appName}>Clarity</Text>
    </View>
  );
}

const splashStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.BACKGROUND,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 9999,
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
  logoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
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
    marginTop: 16,
  },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      try {
        SplashScreen.hideAsync();
      } catch {}
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2500);
    return () => clearTimeout(timer);
  }, []);

  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: Colors.BACKGROUND }} />;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider>
            <GuestProvider>
              <RevenueCatProvider>
                <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.BACKGROUND }}>
                  <KeyboardProvider>
                    <StatusBar style="light" />
                    <RootLayoutNav />
                    {showSplash && <BrandedSplash />}
                  </KeyboardProvider>
                </GestureHandlerRootView>
              </RevenueCatProvider>
            </GuestProvider>
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
