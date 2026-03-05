import React, { createContext, useContext, useEffect, useState, useMemo, ReactNode, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface GuestContextValue {
  isGuest: boolean;
  guestMessageCount: number;
  guestLimit: number;
  enterGuestMode: () => Promise<void>;
  exitGuestMode: () => Promise<void>;
  incrementGuestMessages: () => Promise<number>;
}

const GuestContext = createContext<GuestContextValue | null>(null);

const GUEST_KEY = "isGuest";
const GUEST_MSG_COUNT_KEY = "guestMessageCount";
const GUEST_LIMIT = 10;

export function GuestProvider({ children }: { children: ReactNode }) {
  const [isGuest, setIsGuest] = useState(false);
  const [guestMessageCount, setGuestMessageCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [guestVal, countVal] = await Promise.all([
          AsyncStorage.getItem(GUEST_KEY),
          AsyncStorage.getItem(GUEST_MSG_COUNT_KEY),
        ]);
        if (guestVal === "true") setIsGuest(true);
        if (countVal) setGuestMessageCount(parseInt(countVal, 10) || 0);
      } catch {}
      setLoaded(true);
    })();
  }, []);

  const enterGuestMode = useCallback(async () => {
    await AsyncStorage.setItem(GUEST_KEY, "true");
    await AsyncStorage.setItem(GUEST_MSG_COUNT_KEY, "0");
    setIsGuest(true);
    setGuestMessageCount(0);
  }, []);

  const exitGuestMode = useCallback(async () => {
    await AsyncStorage.removeItem(GUEST_KEY);
    await AsyncStorage.removeItem(GUEST_MSG_COUNT_KEY);
    setIsGuest(false);
    setGuestMessageCount(0);
  }, []);

  const incrementGuestMessages = useCallback(async () => {
    const newCount = guestMessageCount + 1;
    setGuestMessageCount(newCount);
    await AsyncStorage.setItem(GUEST_MSG_COUNT_KEY, String(newCount));
    return newCount;
  }, [guestMessageCount]);

  const value = useMemo(() => ({
    isGuest,
    guestMessageCount,
    guestLimit: GUEST_LIMIT,
    enterGuestMode,
    exitGuestMode,
    incrementGuestMessages,
  }), [isGuest, guestMessageCount, enterGuestMode, exitGuestMode, incrementGuestMessages]);

  return <GuestContext.Provider value={value}>{children}</GuestContext.Provider>;
}

export function useGuest() {
  const context = useContext(GuestContext);
  if (!context) throw new Error("useGuest must be used within GuestProvider");
  return context;
}
