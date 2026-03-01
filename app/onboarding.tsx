import React, { useState, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  FlatList,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocale } from "@/lib/locale-context";
import Colors from "@/constants/colors";

interface Slide {
  key: string;
  titleKey: string;
  bodyKey: string;
  icon: keyof typeof Feather.glyphMap;
}

const slides: Slide[] = [
  { key: "1", titleKey: "onboarding_1_title", bodyKey: "onboarding_1_body", icon: "message-circle" },
  { key: "2", titleKey: "onboarding_2_title", bodyKey: "onboarding_2_body", icon: "zap" },
  { key: "3", titleKey: "onboarding_3_title", bodyKey: "onboarding_3_body", icon: "link" },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { t } = useLocale();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  const handleNext = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (currentIndex < slides.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1 });
      setCurrentIndex(currentIndex + 1);
    } else {
      await AsyncStorage.setItem("onboarding_complete", "true");
      router.replace("/");
    }
  };

  const onViewableItemsChanged = useRef(({ viewableItems }: any) => {
    if (viewableItems.length > 0) {
      setCurrentIndex(viewableItems[0].index ?? 0);
    }
  }).current;

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPad = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  const handleSkip = async () => {
    await AsyncStorage.setItem("onboarding_complete", "true");
    router.replace("/");
  };

  return (
    <View style={[styles.container, { paddingTop: topPad, paddingBottom: bottomPad + 40 }]}>
      {currentIndex < slides.length - 1 && (
        <Pressable style={styles.skipBtn} onPress={handleSkip}>
          <Text style={styles.skipText}>{t("skip")}</Text>
        </Pressable>
      )}
      <FlatList
        ref={flatListRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.key}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ viewAreaCoveragePercentThreshold: 50 }}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={styles.iconCircle}>
              <Feather name={item.icon} size={36} color={Colors.ACCENT} />
            </View>
            <Text style={styles.slideTitle}>{t(item.titleKey)}</Text>
            <Text style={styles.slideBody}>{t(item.bodyKey)}</Text>
          </View>
        )}
      />

      <View style={styles.bottomSection}>
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === currentIndex && styles.dotActive]}
            />
          ))}
        </View>

        <Pressable
          style={({ pressed }) => [styles.nextBtn, { opacity: pressed ? 0.8 : 1 }]}
          onPress={handleNext}
        >
          <Text style={styles.nextBtnText}>
            {currentIndex === slides.length - 1 ? t("get_started") : t("next")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.BACKGROUND,
  },
  slide: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 24,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.ACCENT_DIM,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(200,180,255,0.2)",
  },
  slideTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 26,
    color: Colors.TEXT_PRIMARY,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  slideBody: {
    fontFamily: "Inter_400Regular",
    fontSize: 16,
    color: Colors.TEXT_SECONDARY,
    textAlign: "center",
    lineHeight: 24,
  },
  bottomSection: {
    alignItems: "center",
    gap: 28,
    paddingHorizontal: 40,
  },
  dots: {
    flexDirection: "row",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.SURFACE_2,
  },
  dotActive: {
    backgroundColor: Colors.ACCENT,
    width: 24,
  },
  nextBtn: {
    backgroundColor: Colors.ACCENT,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 48,
    alignSelf: "stretch",
    alignItems: "center",
  },
  nextBtnText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
    color: "#000",
  },
  skipBtn: {
    position: "absolute" as const,
    top: 0,
    right: 20,
    zIndex: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  skipText: {
    fontFamily: "Inter_500Medium",
    fontSize: 15,
    color: Colors.TEXT_SECONDARY,
  },
});
