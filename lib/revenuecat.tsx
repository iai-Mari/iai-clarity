import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, ReactNode } from "react";
import { Platform, Alert } from "react-native";
import Purchases, { CustomerInfo, LOG_LEVEL, PurchasesOffering } from "react-native-purchases";
import { useAuth } from "@/lib/auth-context";

const REVENUECAT_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_API_KEY || "";
const ENTITLEMENT_ID = "iAI Technologies Premium";

interface RevenueCatContextValue {
  isProUser: boolean;
  customerInfo: CustomerInfo | null;
  currentOffering: PurchasesOffering | null;
  loading: boolean;
  restorePurchases: () => Promise<boolean>;
  refreshCustomerInfo: () => Promise<void>;
}

const RevenueCatContext = createContext<RevenueCatContextValue>({
  isProUser: false,
  customerInfo: null,
  currentOffering: null,
  loading: true,
  restorePurchases: async () => false,
  refreshCustomerInfo: async () => {},
});

export function RevenueCatProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [currentOffering, setCurrentOffering] = useState<PurchasesOffering | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    const init = async () => {
      if (!REVENUECAT_API_KEY) {
        console.warn("RevenueCat API key not set - EXPO_PUBLIC_REVENUECAT_API_KEY is empty");
        setLoading(false);
        setInitialized(true);
        return;
      }

      console.log("[RC] API key present:", REVENUECAT_API_KEY.substring(0, 10) + "...");

      try {
        Purchases.setLogLevel(LOG_LEVEL.DEBUG);
        await Purchases.configure({ apiKey: REVENUECAT_API_KEY });
        console.log("[RC] configure() completed");
        setInitialized(true);
      } catch (err) {
        console.warn("[RC] init failed:", err);
        setInitialized(true);
        setLoading(false);
      }
    };

    init();
  }, []);

  useEffect(() => {
    if (!initialized) return;

    const identify = async () => {
      try {
        if (user?.id) {
          const { customerInfo: info } = await Purchases.logIn(user.id);
          setCustomerInfo(info);
        } else {
          try {
            await Purchases.logOut();
          } catch {}
          const info = await Purchases.getCustomerInfo();
          setCustomerInfo(info);
        }
      } catch (err) {
        console.warn("RevenueCat identify failed:", err);
        try {
          const info = await Purchases.getCustomerInfo();
          setCustomerInfo(info);
        } catch {}
      }
    };

    const loadOfferings = async () => {
      try {
        const offerings = await Purchases.getOfferings();
        console.log("[RC] offerings.current:", JSON.stringify(offerings.current, null, 2));
        console.log("[RC] all offering IDs:", Object.keys(offerings.all));
        if (offerings.current) {
          console.log("[RC] packages:", offerings.current.availablePackages?.map(p => p.identifier));
          setCurrentOffering(offerings.current);
        } else {
          console.warn("[RC] No current offering found");
        }
      } catch (err) {
        console.warn("[RC] offerings failed:", err);
      }
    };

    const setupListener = () => {
      Purchases.addCustomerInfoUpdateListener((info) => {
        setCustomerInfo(info);
      });
    };

    Promise.all([identify(), loadOfferings()])
      .then(() => setupListener())
      .finally(() => setLoading(false));
  }, [initialized, user?.id]);

  const isProUser = useMemo(() => {
    if (!customerInfo) return false;
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    return !!entitlement;
  }, [customerInfo]);

  const restorePurchases = useCallback(async (): Promise<boolean> => {
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
      const hasEntitlement = !!info.entitlements.active[ENTITLEMENT_ID];
      return hasEntitlement;
    } catch (err: any) {
      console.warn("Restore purchases failed:", err);
      return false;
    }
  }, []);

  const refreshCustomerInfo = useCallback(async () => {
    try {
      const info = await Purchases.getCustomerInfo();
      setCustomerInfo(info);
    } catch (err) {
      console.warn("Refresh customer info failed:", err);
    }
  }, []);

  const value = useMemo(() => ({
    isProUser,
    customerInfo,
    currentOffering,
    loading,
    restorePurchases,
    refreshCustomerInfo,
  }), [isProUser, customerInfo, currentOffering, loading, restorePurchases, refreshCustomerInfo]);

  return (
    <RevenueCatContext.Provider value={value}>
      {children}
    </RevenueCatContext.Provider>
  );
}

export function useRevenueCat() {
  return useContext(RevenueCatContext);
}

export { ENTITLEMENT_ID };
