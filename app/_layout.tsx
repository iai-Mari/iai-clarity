import React, { Component, useEffect, ReactNode } from "react";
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
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { AuthProvider } from "@/lib/auth-context";
import { LocaleProvider } from "@/lib/locale-context";
import { RevenueCatProvider } from "@/lib/revenuecat";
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
    return <View style={{ flex: 1, backgroundColor: Colors.BACKGROUND }} />;
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider>
            <RevenueCatProvider>
              <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.BACKGROUND }}>
                <KeyboardProvider>
                  <StatusBar style="light" />
                  <RootLayoutNav />
                </KeyboardProvider>
              </GestureHandlerRootView>
            </RevenueCatProvider>
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
