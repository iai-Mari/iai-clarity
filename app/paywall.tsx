import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Modal,
  ScrollView,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocale } from "@/lib/locale-context";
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

export default function PaywallScreen() {
  const insets = useSafeAreaInsets();
  const { t, fullPriceLabel } = useLocale();
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 24);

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
            <Feather name="lock" size={28} color={Colors.ACCENT} />
          </View>
          <Text style={styles.title}>{t("paywall_header")}</Text>
          <Text style={styles.subtitle}>{t("paywall_subtext")}</Text>
        </View>

        <View style={styles.cards}>
          <Pressable
            style={({ pressed }) => [styles.card, styles.cardHighlight, { opacity: pressed ? 0.9 : 1 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setShowPaymentModal(true);
            }}
          >
            <Feather name="zap" size={22} color={Colors.ACCENT} />
            <Text style={styles.cardTitle}>{t("subscribe_title")}</Text>
            <Text style={styles.cardPrice}>{fullPriceLabel}</Text>
            <Text style={styles.cardDesc}>{t("subscribe_description")}</Text>
            <View style={styles.cardBtn}>
              <Text style={styles.cardBtnText}>{t("subscribe_button")}</Text>
            </View>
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
});
