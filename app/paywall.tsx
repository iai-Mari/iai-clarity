import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Purchases from "react-native-purchases";
import { useLocale } from "@/lib/locale-context";
import { useRevenueCat, ENTITLEMENT_ID } from "@/lib/revenuecat";
import { updateTier } from "@/lib/api";
import Colors from "@/constants/colors";

export default function PaywallScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { isProUser, currentOffering, restorePurchases, refreshCustomerInfo } = useRevenueCat();
  const [restoring, setRestoring] = useState(false);
  const [purchasing, setPurchasing] = useState(false);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 24);

  const handleSubscribe = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPurchasing(true);
    try {
      try {
        await Purchases.getCustomerInfo();
      } catch (sdkErr) {
        console.warn("RevenueCat SDK not ready:", sdkErr);
        Alert.alert(t("error") || "Error", t("purchase_failed") || "Subscription service is not available right now. Please try again later.");
        setPurchasing(false);
        return;
      }

      const pkg = currentOffering?.monthly ?? currentOffering?.availablePackages?.[0];
      if (!pkg) {
        Alert.alert(t("error") || "Error", t("no_products_available") || "No subscription products available. Please try again later.");
        setPurchasing(false);
        return;
      }
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      const hasEntitlement = !!customerInfo.entitlements.active[ENTITLEMENT_ID];
      if (hasEntitlement) {
        try {
          await updateTier("subscribed");
        } catch {}
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.back();
      }
    } catch (err: any) {
      if (err.userCancelled) {
      } else {
        console.warn("Purchase failed:", err);
        Alert.alert(
          t("error") || "Error",
          t("purchase_failed") || "Purchase could not be completed. Please try again."
        );
      }
    } finally {
      setPurchasing(false);
    }
  }, [currentOffering, refreshCustomerInfo, t]);

  const handleRestore = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRestoring(true);
    try {
      const restored = await restorePurchases();
      if (restored) {
        try {
          await updateTier("subscribed");
        } catch {}
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(t("restore_success_title"), t("restore_success_msg"));
        router.back();
      } else {
        Alert.alert(t("restore_none_title"), t("restore_none_msg"));
      }
    } catch {
      Alert.alert("Error", "Could not restore purchases.");
    } finally {
      setRestoring(false);
    }
  }, [restorePurchases, t]);

  const priceLabel = currentOffering?.monthly?.product?.priceString
    ?? currentOffering?.availablePackages?.[0]?.product?.priceString
    ?? "";

  if (isProUser) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
          </Pressable>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.alreadyPro}>
          <Feather name="check-circle" size={48} color={Colors.ACCENT} />
          <Text style={styles.alreadyProTitle}>{t("already_premium_title")}</Text>
          <Text style={styles.alreadyProSub}>{t("already_premium_sub")}</Text>
          <Pressable
            style={({ pressed }) => [styles.goBackBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={() => router.back()}
          >
            <Text style={styles.goBackBtnText}>{t("go_back")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={Colors.TEXT_SECONDARY} />
        </Pressable>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerSection}>
          <View style={styles.iconCircle}>
            <Feather name="zap" size={28} color={Colors.ACCENT} />
          </View>
          <Text style={styles.title}>{t("paywall_header")}</Text>
          <Text style={styles.subtitle}>{t("paywall_subtext")}</Text>
        </View>

        <View style={styles.cards}>
          <Pressable
            style={({ pressed }) => [styles.card, styles.cardHighlight, { opacity: pressed ? 0.9 : 1 }]}
            onPress={handleSubscribe}
            disabled={purchasing}
          >
            {purchasing ? (
              <ActivityIndicator color={Colors.ACCENT} style={{ marginVertical: 20 }} />
            ) : (
              <>
                <Feather name="zap" size={22} color={Colors.ACCENT} />
                <Text style={styles.cardTitle}>{t("subscribe_title")}</Text>
                {priceLabel ? <Text style={styles.cardPrice}>{priceLabel}/{t("month") || "month"}</Text> : null}
                <Text style={styles.cardDesc}>{t("subscribe_description")}</Text>
                <View style={styles.cardBtn}>
                  <Text style={styles.cardBtnText}>{t("subscribe_button")}</Text>
                </View>
              </>
            )}
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.replace("/profile");
            }}
          >
            <Feather name="key" size={22} color={Colors.TEXT_SECONDARY} />
            <Text style={styles.cardTitle}>{t("own_key_title")}</Text>
            <Text style={styles.cardPrice}>{t("own_key_price")}</Text>
            <Text style={styles.cardDesc}>{t("own_key_description")}</Text>
            <View style={[styles.cardBtn, styles.cardBtnSecondary]}>
              <Text style={[styles.cardBtnText, styles.cardBtnTextSecondary]}>{t("own_key_button")}</Text>
            </View>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.back();
            }}
          >
            <Feather name="clock" size={22} color={Colors.TEXT_MUTED} />
            <Text style={styles.cardTitle}>{t("stay_free_title")}</Text>
            <Text style={styles.cardPrice}>{t("stay_free_price")}</Text>
            <Text style={styles.cardDesc}>{t("stay_free_description")}</Text>
            <View style={[styles.cardBtn, styles.cardBtnMuted]}>
              <Text style={[styles.cardBtnText, styles.cardBtnTextMuted]}>{t("stay_free_button")}</Text>
            </View>
          </Pressable>
        </View>

        <View style={styles.restoreSection}>
          <Pressable
            style={({ pressed }) => [styles.restoreBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={handleRestore}
            disabled={restoring}
          >
            {restoring ? (
              <ActivityIndicator size="small" color={Colors.ACCENT} />
            ) : (
              <Text style={styles.restoreText}>{t("restore_purchases")}</Text>
            )}
          </Pressable>
        </View>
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
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  content: {
    paddingHorizontal: 20,
    gap: 32,
  },
  headerSection: {
    alignItems: "center",
    gap: 16,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.ACCENT_DIM,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: Colors.TEXT_PRIMARY,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 22,
  },
  cards: {
    gap: 14,
  },
  card: {
    backgroundColor: Colors.SURFACE,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.BORDER,
    padding: 20,
    gap: 8,
    alignItems: "center",
  },
  cardHighlight: {
    borderColor: "rgba(200,180,255,0.3)",
    backgroundColor: "rgba(200,180,255,0.06)",
  },
  cardTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 17,
    color: Colors.TEXT_PRIMARY,
  },
  cardPrice: {
    fontFamily: "Inter_700Bold",
    fontSize: 14,
    color: Colors.ACCENT,
  },
  cardDesc: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 20,
  },
  cardBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 32,
    marginTop: 4,
  },
  cardBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    color: "#000",
  },
  cardBtnSecondary: {
    backgroundColor: Colors.SURFACE_2,
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  cardBtnTextSecondary: {
    color: Colors.TEXT_PRIMARY,
  },
  cardBtnMuted: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: Colors.BORDER,
  },
  cardBtnTextMuted: {
    color: Colors.TEXT_SECONDARY,
  },
  restoreSection: {
    alignItems: "center",
  },
  restoreBtn: {
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  restoreText: {
    fontFamily: "Inter_500Medium",
    fontSize: 14,
    color: Colors.TEXT_MUTED,
    textDecorationLine: "underline",
  },
  alreadyPro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    paddingHorizontal: 32,
  },
  alreadyProTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 22,
    color: Colors.TEXT_PRIMARY,
    textAlign: "center",
  },
  alreadyProSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 22,
  },
  goBackBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 40,
    marginTop: 8,
  },
  goBackBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: "#000",
  },
});
