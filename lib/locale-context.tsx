import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { t as translate } from "@/lib/i18n";

interface LocaleContextValue {
  language: string;
  setLanguage: (lang: string) => void;
  priceString: string;
  fullPriceLabel: string;
  t: (key: string) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function detectLanguage(): string {
  try {
    const { getLocales } = require("expo-localization");
    const locales = getLocales();
    const lang = locales?.[0]?.languageCode ?? "en";
    if (lang === "da") return "da";
    if (lang.startsWith("pt")) return "pt";
    if (lang.startsWith("es")) return "es";
    return "en";
  } catch {
    return "en";
  }
}

function detectPriceString(language: string): string {
  try {
    const { getLocales } = require("expo-localization");
    const locales = getLocales();
    const locale = locales?.[0];
    const langCode = locale?.languageCode ?? "";
    const region = locale?.regionCode ?? "";

    if (langCode === "da" || region === "DK" || language === "da") return "59 DKK";
    if (langCode.startsWith("pt") || region === "BR" || language === "pt") return "R$ 29";
  } catch {
    if (language === "da") return "59 DKK";
    if (language === "pt") return "R$ 29";
  }
  return "$8.99";
}

function getFullPriceLabel(priceStr: string, language: string): string {
  const monthWord = language === "pt" ? "mês" : language === "da" ? "måned" : language === "es" ? "mes" : "month";
  return `${priceStr} / ${monthWord}`;
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<string>("en");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem("user_language");
        const lang = stored || detectLanguage();
        setLanguageState(lang);
      } catch (e) {
        console.warn("Locale detection failed:", e);
        setLanguageState("en");
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const setLanguage = useCallback((lang: string) => {
    setLanguageState(lang);
    try {
      AsyncStorage.setItem("user_language", lang);
    } catch {}
  }, []);

  const priceString = useMemo(() => detectPriceString(), [language]);
  const fullPriceLabel = useMemo(() => getFullPriceLabel(priceString, language), [priceString, language]);

  const tFn = useCallback((key: string) => translate(key, language), [language]);

  const value = useMemo(() => ({
    language,
    setLanguage,
    priceString,
    fullPriceLabel,
    t: tFn,
  }), [language, setLanguage, priceString, fullPriceLabel, tFn]);

  if (!loaded) return null;

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useLocale must be used within LocaleProvider");
  return context;
}
